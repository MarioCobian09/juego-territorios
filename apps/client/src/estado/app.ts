// Estado de la aplicación: qué pantalla se ve y cuál es la sesión en curso.
import { create } from "zustand";
import { semillaFijada } from "../ayudaAuto";
import {
  crearSesionLocal,
  restaurarSesionLocal,
  type OpcionesSesionLocal,
} from "../sesion/local/SesionLocal";
import type { GameConfig, PlayerId } from "@territorios/shared";
import { crearSala, ErrorApi } from "../net/api";
import { codigoDeUrl, fijarSalaEnUrl } from "../net/enlace";
import { borrarAsiento, leerAsiento } from "../net/identidad";
import { olvidarMisionesLocales } from "../ui/partida/mision/memoriaMision";
import { crearSesionRemota, type SesionRemota } from "../sesion/remota/SesionRemota";
import type { Sesion } from "../sesion/tipos";

export type Pantalla =
  "inicio" | "enlinea" | "preparar" | "unirse" | "sala" | "partida" | "resultados";

/** Lo que se sabe de la sala en línea a la que está unido este dispositivo. */
export interface DatosSala {
  codigo: string;
  /** El apodo con el que se entró. */
  nombre: string;
  /** Entró solo a mirar. */
  espectador: boolean;
  /** Se entró con un asiento guardado (recarga o enlace de una sala ya conocida). */
  reentrada: boolean;
  /**
   * Ya se vio el lobby en esta página. Si la partida empieza después de ver el lobby no hubo nada
   * que descartar al recargar (la partida no se había empezado a jugar).
   */
  vioLobby: boolean;
  /** La sala nació de una revancha: el lobby recuerda pasar el enlace al grupo. */
  deRevancha: boolean;
  /**
   * Revancha: configuración y número de bots del grupo anterior. Cuando esta sala (nueva) esté
   * lista, el anfitrión los aplica en el lobby y esto se vacía.
   */
  revancha: { config: GameConfig; bots: number } | null;
}

/** Cómo se crean las sesiones remotas (las pruebas lo sustituyen para no abrir conexiones). */
export const dependencias = { crearSesionRemota };

export interface OpcionesSalaEnLinea {
  nombre?: string;
  espectador?: boolean;
  reentrada?: boolean;
  revancha?: DatosSala["revancha"];
  /** Una sesión ya creada (pruebas). */
  sesion?: Sesion;
}

/** Cómo se creó la partida (sin la semilla): sirve para la revancha y para saber quién es bot. */
export type DatosPartida = Omit<OpcionesSesionLocal, "semilla"> & {
  /**
   * Modo remoto: el asiento de este dispositivo (`""` si solo mira). `Partida` lo usa para elegir quién mira
   * y quién decide, y no hay relevo ni bots locales. Ausente en la partida local.
   */
  local?: PlayerId;
};

export interface EstadoApp {
  pantalla: Pantalla;
  sesion: Sesion | null;
  partida: DatosPartida | null;
  /** La partida viene de «Continuar»: la pantalla avisa una vez de lo que no se guardó. */
  restaurada: boolean;
  /** La sala en línea (null en la partida local). */
  sala: DatosSala | null;
  /** Código que Unirse muestra escrito de entrada (viene del enlace de invitación). */
  codigoInicial: string;
  /** Aviso que Unirse muestra de entrada (un `?sala=` mal formado). */
  avisoUnirse: string;
  irAInicio(): void;
  irAPreparar(): void;
  irAEnLinea(): void;
  /** Pantalla «Unirse a una sala», con el código ya escrito si se conoce. */
  irAUnirse(codigo?: string): void;
  /**
   * Se une a la sala `codigo` (la crea la API aparte): abre la sesión remota, pasa al lobby y pone
   * `?sala=` en la dirección para que recargar reentre.
   */
  usarSalaEnLinea(codigo: string, opciones?: OpcionesSalaEnLinea): void;
  /**
   * Cuando la sala ya tiene estado (`lista()`) y la partida empezó (o terminó), pasa a la partida o a
   * los resultados. Devuelve false si aún no hay nada que mostrar o la sala sigue en el lobby.
   */
  entrarAPartidaEnLinea(): boolean;
  /** Al abrir la aplicación con `?sala=CODIGO`: reentra si hay asiento guardado; si no, abre Unirse. */
  iniciarDesdeUrl(): void;
  /**
   * Revancha en línea (solo el anfitrión): crea una sala nueva y entra a ella con la misma
   * configuración y bots. Devuelve el texto del error si no se pudo crear.
   */
  revanchaEnLinea(): Promise<string | null>;
  /** Crea la partida local y pasa a la pantalla de partida. */
  empezar(datos: DatosPartida, semilla?: number): void;
  /** Recupera la partida guardada; false si no hay o no se puede cargar. */
  continuar(): boolean;
  irAResultados(): void;
  /** Ayuda de desarrollo (`?auto=1`): pasa a un humano a bot para que la partida siga sola. */
  pasarABot(id: string): void;
  /** Misma configuración y jugadores, partida nueva. */
  revancha(semilla?: number): void;
}

