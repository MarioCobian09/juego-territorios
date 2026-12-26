// Sesión remota (Fase 2): la misma interfaz `Sesion` que la local, pero el estado viene del
// servidor (mensajes `sync`/`events`/`private`, ADR-0027) y las jugadas se envían por red. La
// interfaz de partida no se entera: `vista()` reconstruye con el motor lo que el jugador puede
// ver y `enviar` devuelve `{ ok: true }` al mandar; los rechazos llegan después como `error`
// (D12) y se muestran en `AvisoRed`, fuera de `Partida`.
import { estadoDeMirada, nextActors, tradeValue } from "@territorios/shared";
import type {
  Action,
  ErrorCode,
  GameEvent,
  GameState,
  MensajeChat,
  MensajeServidor,
  PlayerId,
} from "@territorios/shared";
import {
  conectarColyseus,
  type Caida,
  type Conectar,
  type Enlace,
  type EstadoConexion,
  type OpcionesConexion,
} from "../../net/conexion";
import { construirVista } from "../comun/vista";
import type { Ayudas, ResultadoEnvio, Sesion, Vista } from "../tipos";
import { Espejo } from "./espejo";

/** Ayudas de un espectador (o de un jugador sin su `private` todavía): nada que sugerir. */
const SIN_AYUDAS: Ayudas = {
  refuerzos: () => null,
  canje: () => null,
  valorCanje: tradeValue,
  dados: () => null,
  desgloseRefuerzos: () => null,
  minimoConquista: () => null,
  moverTropas: () => null,
  probabilidad: () => 0,
};

/** Cuánto espera el cerrojo una respuesta del servidor antes de soltarse (ms). */
export const ESPERA_CERROJO_MS = 6000;
/** Cuánto se espera un `sync` pedido antes de volver a pedirlo (ms). */
const ESPERA_RESYNC_MS = 3000;

/** Mensajes del chat que se conservan en pantalla. */
const MAX_CHAT_VISIBLE = 100;

/** Un aviso de red para el usuario: el último error del servidor o un fallo de la sesión. */
export interface ErrorRed {
  code: ErrorCode | "SIN_RESPUESTA";
  mensaje: string;
  /** `actionRef` del servidor, si lo trajo. */
  ref?: number;
}

const TEXTOS_ERROR: Record<ErrorCode, string> = {
  NOT_YOUR_TURN: "No es tu turno.",
  WRONG_PHASE: "Esa jugada no se puede hacer en esta fase.",
  INVALID_TERRITORY: "Ese territorio no es válido para la jugada.",
  NOT_OWNER: "Ese territorio no es tuyo.",
  NOT_ADJACENT: "Los territorios no son vecinos.",
  NOT_CONNECTED: "Los territorios no están conectados por tus territorios.",
  INSUFFICIENT_ARMIES: "No hay ejércitos suficientes para eso.",
  INVALID_COUNT: "La cantidad no es válida.",
  INVALID_CARD_SET: "Esas cartas no forman un grupo canjeable.",
  MUST_TRADE_CARDS: "Tienes que canjear cartas antes de seguir.",
  PENDING_CONQUEST_MOVE: "Antes tienes que mover tropas al territorio conquistado.",
  NOT_HOST: "Solo el anfitrión puede hacer eso.",
  GAME_FULL: "La sala está llena.",
  RATE_LIMITED: "Vas demasiado rápido: espera un momento.",
  INVALID_CONFIG: "La configuración no es válida.",
  COLOR_TAKEN: "Ese color ya está elegido.",
  PLAYERS_NOT_READY: "Faltan jugadores por marcarse listos.",
  INVALID_ACTION: "La jugada no se pudo aplicar.",
};

/** Acciones del lobby: `validActions` no las lista, el servidor decide. */
const ACCIONES_LOBBY = new Set<Action["type"]>([
  "SET_READY",
  "PICK_COLOR",
  "UPDATE_CONFIG",
  "START_GAME",
  "ADD_BOT",
  "REMOVE_PLAYER",
]);

