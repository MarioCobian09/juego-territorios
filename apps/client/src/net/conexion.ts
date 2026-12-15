// Conexión con el servidor sobre `@colyseus/sdk` (ADR-0027): une al jugador con su token,
// reenvía los mensajes y reconecta sola. Es lo único del cliente que conoce el SDK. Colyseus se
// usa como transporte: la reconexión automática del SDK está apagada (el servidor no usa
// `allowReconnection`); volver a la sala es unirse de nuevo con el token (D2).
import { Client, type Room } from "@colyseus/sdk";
import type { MensajeCliente, MensajeServidor, Rol } from "@territorios/shared";
import { consultarSala } from "./api";
import { borrarAsiento, guardarAsiento, leerAsiento } from "./identidad";
import { urlServidorActual } from "./url";

export type EstadoConexion = "conectando" | "conectada" | "reconectando" | "caida";

/** Por qué la conexión terminó para siempre (no se reintenta). */
export interface Caida {
  causa:
    | "reemplazada" // 4001
    | "quitado" // 4002
    | "rechazada" // 4003: el servidor no pudo guardar la entrada
    | "limite" // 4008: expulsado por enviar demasiado
    | "sala-cerrada"
    | "sala-inexistente"
    | "sala-terminada"
    | "no-admitido" // el servidor rechazó la entrada (sala llena, partida empezada…)
    | "sin-red"
    | "cerrada"; // la cerró la propia sesión
  /** Código de cierre del WebSocket, si lo hubo. */
  codigo?: number;
  /** Texto para el usuario. */
  mensaje: string;
}

/** Códigos de cierre propios del servidor (`apps/server/src/rooms/tipos.ts`, `CIERRE`). */
const CIERRES_FATALES: Record<number, Caida> = {
  4000: { causa: "sala-cerrada", codigo: 4000, mensaje: "La sala se cerró." },
  // 4009: asiento abierto en otro dispositivo (no se reintenta: dos pestañas se expulsarían en
  // bucle). El 4001 es de Colyseus (apagado del servidor) y sí se reintenta.
  4009: {
    causa: "reemplazada",
    codigo: 4009,
    mensaje:
      "Tu asiento se abrió en otro dispositivo o pestaña. Recarga la página para volver aquí.",
  },
  4002: { causa: "quitado", codigo: 4002, mensaje: "El anfitrión te quitó de la sala." },
  4003: {
    causa: "rechazada",
    codigo: 4003,
    mensaje: "El servidor no pudo guardar tu entrada a la sala. Inténtalo de nuevo.",
  },
  4008: {
    causa: "limite",
    codigo: 4008,
    mensaje: "Se cerró tu conexión por enviar demasiados mensajes seguidos. Vuelve a entrar.",
  },
};

/** Motivos de rechazo al unirse (mensaje del error de `joinById` = `ErrorCode` del servidor). */
const RECHAZOS: Record<string, string> = {
  GAME_FULL: "La sala está llena o la partida ya empezó y no admite espectadores.",
  WRONG_PHASE: "No se puede entrar a la sala en este momento.",
  INVALID_ACTION: "No se pudo entrar a la sala.",
};

/** Lo que la sesión recibe de la conexión. */
export interface OyentesEnlace {
  mensaje(m: MensajeServidor): void;
  estado(e: EstadoConexion, caida?: Caida): void;
}

/** Lo que la sesión puede hacer con la conexión. */
export interface Enlace {
  enviar(m: MensajeCliente): void;
  cerrar(): void;
}

/** Abre una conexión y empieza a avisar a `oyentes`. La sesión remota solo conoce esto. */
export type Conectar = (oyentes: OyentesEnlace) => Enlace;

export interface OpcionesConexion {
  codigo: string;
  nombre: string;
  /** `"spectator"` para entrar a mirar (sin token). */
  rol?: Rol;
  /** Origen del servidor (por defecto, el de la página). */
  base?: string;
  fetch?: typeof fetch;
  /** Espera antes del reintento nº `n` (0, 1, 2…) en ms. */
  retardo?: (n: number) => number;
  /** Tiempo de conexión estable (ms) tras el que se reponen los reintentos. */
  estableMs?: number;
  /** Reintentos seguidos con la sala «no disponible» tras una conexión previa antes de rendirse. */
  intentosSalaNoDisponible?: number;
  /** Intentos fallidos de la primera conexión antes de rendirse. */
  intentosIniciales?: number;
  /** Ms que se espera el `sync` tras pedirlo al volver a la página (10 000 por defecto). */
  esperaSyncMs?: number;
}