/**
 * Semilla de una partida nueva: aleatoria. Ayuda de desarrollo documentada: con `?auto=1&semilla=N`
 * en la dirección la semilla es N (partidas reproducibles para la prueba de punta a punta).
 */
export const semillaAleatoria = (): number =>
  semillaFijada() ?? Math.floor(Math.random() * 0x100000000);

function pararBots(s: Sesion | null): void {
  (s as { detener?: () => void } | null)?.detener?.();
}

/** Cierra la conexión de una sesión remota (la local no tiene). */
function cerrarRed(s: Sesion | null): void {
  (s as { cerrar?: () => void } | null)?.cerrar?.();
}

export const useApp = create<EstadoApp>((set, get) => ({
  pantalla: "inicio",
  sesion: null,
  partida: null,
  restaurada: false,
  sala: null,
  codigoInicial: "",
  avisoUnirse: "",
  irAInicio() {
    pararBots(get().sesion);
    cerrarRed(get().sesion);
    fijarSalaEnUrl(null);
    set({
      pantalla: "inicio",
      sesion: null,
      partida: null,
      restaurada: false,
      sala: null,
      codigoInicial: "",
      avisoUnirse: "",
    });
  },
  irAEnLinea() {
    set({ pantalla: "enlinea" });
  },
  irAPreparar() {
    set({ pantalla: "preparar" });
  },
  irAUnirse(codigo = "") {
    set({ pantalla: "unirse", codigoInicial: codigo, avisoUnirse: "" });
  },
  usarSalaEnLinea(codigo, opciones = {}) {
    pararBots(get().sesion);
    cerrarRed(get().sesion);
    const espectador = opciones.espectador === true;
    const nombre = opciones.nombre ?? leerAsiento(codigo)?.nombre ?? "";
    const sesion =
      opciones.sesion ??
      dependencias.crearSesionRemota({
        codigo,
        nombre,
        ...(espectador ? { rol: "spectator" as const } : {}),
      });
    fijarSalaEnUrl(codigo);
    set({
      pantalla: "sala",
      sesion,
      partida: null,
      restaurada: false,
      codigoInicial: "",
      sala: {
        codigo,
        nombre,
        espectador,
        reentrada: opciones.reentrada === true,
        vioLobby: false,
        deRevancha: opciones.revancha !== undefined,
        revancha: opciones.revancha ?? null,
      },
    });
  },
  entrarAPartidaEnLinea() {
    const { sesion, sala } = get();
    const remota = sesion as SesionRemota | null;
    if (!remota || !sala || typeof remota.lista !== "function" || !remota.lista()) return false;
    const yo = remota.yo();
    const publico = remota.vista(yo).publico;
    if (publico.status === "GAME_OVER") borrarAsiento(sala.codigo); // el asiento ya no sirve
    if (publico.status === "LOBBY") {
      if (!sala.vioLobby) set({ sala: { ...sala, vioLobby: true } });
      return false;
    }
    const ids = publico.turnOrder.length > 0 ? publico.turnOrder : Object.keys(publico.players);
    const jugadores = ids.flatMap((id) => {
      const p = publico.players[id];
      return p ? [{ id, nombre: p.name, color: p.color, bot: p.isBot }] : [];
    });
    const partida: DatosPartida = {
      mapa: publico.config.mapId,
      jugadores,
      config: publico.config,
      local: yo,
    };
    set({
      pantalla: publico.status === "GAME_OVER" ? "resultados" : "partida",
      partida,
      // Recargar con colocaciones sin confirmar las pierde: solo se avisa si se reentró a una partida ya empezada.
      restaurada: sala.reentrada && !sala.vioLobby && yo !== "",
    });
    return true;
  },
  iniciarDesdeUrl() {
    if (get().pantalla !== "inicio") return;
    const codigo = codigoDeUrl(window.location.search);
    if (codigo === null) {
      const crudo = new URLSearchParams(window.location.search).get("sala");
      if (crudo !== null) {
        set({
          pantalla: "unirse",
          codigoInicial: crudo,
          avisoUnirse:
            "El enlace de la sala no es válido: el código debe tener 6 caracteres. Escríbelo abajo.",
        });
      }
      return;
    }
    const asiento = leerAsiento(codigo);
    if (asiento) get().usarSalaEnLinea(codigo, { nombre: asiento.nombre, reentrada: true });
    else get().irAUnirse(codigo);
  },
  async revanchaEnLinea() {
    const { sala, partida } = get();
    if (!sala || !partida) return "No hay ninguna sala de la que repetir la partida.";
    const config = partida.config;
    const bots = partida.jugadores.filter((j) => j.bot).length;
    try {
      const { codigo } = await crearSala();
      borrarAsiento(sala.codigo);
      get().usarSalaEnLinea(codigo, { nombre: sala.nombre, revancha: { config, bots } });
      return null;
    } catch (error) {
      return error instanceof ErrorApi ? error.message : "No se pudo crear la sala nueva.";
    }
  },
  empezar(datos, semilla = semillaAleatoria()) {
    olvidarMisionesLocales();
    pararBots(get().sesion);
    cerrarRed(get().sesion);
    const sesion = crearSesionLocal({ ...datos, semilla });
    fijarSalaEnUrl(null);
    set({ pantalla: "partida", sesion, partida: datos, restaurada: false, sala: null });
  },
  continuar() {
    try {
      const sesion = restaurarSesionLocal();
      if (!sesion) return false;
      const partida = sesion.opcionesRevancha();
      const id = partida.jugadores[0]?.id;
      // Una vista de prueba: si el estado guardado es incoherente, falla aquí y no en pantalla.
      const terminada = id !== undefined && sesion.vista(id).publico.status === "GAME_OVER";
      for (const j of partida.jugadores) sesion.vista(j.id);
      fijarSalaEnUrl(null);
      set({
        pantalla: terminada ? "resultados" : "partida",
        sesion,
        partida,
        restaurada: true,
        sala: null,
      });
      return true;
    } catch (error) {
      console.error("continuar: el guardado no se pudo cargar", error);
      return false;
    }
  },
  irAResultados() {
    const sala = get().sala;
    if (sala) borrarAsiento(sala.codigo);
    pararBots(get().sesion);
    set({ pantalla: "resultados" });
  },
  pasarABot(id) {
    const { sesion, partida } = get();
    const s = sesion as { volverBot?: (p: string) => void } | null;
    if (!s?.volverBot || !partida) return;
    set({
      partida: {
        ...partida,
        jugadores: partida.jugadores.map((j) => (j.id === id ? { ...j, bot: true } : j)),
      },
    });
    s.volverBot(id);
  },
  revancha(semilla = semillaAleatoria()) {
    const { partida } = get();
    if (!partida) return;
    get().empezar(partida, semilla);
  },
}));