const ACCIONES_ANFITRION = new Set<Action["type"]>([
  "UPDATE_CONFIG",
  "START_GAME",
  "ADD_BOT",
  "REMOVE_PLAYER",
]);

/** Campos que varían dentro de una misma jugada «representante» de `validActions`. */
const CAMPOS_LIBRES = new Set(["count", "stopAt", "bonusTerritory"]);

function clave(a: Action): string {
  const base: Record<string, unknown> = {};
  for (const k of Object.keys(a).sort()) {
    if (CAMPOS_LIBRES.has(k)) continue;
    const v = (a as unknown as Record<string, unknown>)[k];
    // El orden de las cartas de un canje no importa.
    base[k] = k === "cardIds" && Array.isArray(v) ? [...v].sort() : v;
  }
  return JSON.stringify(base);
}

/**
 * ¿Está `accion` entre las que la Vista lista? `validActions` solo lista representantes de las
 * cantidades (1 y el máximo, o el mínimo y el máximo): se acepta cualquier entero entre ellos.
 * Es un filtro previo; el servidor sigue siendo la autoridad.
 */
export function admitida(acciones: readonly Action[], accion: Action): boolean {
  const k = clave(accion);
  const iguales = acciones.filter((a) => a.type === accion.type && clave(a) === k);
  if (iguales.length === 0) return false;
  if (
    accion.type === "PLACE" ||
    accion.type === "FORTIFY" ||
    accion.type === "MOVE_AFTER_CONQUEST"
  ) {
    const cantidades = iguales.map((a) => (a as { count: number }).count);
    return (
      Number.isInteger(accion.count) &&
      accion.count >= Math.min(...cantidades) &&
      accion.count <= Math.max(...cantidades)
    );
  }
  if (accion.type === "AUTO_ATTACK") return Number.isInteger(accion.stopAt) && accion.stopAt >= 0;
  return true;
}

export interface OpcionesSesionRemota {
  conectar: Conectar;
  /** Reloj local en ms (por defecto `Date.now`). */
  reloj?: () => number;
  /** Cuánto espera el cerrojo una respuesta antes de soltarse. */
  esperaCerrojoMs?: number;
}

interface Cerrojo {
  /** `seq` del espejo al enviar. */
  seqEnvio: number;
  /**
   * Se envió en el lobby: sus jugadas aceptadas no traen eventos de juego ni cambian `acciones`
   * (`validActions` no lista las del lobby), así que basta con que `seq` avance.
   */
  lobby: boolean;
  /** `acciones` de la Vista al enviar (JSON), para saber si la respuesta las cambió. */
  accionesAlEnviar: string;
  /** Cuántas jugadas de este lote siguen sin respuesta. */
  esperadas: number;
  refs: Set<number>;
  /** `seq` que respondió la última jugada del lote (llega en el `private`, antes del `events`). */
  respondido: number | null;
  temporizador: ReturnType<typeof setTimeout>;
}

export class SesionRemota implements Sesion {
  private espejo = Espejo.vacio();
  private enlace: Enlace | null = null;
  private estadoConexion: EstadoConexion = "conectando";
  private motivoCaida: Caida | null = null;
  private huboConexion = false;
  private errorRed: ErrorRed | null = null;
  private siguienteRef = 1;
  private cerrojo: Cerrojo | null = null;
  /** Dentro de la misma tanda síncrona del primer envío (las jugadas de un lote entran juntas). */
  private enLote = false;
  private resyncPedidoEn: number | null = null;
  /** Reloj del servidor menos reloj local, del último mensaje. */
  private desfase = 0;
  private cache: { espejo: Espejo; para: PlayerId; vista: Vista } | null = null;
  private cacheEstado: { espejo: Espejo; estado: GameState } | null = null;
  private mensajesChat: readonly MensajeChat[] = [];
  private readonly oyentes = new Set<() => void>();
  private readonly reloj: () => number;
  private readonly esperaCerrojoMs: number;