/** Con datos móviles una respuesta puede tardar varios segundos: antes de 10 s no se da por muerta. */
const ESPERA_SYNC_MS = 10_000;

const retardoPorDefecto = (n: number): number => Math.min(10_000, 500 * 2 ** n);

const esObjeto = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** Conexión real: sala resuelta por código, unión con token, reconexión con retroceso. */
export function conectarColyseus(op: OpcionesConexion): Conectar {
  return (oyentes) => {
    const base = op.base ?? urlServidorActual();
    const retardo = op.retardo ?? retardoPorDefecto;
    const maxIniciales = op.intentosIniciales ?? 4;
    const estableMs = op.estableMs ?? 5000;
    const maxNoDisponible = op.intentosSalaNoDisponible ?? 60;
    const cliente = new Client(base);
    let room: Room | null = null;
    let cerrada = false;
    let huboConexion = false;
    let fallos = 0;
    let noDisponible = 0;
    let estable: ReturnType<typeof setTimeout> | null = null;
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    /** Espera del `sync` que pidió `comprobarConexion`. */
    let esperandoSync: ReturnType<typeof setTimeout> | null = null;
    const esperaSyncMs = op.esperaSyncMs ?? ESPERA_SYNC_MS;

    const dejarDeEsperarSync = (): void => {
      if (esperandoSync !== null) clearTimeout(esperandoSync);
      esperandoSync = null;
    };

    /**
     * Al volver a la página (pestaña de nuevo visible, red recuperada, página restaurada de la caché)
     * el WebSocket puede estar muerto sin que nadie lo haya notado (el celular lo suspende). Se
     * pide `resync`; si no llega un `sync` en `esperaSyncMs`, se cierra la sala y se reintenta con
     * el token.
     */
    const comprobarConexion = (): void => {
      const r = room;
      if (cerrada || r === null) return; // sin sala ya hay un reintento en marcha
      dejarDeEsperarSync();
      const muerta = (): void => {
        if (room !== r || cerrada) return;
        dejarDeEsperarSync();
        room = null;
        if (estable !== null) clearTimeout(estable);
        estable = null;
        // `false`: es un corte, no una salida. Un `leave()` a secas le decía al servidor que el jugador se
        // fue a propósito (votación inmediata; en el lobby, perdía el asiento) solo por tener la red lenta.
        void r.leave(false).catch(() => {});
        reintentar();
      };
      try {
        r.send("resync", { type: "resync" });
      } catch {
        muerta();
        return;
      }
      esperandoSync = setTimeout(muerta, esperaSyncMs);
    };
    // Latido: un WebSocket puede morir sin avisar (túnel, wifi↔datos, celular dormido). Si en 12 s no
    // llega nada y la página está visible, se comprueba con `resync`; si no responde, se reconecta.
    let ultimoMensaje = Date.now();
    const latido = setInterval(() => {
      if (cerrada || room === null || esperandoSync !== null) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (Date.now() - ultimoMensaje >= 12_000) comprobarConexion();
    }, 4000);
    const alVolverVisible = (): void => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        comprobarConexion();
      }
    };
    const alMostrarPagina = (): void => comprobarConexion();
    const alRecuperarRed = (): void => comprobarConexion();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", alVolverVisible);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("online", alRecuperarRed);
      window.addEventListener("pageshow", alMostrarPagina);
    }
    const soltarEscuchas = (): void => {
      clearInterval(latido);
      dejarDeEsperarSync();
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", alVolverVisible);
      }
      if (typeof window !== "undefined") {
        window.removeEventListener("online", alRecuperarRed);
        window.removeEventListener("pageshow", alMostrarPagina);
      }
    };

    const caer = (c: Caida): void => {
      cerrada = true;
      soltarEscuchas();
      oyentes.estado("caida", c);
    };

    const reintentar = (): void => {
      if (cerrada) return;
      if (!huboConexion && fallos >= maxIniciales) {
        caer({ causa: "sin-red", mensaje: "No se pudo conectar con el servidor." });
        return;
      }
      oyentes.estado(huboConexion ? "reconectando" : "conectando");
      const espera = retardo(fallos);
      fallos++;
      temporizador = setTimeout(() => {
        temporizador = null;
        void unirse();
      }, espera);
    };

    const enlazar = (r: Room, nombre: string): void => {
      r.reconnection.enabled = false; // la reconexión es nuestra: unirse otra vez con el token
      room = r;
      huboConexion = true;
      noDisponible = 0;
      // Los reintentos solo se reponen tras una conexión estable: un servidor que acepta y cierra
      // al instante no debe provocar un ciclo infinito de 0,5 s.
      estable = setTimeout(() => {
        estable = null;
        fallos = 0;
      }, estableMs);
      for (const tipo of ["sync", "events", "private", "error", "chat"] as const) {
        r.onMessage(tipo, (m: unknown) => {
          ultimoMensaje = Date.now();
          dejarDeEsperarSync(); // cualquier mensaje demuestra que la conexión sigue viva
          if (esObjeto(m)) oyentes.mensaje({ ...m, type: tipo } as unknown as MensajeServidor);
        });
      }
      r.onMessage("token", (m: unknown) => {
        if (!esObjeto(m) || typeof m.token !== "string") return;
        // `token: ""`: el servidor no reconoció el nuestro (espectador): se borra el guardado.
        if (m.token === "") borrarAsiento(op.codigo);
        else guardarAsiento(op.codigo, { token: m.token, nombre });
      });
      r.onError(() => {
        /* el cierre llega por onLeave */
      });
      r.onLeave((codigo: number) => {
        if (room !== r) return;
        room = null;
        if (estable !== null) clearTimeout(estable);
        estable = null;
        if (cerrada) return;
        const fatal = CIERRES_FATALES[codigo];
        if (fatal) {
          if (codigo === 4002) borrarAsiento(op.codigo); // te quitaron: el token ya no sirve
          caer(fatal);
          return;
        }
        reintentar();
      });
      oyentes.estado("conectada");
    };

    async function unirse(): Promise<void> {
      if (cerrada) return;
      try {
        const resumen = await consultarSala(op.codigo, {
          base,
          ...(op.fetch ? { fetch: op.fetch } : {}),
        });
        if (cerrada) return;
        if (resumen === null) {
          if (!huboConexion) {
            caer({ causa: "sala-inexistente", mensaje: "No existe una sala con ese código." });
            return;
          }
          if (++noDisponible >= maxNoDisponible) {
            caer({
              causa: "sala-inexistente",
              mensaje: "La sala ya no existe o el servidor no responde.",
            });
            return;
          }
          throw new Error("sala aún no disponible"); // tras un reinicio puede tardar en volver
        }
        if (resumen.roomId === "") {
          caer({ causa: "sala-terminada", mensaje: "La partida ya terminó." });
          return;
        }
        const asiento = op.rol === "spectator" ? null : leerAsiento(op.codigo);
        const nombre = op.nombre.trim() !== "" ? op.nombre : (asiento?.nombre ?? "");
        const r = await cliente.joinById(resumen.roomId, {
          nombre,
          ...(asiento ? { token: asiento.token } : {}),
          ...(op.rol ? { rol: op.rol } : {}),
        });
        if (cerrada) {
          void r.leave().catch(() => {});
          return;
        }
        enlazar(r, nombre);
      } catch (e) {
        const texto = e instanceof Error ? e.message : "";
        const rechazo = RECHAZOS[texto];
        if (rechazo !== undefined) {
          caer({ causa: "no-admitido", mensaje: rechazo });
          return;
        }
        reintentar();
      }
    }

    oyentes.estado("conectando");
    void unirse();

    return {
      enviar(m) {
        if (!room) return;
        room.send(m.type, m);
      },
      cerrar() {
        cerrada = true;
        soltarEscuchas();
        if (temporizador !== null) clearTimeout(temporizador);
        temporizador = null;
        if (estable !== null) clearTimeout(estable);
        estable = null;
        const r = room;
        room = null;
        if (r) void r.leave().catch(() => {});
      },
    };
  };
}