  constructor(op: OpcionesSesionRemota) {
    this.reloj = op.reloj ?? Date.now;
    this.esperaCerrojoMs = op.esperaCerrojoMs ?? ESPERA_CERROJO_MS;
    this.enlace = op.conectar({
      mensaje: (m) => this.recibir(m),
      estado: (e, c) => this.cambioConexion(e, c),
    });
    if (typeof document !== "undefined")
      document.addEventListener("visibilitychange", this.avisarPresencia);
  }

  /**
   * Avisa al servidor de si la partida está a la vista: con el celular bloqueado o en otra app la
   * conexión puede seguir viva y los demás esperarían sin saber por qué (ADR-0048).
   */
  private readonly avisarPresencia = (): void => {
    if (this.estadoConexion !== "conectada" || this.enlace === null) return;
    if (this.espejo.you?.role !== "player") return;
    this.enlace.enviar({ type: "presence", visible: document.visibilityState === "visible" });
  };

  // --- Lo que la interfaz lee ---

  /** ¿Ya hay todo lo necesario para mirar la partida (estado público y, si juega, su `private`)? */
  lista(): boolean {
    const e = this.espejo;
    return (
      e.publico !== null && e.you !== null && (e.you.role === "spectator" || e.privado !== null)
    );
  }

  /** Mi asiento (`""` si soy espectador o aún no hay `sync`). */
  yo(): PlayerId {
    return this.espejo.you?.player ?? "";
  }

  /** Cuántos eventos públicos han llegado en total (sube con cada uno; un `sync` no lo baja). */
  contadorEventos(): number {
    return this.espejo.contador;
  }

  /** `seq` del último estado público aplicado. */
  seq(): number {
    return this.espejo.seq;
  }

  rol(): "player" | "spectator" | null {
    return this.espejo.you?.role ?? null;
  }

  conexion(): EstadoConexion {
    return this.estadoConexion;
  }

  /** Por qué se cayó la conexión para siempre (null mientras sigue o reconecta). */
  caida(): Caida | null {
    return this.motivoCaida;
  }

  ultimoError(): ErrorRed | null {
    return this.errorRed;
  }

  /** Quita el aviso de error (el usuario lo leyó). */
  descartarError(): void {
    if (this.errorRed === null) return;
    this.errorRed = null;
    this.notificar();
  }

  /** Tiempo que queda del plazo vigente (defensa o turno), en ms, con el reloj del servidor. */
  plazo(): { restante: number } | null {
    const p = this.espejo.publico;
    if (p === null) return null;
    const limite = p.pendingDefense?.deadline ?? p.turnDeadline;
    if (limite === null || limite === undefined) return null;
    return { restante: Math.max(0, limite - (this.reloj() + this.desfase)) };
  }

  /** Ms que faltan para `hora` (del servidor), p. ej. el cierre de una votación. */
  restanteHasta(hora: number): number {
    return Math.max(0, hora - (this.reloj() + this.desfase));
  }

  vista(para: PlayerId): Vista {
    const e = this.espejo;
    if (e.publico === null) throw new Error("SesionRemota: aún no hay estado del servidor");
    if (this.cache && this.cache.espejo === e && this.cache.para === para) return this.cache.vista;
    const publico = structuredClone(e.publico);
    const esMio = e.you?.role === "player" && e.you.player === para && e.privado !== null;
    let vista: Vista;
    if (esMio) {
      const v = construirVista(this.estadoDeMirada(para), para, e.canjeTurno);
      // `cardCount` de los demás no sale de la mirada (sus manos están vacías): vale el del servidor.
      vista = { ...v, publico };
    } else {
      vista = {
        yo: para,
        publico,
        mano: [],
        mision: null,
        progreso: null,
        acciones: [],
        colocacion: null,
        ayudas: SIN_AYUDAS,
        ...(publico.reinos ? { reinos: publico.reinos } : {}),
      };
    }
    this.cache = { espejo: e, para, vista };
    return vista;
  }

  eventos(): GameEvent[] {
    return [...this.espejo.eventos];
  }

  /** Quienes pueden actuar ahora (de la mirada: de los demás solo se sabe lo público). */
  quienDecide(): PlayerId[] {
    if (this.espejo.publico === null) return [];
    return nextActors(this.estadoDeMirada(this.yo()));
  }

  suscribir(cb: () => void): () => void {
    this.oyentes.add(cb);
    return () => {
      this.oyentes.delete(cb);
    };
  }

  /** Mensajes del chat de la sala, del más viejo al más nuevo. */
  chat(): readonly MensajeChat[] {
    return this.mensajesChat;
  }

  /** Escribe en el chat; false si ahora no hay conexión (el texto no se pierde: sigue en el campo). */
  enviarChat(texto: string): boolean {
    if (this.estadoConexion !== "conectada" || this.enlace === null) return false;
    this.enlace.enviar({ type: "chat", text: texto });
    return true;
  }

  /** Ya se vio todo lo que ha llegado: si un bot esperaba por mí, sigue (ADR-0048). */
  visto(): void {
    if (this.estadoConexion !== "conectada" || this.espejo.you?.role !== "player") return;
    this.enlace?.enviar({ type: "seen", seq: this.espejo.seq });
  }

  // --- Envío ---

  /**
   * Envía la jugada. Devuelve `{ ok: true, eventos: [] }` en cuanto sale (D12); lo que el
   * servidor rechace llega después como `error` (`ultimoError()`). Cerrojo: tras el primer envío
   * (y las jugadas de su misma tanda síncrona: un lote como «colocar y terminar fase») no se
   * envía otra hasta la siguiente `seq` o un `error`; una jugada descartada por el cerrojo
   * devuelve `ok: true` sin enviar nada. Solo la primera jugada de un lote se comprueba contra
   * `Vista.acciones` (las siguientes dependen de la anterior, que aún no ha vuelto).
   */
  enviar(jugador: PlayerId, accion: Action): ResultadoEnvio {
    const e = this.espejo;
    if (this.estadoConexion !== "conectada" || e.publico === null || this.enlace === null) {
      return { ok: false, error: "INVALID_ACTION" };
    }
    if (e.you?.role !== "player" || e.you.player !== jugador) {
      return { ok: false, error: "INVALID_ACTION" };
    }
    // Solo el anfitrión configura, añade bots, quita jugadores y empieza (el servidor lo vuelve a comprobar).
    if (
      e.publico.status === "LOBBY" &&
      ACCIONES_ANFITRION.has(accion.type) &&
      e.publico.players[jugador]?.isHost !== true
    ) {
      return { ok: false, error: "NOT_HOST" };
    }
    // Votar sobre un ausente (ADR-0031) vale en cualquier momento: ni cerrojo ni turno.
    if (accion.type === "VOTE_ABSENT") {
      this.enlace.enviar({
        type: "action",
        ref: this.siguienteRef++,
        action: structuredClone(accion),
      });
      return { ok: true, eventos: [] };
    }
    if (this.cerrojo !== null && !this.enLote) return { ok: true, eventos: [], descartada: true };

    if (!this.enLote) {
      const lobby = e.publico.status === "LOBBY" && ACCIONES_LOBBY.has(accion.type);
      // SKIP_TURN y SET_DEFENDER_DICE (anfitrión) no están en `validActions`: el servidor decide.
      const delAnfitrion =
        accion.type === "SKIP_TURN" ||
        accion.type === "SET_DEFENDER_DICE" ||
        accion.type === "SET_TURN_TIMER";
      if (!lobby && !delAnfitrion) {
        const { acciones, colocacion } = this.vista(jugador);
        if (accion.type === "REINOS") {
          // Reinos no pasa por `validActions` (la pantalla solo ofrece lo válido): basta con que le toque.
          if (!this.quienDecide().includes(jugador)) return { ok: false, error: "NOT_YOUR_TURN" };
        } else {
          // UNPLACE tampoco está en `validActions`: lo retirable va en `colocacion`.
          const vale =
            accion.type === "UNPLACE"
              ? accion.count <= (colocacion?.retirables?.[accion.territory] ?? 0)
              : admitida(acciones, accion);
          if (!vale) {
            return { ok: false, error: acciones.length === 0 ? "NOT_YOUR_TURN" : "INVALID_ACTION" };
          }
        }
      }
    }

    const ref = this.siguienteRef++;
    if (this.cerrojo === null) {
      this.enLote = true;
      queueMicrotask(() => {
        this.enLote = false;
      });
      this.cerrojo = {
        seqEnvio: e.seq,
        lobby: e.publico.status === "LOBBY",
        accionesAlEnviar: this.firmaDeAcciones(),
        esperadas: 0,
        refs: new Set(),
        respondido: null,
        temporizador: setTimeout(() => this.cerrojoVencido(), this.esperaCerrojoMs),
      };
    }
    this.cerrojo.esperadas++;
    this.cerrojo.refs.add(ref);
    this.enlace.enviar({ type: "action", ref, action: structuredClone(accion) });
    return { ok: true, eventos: [] };
  }

  /** Cierra la conexión (al salir de la partida). */
  cerrar(): void {
    if (typeof document !== "undefined")
      document.removeEventListener("visibilitychange", this.avisarPresencia);
    this.liberarCerrojo();
    this.enlace?.cerrar();
    this.enlace = null;
    if (this.estadoConexion !== "caida") {
      this.estadoConexion = "caida";
      this.notificar();
    }
  }

  // --- Lo que llega de la conexión ---

  private recibir(m: MensajeServidor): void {
    if (m.type === "error") {
      this.recibirError(m);
      return;
    }
    if (m.type === "chat") {
      this.mensajesChat = (m.historial ? m.mensajes : [...this.mensajesChat, ...m.mensajes]).slice(
        -MAX_CHAT_VISIBLE,
      );
      this.notificar();
      return;
    }
    const habiaPartida = this.lista();
    const { espejo, resync } = this.espejo.aplicar(m);
    const cambio = espejo !== this.espejo;
    this.espejo = espejo;
    if (m.type === "sync" || (cambio && m.type === "events")) this.desfase = m.t - this.reloj();
    if (m.type === "sync") {
      this.resyncPedidoEn = null;
      // El servidor da por visible a quien acaba de entrar: si no lo está, se le dice.
      if (typeof document !== "undefined" && document.visibilityState === "hidden")
        this.avisarPresencia();
    }
    if (m.type === "private" && m.ack !== undefined) this.anotarAck(m.ack, m.seq);
    if (this.cerrojo !== null && (m.type === "sync" || this.respondeAlCerrojo(m))) {
      this.liberarCerrojo();
    }
    if (resync) this.pedirResync();
    if (!cambio && (m.type === "sync" || m.type === "private")) return; // nada nuevo que pintar
    // Tras un `sync` llega enseguida el `private` del jugador: pintar entre los dos mostraría la
    // pantalla sin cartas ni acciones (un parpadeo).
    if (m.type === "sync" && habiaPartida && m.you.role === "player") return;
    // Un `private` de una `seq` aún no aplicada va seguido de su `events`: se espera a este para
    // no mostrar una vista mixta (mano nueva con estado público viejo).
    if (m.type === "private" && m.seq > this.espejo.seq) return;
    this.notificar();
  }

  /** El servidor atendió una jugada del lote; con todas, basta esperar el `events` de esa `seq`. */
  private anotarAck(ref: number, seq: number): void {
    const c = this.cerrojo;
    if (c === null || !c.refs.delete(ref)) return;
    if (c.refs.size === 0) c.respondido = seq;
  }

  /**
   * ¿Este `events` cubre la respuesta a lo enviado? Solo si su `seq` llega a `seqEnvio + enviadas` Y
   * trae eventos de juego (no solo `PLAYER_CONNECTION`) o cambió la lista de `acciones`: un cambio
   * ajeno (entra un espectador, otro se desconecta) no suelta el cerrojo. Riesgo residual: otro
   * jugador que actúa a la vez puede soltarlo antes de tiempo (lo peor: un doble envío posible);
   * y una jugada aceptada sin eventos ni cambio de acciones solo se suelta con el `ack`.
   */
  private respondeAlCerrojo(m: MensajeServidor): boolean {
    const c = this.cerrojo;
    if (c === null) return false;
    if (c.respondido !== null && this.espejo.seq >= c.respondido) return true;
    if (m.type !== "events" || this.espejo.seq < c.seqEnvio + c.esperadas) return false;
    if (c.lobby) return true;
    if (m.events.some((e) => e.type !== "PLAYER_CONNECTION" && e.type !== "PLAYER_SUBSTITUTED"))
      return true;
    return this.firmaDeAcciones() !== c.accionesAlEnviar;
  }

  /** Lo que cambia cuando la jugada propia surte efecto: las acciones válidas o, en Reinos, su tablero. */
  private firmaDeAcciones(): string {
    return JSON.stringify(this.espejo.publico?.reinos ?? this.vista(this.yo()).acciones);
  }

  private recibirError(m: Extract<MensajeServidor, { type: "error" }>): void {
    const global = m.code === "RATE_LIMITED" || m.actionRef === undefined;
    const mio = m.actionRef !== undefined && this.cerrojo?.refs.has(m.actionRef) === true;
    if (global || mio) this.liberarCerrojo(); // RATE_LIMITED y errores sin actionRef: descarte global
    this.errorRed = {
      code: m.code,
      mensaje:
        m.code === "INVALID_ACTION" && m.message ? m.message : (TEXTOS_ERROR[m.code] ?? m.message),
      ...(m.actionRef !== undefined ? { ref: m.actionRef } : {}),
    };
    this.notificar();
  }

  private cambioConexion(e: EstadoConexion, caida?: Caida): void {
    const volvio = e === "conectada" && this.huboConexion;
    this.estadoConexion = e;
    if (e === "conectada") {
      this.huboConexion = true;
      this.motivoCaida = null;
    }
    if (e === "caida") this.motivoCaida = caida ?? null;
    if (e !== "conectada") this.liberarCerrojo(); // lo enviado antes de caer no tendrá respuesta
    if (volvio) {
      // Al volver con el token el servidor manda `sync`; se pide además para no depender del orden.
      this.resyncPedidoEn = null;
      this.pedirResync();
    }
    this.notificar();
  }

  private pedirResync(): void {
    const ahora = this.reloj();
    if (this.resyncPedidoEn !== null && ahora - this.resyncPedidoEn < ESPERA_RESYNC_MS) return;
    this.resyncPedidoEn = ahora;
    this.enlace?.enviar({ type: "resync" });
  }

  private cerrojoVencido(): void {
    if (this.cerrojo === null) return;
    this.liberarCerrojo();
    this.errorRed = {
      code: "SIN_RESPUESTA",
      mensaje: "El servidor no respondió a tu jugada. Inténtalo de nuevo.",
    };
    this.notificar();
  }

  private liberarCerrojo(): void {
    if (this.cerrojo === null) return;
    clearTimeout(this.cerrojo.temporizador);
    this.cerrojo = null;
  }

  private estadoDeMirada(para: PlayerId): GameState {
    const e = this.espejo;
    if (this.cacheEstado && this.cacheEstado.espejo === e && para === this.yo()) {
      return this.cacheEstado.estado;
    }
    const jugador = e.you?.role === "player" && e.you.player === para ? para : null;
    const estado = estadoDeMirada(e.publico as NonNullable<typeof e.publico>, e.privado, jugador);
    if (para === this.yo()) this.cacheEstado = { espejo: e, estado };
    return estado;
  }

  private notificar(): void {
    for (const cb of [...this.oyentes]) {
      try {
        cb();
      } catch (error) {
        // Un oyente que falla no debe impedir avisar a los demás.
        console.error("SesionRemota: un oyente lanzó un error", error);
      }
    }
  }
}

/** Sesión remota sobre la conexión real con Colyseus. */
export function crearSesionRemota(opciones: OpcionesConexion): SesionRemota {
  return new SesionRemota({ conectar: conectarColyseus(opciones) });
}
