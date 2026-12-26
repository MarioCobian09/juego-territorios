// Núcleo de la sala (ADR-0027, D4): toda la lógica de una sala sin red ni Colyseus. Recibe
// conexiones, valida los mensajes, invoca el motor y decide qué se envía a quién. La `GameRoom`
// solo traduce eventos de Colyseus a estas llamadas; las pruebas usan un `Reloj` falso y una
// `Salida` espía.
import { createHash, randomBytes } from "node:crypto";
import { ajustarDefensa } from "./defensa";
import {
  MAX_NOMBRE,
  MAX_PAYLOAD_BYTES,
  RITMO_NORMAL,
  absenceVoteResult,
  applyAction,
  applyTimeout,
  castAbsenceVote,
  clearAbsence,
  createGame,
  esperaDeBot,
  joinLobby,
  leaveLobby,
  nextActors,
  normalizarNombre,
  openAbsenceVote,
  restoreRng,
  setConnection,
  setSpectators,
  snapshotPrivado,
  substitutePlayer,
  toPublicState,
  validarMensaje,
  validateConfig,
  votersFor,
  type ErrorCode,
  type GameConfig,
  type GameEvent,
  type GameState,
  type MensajeServidor,
  type PlayerId,
  type PrivateEvent,
  type PublicGameState,
  type RngState,
  type Rol,
  type Yo,
} from "@territorios/shared";
import {
  LIMITE_MENSAJES,
  contadorDescartes,
  limiteTasa,
  type LimiteTasa,
  type OpcionesLimite,
} from "./limite";
import type { Reloj } from "./reloj";
import type { Plaza } from "./asientos";
import { Bots } from "./bots";
import { Chat } from "./chat";
import {
  ESPERA_AUSENTE_MS,
  ESPERA_DADOS_MS,
  ESPERA_SALTO_MS,
  GRACIA_AUSENCIA_MS,
  GRACIA_SIN_MIRAR_MS,
  PAUSA_BOT_MS,
  clavePreparacion,
  enPreparacion,
  plazoPreparacion,
  progresoRonda,
  VOTACION_MS,
  vencimiento,
} from "./plazos";
import {
  CIERRE,
  type Asiento,
  type ConexionId,
  type Motor,
  type OpcionesUnirse,
  type RepositorioSala,
  type ResultadoUnirse,
  type ResumenSala,
  type Salida,
} from "./tipos";

/** Textos (en español) que acompañan a cada código de error. */
export const MENSAJES_ERROR: Readonly<Record<ErrorCode, string>> = {
  NOT_YOUR_TURN: "No es tu turno.",
  WRONG_PHASE: "Esa acción no se puede hacer en esta fase.",
  INVALID_TERRITORY: "Ese territorio no es válido.",
  NOT_OWNER: "Ese territorio no es tuyo.",
  NOT_ADJACENT: "Los territorios no son vecinos.",
  NOT_CONNECTED: "Los territorios no están conectados entre sí.",
  INSUFFICIENT_ARMIES: "No hay ejércitos suficientes.",
  INVALID_COUNT: "La cantidad no es válida.",
  INVALID_CARD_SET: "Esas cartas no forman un canje válido.",
  MUST_TRADE_CARDS: "Tienes que canjear cartas antes de seguir.",
  PENDING_CONQUEST_MOVE: "Primero tienes que mover ejércitos al territorio conquistado.",
  NOT_HOST: "Solo el anfitrión puede hacer eso.",
  GAME_FULL: "La sala está llena.",
  RATE_LIMITED: "Vas demasiado rápido: espera un momento.",
  INVALID_CONFIG: "La configuración no es válida.",
  COLOR_TAKEN: "Ese color ya está elegido.",
  PLAYERS_NOT_READY: "Todos los jugadores tienen que estar listos.",
  INVALID_ACTION: "Esa acción no está permitida.",
};

/** D14: un lobby sin jugadores conectados se elimina a los 30 minutos. */
export const ESPERA_LOBBY_VACIO_MS = 30 * 60 * 1000;

/**
 * Una partida en curso sin ningún humano conectado se da por abandonada a los 10 min: la sala sale
 * de memoria y su fila pasa a `abandonada` (no se recupera al reiniciar el servidor). Antes se
 * pausaba y volvía a jugarse sola tras cada reinicio, acumulando salas fantasma (ADR-0029).
 */
export const ESPERA_PARTIDA_SIN_HUMANOS_MS = 10 * 60 * 1000;

export { plazoPreparacion };

/** D9: segundos de reconexión por defecto (`RECONNECT_SECONDS`). */
export const RECONNECT_SECONDS_POR_DEFECTO = 120;

export interface OpcionesNucleo {
  codigo: string;
  config: GameConfig;
  semilla: number;
  reloj: Reloj;
  salida: Salida;
  repo?: RepositorioSala;
  /** Motor de reglas; por defecto el de `@territorios/shared` (las pruebas inyectan uno falso). */
  motor?: Motor;
  /** Dónde se registran los fallos internos; por defecto `console.error`. */
  registro?: (mensaje: string, error: unknown) => void;
  /** Límite de mensajes por conexión (D13); por defecto 50 de ráfaga y 20 por segundo. */
  limite?: OpcionesLimite;
  /** Se llama cuando el lobby lleva `ESPERA_LOBBY_VACIO_MS` sin jugadores conectados (D14). */
  alEliminar?: () => void;
  /** Segundos que un jugador desconectado conserva su asiento antes de pasar a `away` (120). */
  reconnectSeconds?: number;
  /** Ms que falta un jugador antes de votar qué hacer con él (ADR-0031); `Infinity`: no se vota. */
  graciaAusenciaMs?: number;
  /** Partida leída de la base al arrancar el servidor (Tarea 6); hay que llamar a `reanudar()`. */
  recuperada?: PartidaRecuperada;
}

/** Lo que el núcleo necesita para reconstruir una sala guardada. */
export interface PartidaRecuperada {
  estado: GameState;
  seq: number;
  /** Asientos guardados: los humanos con su hash; los bots (`bot: true`) sin token. */
  asientos: Asiento[];
  rngBots: RngState;
}

/** De dónde viene un cambio: se guarda en el registro de acciones y decide si se revierte. */
interface Origen {
  jugador: string;
  accion: unknown;
  /**
   * Una decisión del juego (acción de un jugador, jugada de un bot o resolución por plazo): si no
   * se puede guardar se revierte en memoria. Un cambio de conexión, de espectadores o del lobby
   * no se puede deshacer porque ya ocurrió: se transmite igual y el siguiente guardado lo recoge.
   */
  critico: boolean;
  /** Quien recibe el error genérico si hay que revertir. */
  conn?: ConexionId;
  ref?: number;
  /** Estado del RNG de los bots antes de esta jugada (se restaura si se revierte). */
  botsAntes?: RngState;
  /** Se llama si el cambio se revierte (p. ej. deshacer un asiento recién creado). */
  alRevertir?: () => void;
}

const sistema = (motivo: string, critico = false): Origen => ({
  jugador: "sistema",
  accion: { type: "SISTEMA", motivo },
  critico,
});

/** Tras un fallo consecutivo, espera `PAUSA_BOT_MS × 2^fallos` (con este tope) antes de reintentar. */
const REINTENTO_MAX_MS = 5 * 60 * 1000;

interface Conexion {
  rol: Rol;
  player: PlayerId | null;
  /** Nombre con el que entró un espectador (para el chat). */
  nombre?: string;
  /** Fichas y descartes de un espectador (los de un jugador viven en su asiento). */
  limite: LimiteTasa;
  descartes: { registrar(): boolean };
  /** Ms (reloj del servidor) del último `RATE_LIMITED` enviado, para avisar una vez por segundo. */
  ultimoAviso: number | null;
  /** Ya se encoló su expulsión por exceso de mensajes. */
  expulsando?: boolean;
}

/** D13: 201 mensajes descartados en 10 s expulsan la conexión. */
const MAX_DESCARTES = 201;
const VENTANA_DESCARTES_MS = 10_000;
/** Un solo aviso `RATE_LIMITED` por segundo. */
const INTERVALO_AVISO_MS = 1000;

const MAX_REF = 2 ** 31;

/** Espectadores simultáneos como máximo por sala. */
export const MAX_ESPECTADORES = 20;

function sha256(texto: string): string {
  return createHash("sha256").update(texto).digest("hex");
}

/** Lee `ref` de un mensaje crudo sin ejecutar getters ni lanzar; solo si es un entero válido. */
function leerRef(crudo: unknown): number | undefined {
  try {
    if (typeof crudo !== "object" || crudo === null) return undefined;
    const d = Object.getOwnPropertyDescriptor(crudo, "ref");
    const v: unknown = d?.value;
    return typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= MAX_REF
      ? v
      : undefined;
  } catch {
    return undefined;
  }
}

/** Recorta un texto a `max` caracteres Unicode. */
function recortar(texto: string, max: number): string {
  const cs = Array.from(texto);
  return cs.length <= max ? texto : cs.slice(0, max).join("");
}

export class NucleoSala {
  readonly codigo: string;
  readonly #reloj: Reloj;
  readonly #salida: Salida;
  readonly #repo: RepositorioSala | undefined;
  readonly #motor: Required<Motor>;
  readonly #registro: (mensaje: string, error: unknown) => void;
  readonly #alEliminar: (() => void) | undefined;
  readonly #opcionesLimite: OpcionesLimite;
  /** Cancela el temporizador de eliminación del lobby vacío, si hay uno activo. */
  #cancelarEliminacion: (() => void) | null = null;
  /** Tras `alEliminar` la sala ya no admite entradas. */
  #eliminada = false;

  /** Estado completo: privado de la clase; solo lo lee el repositorio. */
  #estado: GameState;
  #seq = 0;
  readonly #conexiones = new Map<ConexionId, Conexion>();
  readonly #plazas = new Map<PlayerId, Plaza>();
  readonly #porHash = new Map<string, PlayerId>();

  // --- Plazos (Tarea 5) ---
  readonly #reconexionMs: number;
  readonly #graciaMs: number;
  readonly #bots: Bots;
  readonly #chat: Chat;
  /** Único temporizador de plazos activo (turno, defensa, bot o ausente). */
  #cancelarPlan: (() => void) | null = null;
  /** Ms en que mueve el bot pendiente (se fija al aparecer y se limpia al mover). */
  #botEn: number | null = null;
  /** Lo que acaba de pasar: antes de seguir, un bot espera a que se vea (ADR-0046). */
  #ultimos: readonly GameEvent[] = [];
  /** Quiénes están viendo los dados de su batalla y hasta cuándo se les espera (ADR-0048). */
  #viendo: { seq: number; quienes: Set<PlayerId>; hasta: number } | null = null;
  /** Ms en que se resuelve la decisión de un ausente (D9) y la decisión a la que corresponde. */
  #ausenteEn: number | null = null;
  #claveAusente: string | null = null;
  /** Quienes dejaron de mirar la partida sin desconectarse (otra app, pantalla apagada; ADR-0048). */
  readonly #ocultos = new Set<PlayerId>();
  /** Desde cuándo falta cada jugador y el temporizador de las votaciones (ADR-0031). */
  readonly #faltaDesde = new Map<PlayerId, number>();
  #cancelarVotaciones: (() => void) | null = null;
  /** Plazo cuyo `applyTimeout` falló: no se vuelve a programar (evita un bucle). */
  #plazoFallido: number | null = null;
  /** Decisión de preparación en curso, su plazo (D8) y el progreso de su ronda. */
  #clavePrep: string | null = null;
  #plazoPrep: number | null = null;
  #progresoPrep = 0;

  // --- Persistencia (Tarea 6) ---
  /** Hay un guardado en curso: lo que llegue se encola hasta que termine (orden por una cola). */
  #ocupado = false;
  readonly #cola: (() => void)[] = [];
  #esperando: (() => void)[] = [];
  #cerrada = false;
  /** Fallos consecutivos al resolver por el servidor (bot rechazado + `applyTimeout`, o guardado). */
  #fallos = 0;
  /** Ningún reintento antes de esta hora (reloj del servidor): retroceso exponencial tras fallos. */
  #noAntesDe = 0;

  constructor(o: OpcionesNucleo) {
    const invalida = validateConfig(o.config);
    if (invalida) throw new RangeError(`NucleoSala: configuración inválida (${invalida})`);
    this.codigo = o.codigo;
    this.#reloj = o.reloj;
    this.#salida = o.salida;
    this.#repo = o.repo;
    this.#motor = { applyAction, applyTimeout, ...o.motor };
    this.#registro = o.registro ?? ((m, e) => console.error(`[sala ${o.codigo}] ${m}`, e));
    this.#alEliminar = o.alEliminar;
    this.#opcionesLimite = o.limite ?? LIMITE_MENSAJES;
    const segundos = o.reconnectSeconds ?? RECONNECT_SECONDS_POR_DEFECTO;
    if (!(Number.isFinite(segundos) && segundos > 0)) {
      throw new RangeError("NucleoSala: reconnectSeconds inválido");
    }
    this.#reconexionMs = segundos * 1000;
    this.#graciaMs = o.graciaAusenciaMs ?? GRACIA_AUSENCIA_MS;
    this.#bots = new Bots(o.semilla);
    this.#chat = new Chat(o.reloj);
    this.#estado = createGame(o.config, [], o.semilla);
    if (o.recuperada) this.#restaurar(o.recuperada);
    // Una sala que nadie ocupa tampoco debe vivir para siempre (cuenta contra MAX_SALAS).
    this.#vigilarLobbyVacio();
  }

  /** Reconstruye estado, asientos, RNG de los bots y plazo de preparación desde lo guardado. */
  #restaurar(r: PartidaRecuperada): void {
    this.#estado = r.estado;
    this.#seq = r.seq;
    this.#bots.restaurar(r.rngBots);
    for (const a of r.asientos) {
      if (a.bot || a.tokenHash === null) continue;
      this.#plazas.set(a.player, {
        tokenHash: a.tokenHash,
        conn: null,
        limite: limiteTasa(this.#reloj, this.#opcionesLimite),
        descartes: contadorDescartes(this.#reloj, MAX_DESCARTES, VENTANA_DESCARTES_MS),
        cancelarReconexion: null,
      });
      this.#porHash.set(a.tokenHash, a.player);
    }
    // El plazo de preparación (D8) vive en `turnDeadline`: se retoma tal cual.
    this.#clavePrep = clavePreparacion(r.estado);
    this.#plazoPrep = this.#clavePrep === null ? null : r.estado.turnDeadline;
    this.#progresoPrep = progresoRonda(r.estado);
  }

  /**
   * D10: tras recuperar la sala de la base, todos los humanos quedan `reconnecting` (con su
   * temporizador de `RECONNECT_SECONDS`), no hay espectadores y el plazo vigente del turno, de la
   * defensa o de la preparación se alarga hasta al menos `RECONNECT_SECONDS` desde ahora: así el
   * servidor no juega los turnos de todos mientras vuelven. Reprograma los plazos, los bots y los
   * ausentes con el `Reloj`. Devuelve cuando el cambio está guardado.
   */
  reanudar(): Promise<void> {
    if (this.#cerrada || this.#eliminada) return Promise.resolve();
    this.#cuandoLibre(() => {
      const ahora = this.#reloj.ahora();
      const minimo = ahora + this.#reconexionMs;
      let estado = setSpectators(this.#estado, 0);
      for (const [player, plaza] of this.#plazas) {
        plaza.conn = null;
        estado = setConnection(estado, player, "reconnecting");
        // Tras un reinicio faltan todos a la vez: más margen, y sin votaciones a medias.
        estado = { ...estado, absences: {} };
        this.#faltaDesde.set(player, ahora + VOTACION_MS);
      }
      if (estado.status !== "LOBBY" && estado.status !== "GAME_OVER") {
        const alargar = (t: number | null): number | null =>
          t !== null && t < minimo ? minimo : t;
        const turnDeadline = alargar(estado.turnDeadline);
        const defensa = estado.pendingDefense;
        estado = {
          ...estado,
          turnDeadline,
          ...(defensa
            ? { pendingDefense: { ...defensa, deadline: alargar(defensa.deadline) ?? minimo } }
            : {}),
        };
        if (this.#clavePrep !== null) this.#plazoPrep = turnDeadline;
      }
      this.#publicar(estado, [], [], sistema("REANUDAR"), undefined, true);
      for (const [player, plaza] of this.#plazas) this.#armarReconexion(player, plaza);
      this.#vigilarLobbyVacio();
    });
    return this.libre();
  }

  /** ¿Sigue `conn` dentro de la sala? (tras un guardado fallido de su entrada ya no). */
  conectada(conn: ConexionId): boolean {
    return this.#conexiones.has(conn);
  }

  /** Datos de una sala recién creada, para insertar su fila en la base (solo el repositorio). */
  datosIniciales(): { estado: GameState; rngBots: RngState } {
    return { estado: structuredClone(this.#estado), rngBots: this.#bots.estado() };
  }

  /** ¿Hay un guardado en curso? Mientras sea así, `unirse` rechaza (la `GameRoom` espera antes). */
  get ocupado(): boolean {
    return this.#ocupado;
  }

  /** Se cumple cuando no queda ningún guardado en curso ni nada en la cola. */
  libre(): Promise<void> {
    if (!this.#ocupado && this.#cola.length === 0) return Promise.resolve();
    return new Promise((resolver) => this.#esperando.push(resolver));
  }

  /**
   * Cierra la sala (la `GameRoom` se elimina): cancela el plan, las reconexiones y la eliminación,
   * descarta lo encolado y no admite nada más. Espera al guardado en curso, si lo hay.
   */
  cerrar(): Promise<void> {
    this.#cerrada = true;
    this.#cancelarPlan?.();
    this.#cancelarPlan = null;
    this.#cancelarVotaciones?.();
    this.#cancelarVotaciones = null;
    this.#cancelarEliminacion?.();
    this.#cancelarEliminacion = null;
    for (const plaza of this.#plazas.values()) {
      plaza.cancelarReconexion?.();
      plaza.cancelarReconexion = null;
    }
    this.#cola.length = 0;
    return this.libre();
  }

  /** Ejecuta `fn` ya, o cuando termine el guardado en curso (una sola cola por sala). */
  #cuandoLibre(fn: () => void): void {
    if (this.#cerrada) return;
    if (this.#ocupado) {
      this.#cola.push(fn);
      return;
    }
    fn();
  }

  #vaciarCola(): void {
    while (!this.#ocupado && !this.#cerrada) {
      const fn = this.#cola.shift();
      if (!fn) break;
      try {
        fn();
      } catch (e) {
        this.#registro("fallo al procesar un cambio encolado", e);
      }
    }
    if (!this.#ocupado && (this.#cola.length === 0 || this.#cerrada)) {
      const esperando = this.#esperando;
      this.#esperando = [];
      for (const resolver of esperando) resolver();
    }
  }

  // --- Consultas ---

  /** Estado público y su `seq`. */
  instantanea(): { seq: number; estado: PublicGameState } {
    return { seq: this.#seq, estado: toPublicState(this.#estado) };
  }

  resumen(): ResumenSala {
    const s = this.#estado;
    return {
      fase: s.status === "LOBBY" ? "lobby" : s.status === "GAME_OVER" ? "terminada" : "en-curso",
      jugadores: Object.keys(s.players).length,
      maxPlayers: s.config.maxPlayers,
      admiteEspectadores: s.config.allowSpectators,
    };
  }

  /** Vencimiento (ms, reloj del servidor) del plazo de preparación vigente (D8), o `null`. */
  get plazoPreparacion(): number | null {
    return enPreparacion(this.#estado) ? this.#estado.turnDeadline : null;
  }

  /** Mensajes y cambios esperando a que termine un guardado (para comprobar que no crece). */
  get enCola(): number {
    return this.#cola.length;
  }

  /** Conexiones abiertas (jugadores y espectadores). */
  get conectados(): number {
    return this.#conexiones.size;
  }

  // --- Entrada y salida de conexiones ---

  /**
   * Comprueba si `unirse` aceptaría estas opciones, sin cambiar nada (la `GameRoom` lo usa en
   * `onAuth` para rechazar antes de que el cliente quede dentro).
   */
  comprobarUnirse(o: OpcionesUnirse): ErrorCode | null {
    if (this.#eliminada || this.#cerrada) return "INVALID_ACTION";
    if (typeof o !== "object" || o === null) return "INVALID_ACTION";
    if (typeof o.nombre !== "string") return "INVALID_ACTION";
    if (o.token !== undefined && typeof o.token !== "string") return "INVALID_ACTION";
    if (o.rol !== undefined && o.rol !== "player" && o.rol !== "spectator") return "INVALID_ACTION";
    if (o.token !== undefined && this.#porHash.has(sha256(o.token))) return null;
    const s = this.#estado;
    if (o.rol === "spectator") {
      if (!s.config.allowSpectators) return "INVALID_ACTION";
      return this.#contarEspectadores() >= MAX_ESPECTADORES ? "GAME_FULL" : null;
    }
    // Partida empezada y sin asiento: solo se puede mirar (si se permite), nunca ocupar un asiento.
    if (s.status !== "LOBBY") {
      if (!s.config.allowSpectators) return "GAME_FULL";
      return this.#contarEspectadores() >= MAX_ESPECTADORES ? "GAME_FULL" : null;
    }
    if (normalizarNombre(o.nombre) === null) return "INVALID_ACTION";
    if (Object.keys(s.players).length >= s.config.maxPlayers) return "GAME_FULL";
    return null;
  }

  /**
   * Entrada de una conexión. Con un `token` que corresponde a un asiento, recupera ese asiento
   * (y reemplaza a la conexión anterior). Sin token, como jugador solo en el lobby (asiento
   * nuevo, con token nuevo) o, si la sala lo permite, como espectador.
   */
  unirse(conn: ConexionId, o: OpcionesUnirse): ResultadoUnirse {
    // Con un guardado en curso la `GameRoom` espera (`libre()`) antes de llamar aquí.
    if (typeof conn !== "string" || this.#conexiones.has(conn) || this.#ocupado) {
      return { ok: false, error: "INVALID_ACTION" };
    }
    const error = this.comprobarUnirse(o);
    if (error) return { ok: false, error };

    const existente = o.token !== undefined ? this.#porHash.get(sha256(o.token)) : undefined;
    let r: ResultadoUnirse;
    if (existente !== undefined && o.token !== undefined) {
      r = this.#reconectar(conn, existente, o.token);
    } else if (o.rol === "spectator" || this.#estado.status !== "LOBBY") {
      r = this.#entrarEspectador(conn);
      const c = this.#conexiones.get(conn);
      if (c) c.nombre = normalizarNombre(o.nombre) ?? "Espectador";
    } else {
      r = this.#sentarNuevo(conn, o.nombre);
    }
    const historial = this.#chat.historial;
    if (r.ok && historial.length > 0) {
      this.#salida.enviar(conn, { type: "chat", mensajes: [...historial], historial: true });
    }
    this.#vigilarLobbyVacio();
    return r;
  }

  /**
   * Un jugador comparte el límite de mensajes de su asiento (así reconectarse no repone las
   * fichas ni reinicia los descartes tras una expulsión por tasa); un espectador tiene el suyo.
   */
  #nuevaConexion(rol: Rol, player: PlayerId | null): Conexion {
    const plaza = player !== null ? this.#plazas.get(player) : undefined;
    return {
      rol,
      player,
      limite: plaza?.limite ?? limiteTasa(this.#reloj, this.#opcionesLimite),
      descartes:
        plaza?.descartes ?? contadorDescartes(this.#reloj, MAX_DESCARTES, VENTANA_DESCARTES_MS),
      ultimoAviso: null,
    };
  }

  #reconectar(conn: ConexionId, player: PlayerId, token: string): ResultadoUnirse {
    const plaza = this.#plazas.get(player) as Plaza;
    plaza.cancelarReconexion?.();
    plaza.cancelarReconexion = null;
    const anterior = plaza.conn;
    if (anterior !== null && anterior !== conn) {
      this.#conexiones.delete(anterior);
      this.#salida.expulsar(
        anterior,
        CIERRE.REEMPLAZADA,
        "Tu asiento se abrió en otro dispositivo o pestaña.",
      );
    }
    plaza.conn = conn;
    this.#conexiones.set(conn, this.#nuevaConexion("player", player));
    // Al volver recupera su lugar: se cierra la votación y deja de jugar un bot por él.
    this.#faltaDesde.delete(player);
    this.#ocultos.delete(player);
    const estado = clearAbsence(setConnection(this.#estado, player, "connected"), player);
    if (estado !== this.#estado) {
      const eventos: GameEvent[] = [{ type: "PLAYER_CONNECTION", player, status: "connected" }];
      // El `private` de los demás no cambia con una conexión: solo se envía `events`.
      this.#publicar(estado, eventos, [], sistema("CONEXION"), conn, true);
    }
    this.#sincronizar(conn, { role: "player", player });
    return { ok: true, token, rol: "player", player };
  }

  #entrarEspectador(conn: ConexionId): ResultadoUnirse {
    this.#conexiones.set(conn, this.#nuevaConexion("spectator", null));
    // Cambiar el número de espectadores no cambia ningún `private`: solo se envía `events`.
    this.#publicar(
      setSpectators(this.#estado, this.#contarEspectadores()),
      [],
      [],
      sistema("ESPECTADORES"),
      conn,
      true,
    );
    this.#sincronizar(conn, { role: "spectator", player: null });
    return { ok: true, token: "", rol: "spectator", player: null };
  }

  #sentarNuevo(conn: ConexionId, nombre: string): ResultadoUnirse {
    const limpio = normalizarNombre(nombre) as string;
    const id = this.#idLibre();
    const r = joinLobby(this.#estado, id, this.#nombreUnico(limpio));
    if (!r.ok) return { ok: false, error: r.error };

    const token = randomBytes(16).toString("hex");
    const tokenHash = sha256(token);
    this.#plazas.set(id, {
      tokenHash,
      conn: null,
      limite: limiteTasa(this.#reloj, this.#opcionesLimite),
      descartes: contadorDescartes(this.#reloj, MAX_DESCARTES, VENTANA_DESCARTES_MS),
      cancelarReconexion: null,
    });
    this.#porHash.set(tokenHash, id);
    // El primer asiento es una decisión del juego: si no se puede guardar, se deshace y se
    // rechaza la entrada (el token no llega a salir, ver `GameRoom`).
    let revertido = false;
    const origen: Origen = {
      ...sistema("UNIRSE", true),
      alRevertir: () => {
        revertido = true;
        this.#olvidar(id);
        if (this.#conexiones.delete(conn)) {
          this.#salida.expulsar(
            conn,
            CIERRE.RECHAZADA,
            "No se pudo guardar tu entrada. Inténtalo de nuevo.",
          );
        }
      },
    };
    // La plaza aún no tiene conexión: `publicar` no le manda `private` (lo hace `sincronizar`).
    this.#publicar(r.state, [], [], origen, conn);
    if (revertido) return { ok: false, error: "INVALID_ACTION" };
    (this.#plazas.get(id) as Plaza).conn = conn;
    this.#conexiones.set(conn, this.#nuevaConexion("player", id));
    this.#sincronizar(conn, { role: "player", player: id });
    return { ok: true, token, rol: "player", player: id };
  }

  /** Primer `j1`, `j2`… libre. */
  #idLibre(): PlayerId {
    for (let k = 1; ; k++) {
      if (!Object.hasOwn(this.#estado.players, `j${k}`)) return `j${k}`;
    }
  }

  /** Desambigua nombres repetidos con « 2», « 3»… (sin pasar de `MAX_NOMBRE` caracteres). */
  #nombreUnico(base: string): string {
    const usados = new Set(Object.values(this.#estado.players).map((p) => p.name.toLowerCase()));
    if (!usados.has(base.toLowerCase())) return base;
    for (let n = 2; ; n++) {
      const sufijo = ` ${n}`;
      const candidato = recortar(base, MAX_NOMBRE - Array.from(sufijo).length).trimEnd() + sufijo;
      if (!usados.has(candidato.toLowerCase())) return candidato;
    }
  }

  #contarEspectadores(): number {
    let n = 0;
    for (const c of this.#conexiones.values()) if (c.rol === "spectator") n++;
    return n;
  }

  /**
   * Una conexión se fue. `consentido` = salió a propósito: en el lobby libera su asiento; en
   * cualquier otro caso (o si se cayó) el asiento se conserva y el jugador pasa a
   * `reconnecting`.
   */
  salir(conn: ConexionId, consentido: boolean): void {
    this.#cuandoLibre(() => {
      if (!this.#conexiones.has(conn)) return;
      this.#salir(conn, consentido);
      this.#vigilarLobbyVacio();
    });
  }

  #salir(conn: ConexionId, consentido: boolean): void {
    const c = this.#conexiones.get(conn) as Conexion;
    this.#conexiones.delete(conn);

    if (c.rol === "spectator") {
      this.#chat.olvidar(conn);
      this.#publicar(
        setSpectators(this.#estado, this.#contarEspectadores()),
        [],
        [],
        sistema("ESPECTADORES"),
        undefined,
        true,
      );
      return;
    }
    const player = c.player as PlayerId;
    const plaza = this.#plazas.get(player);
    if (plaza) plaza.conn = null;
    this.#ocultos.delete(player);
    this.#yaLoVio(player, Infinity);

    if (consentido && this.#estado.status === "LOBBY") {
      const r = leaveLobby(this.#estado, player);
      if (r.ok) {
        this.#olvidar(player);
        this.#publicar(r.state, [], [], sistema("SALIR"));
      }
      return;
    }
    // Quien sale a propósito no tiene margen: la votación se abre enseguida (ADR-0031).
    this.#faltaDesde.set(player, this.#reloj.ahora() - (consentido ? this.#graciaMs : 0));
    const estado = setConnection(this.#estado, player, "reconnecting");
    if (estado !== this.#estado) {
      const evento: GameEvent = { type: "PLAYER_CONNECTION", player, status: "reconnecting" };
      this.#publicar(estado, [evento], [], sistema("CONEXION"), undefined, true);
    }
    // Tras `RECONNECT_SECONDS` sin volver: `away` (o, en el lobby, se libera el asiento).
    if (plaza && this.#estado.status !== "GAME_OVER") this.#armarReconexion(player, plaza);
  }

  /** Programa el paso de `reconnecting` a `away` (o la liberación del asiento en el lobby). */
  #armarReconexion(player: PlayerId, plaza: Plaza): void {
    plaza.cancelarReconexion?.();
    plaza.cancelarReconexion = this.#reloj.programar(this.#reconexionMs, () => {
      plaza.cancelarReconexion = null;
      this.#cuandoLibre(() => this.#vencerReconexion(player, plaza));
    });
  }

  /**
   * Venció el plazo de reconexión. En una partida el jugador pasa a `away` (conserva el asiento
   * y puede volver con su token). En el lobby se libera el asiento, como si hubiera salido a
   * propósito: un asiento fantasma bloquearía una plaza y, si era el anfitrión, el inicio.
   */
  #vencerReconexion(player: PlayerId, plaza: Plaza): void {
    if (this.#plazas.get(player) !== plaza || plaza.conn !== null) return;
    const s = this.#estado;
    if (s.status === "GAME_OVER") return;
    if (s.status === "LOBBY") {
      const r = leaveLobby(s, player);
      if (r.ok) {
        this.#olvidar(player);
        this.#publicar(r.state, [], [], sistema("SALIR"));
      }
      this.#vigilarLobbyVacio();
      return;
    }
    const estado = setConnection(s, player, "away");
    if (estado !== s) {
      const evento: GameEvent = { type: "PLAYER_CONNECTION", player, status: "away" };
      this.#publicar(estado, [evento], [], sistema("CONEXION"), undefined, true);
    }
  }

  /** Borra el asiento de `player` (token incluido). */
  #olvidar(player: PlayerId): void {
    const plaza = this.#plazas.get(player);
    if (plaza) {
      plaza.cancelarReconexion?.();
      plaza.cancelarReconexion = null;
      this.#porHash.delete(plaza.tokenHash);
    }
    this.#plazas.delete(player);
  }

  // --- Mensajes entrantes ---

  /** Procesa un mensaje crudo (texto JSON, bytes u objeto ya decodificado) de una conexión. */
  recibir(conn: ConexionId, crudo: unknown): void {
    const c = this.#conexiones.get(conn);
    if (!c) return;
    // 0. Límite de tasa (D13): al llegar el mensaje, antes de encolarlo. Así un cliente que
    // inunda no hace crecer la cola mientras hay un guardado lento en curso.
    if (!c.limite.intentar()) {
      this.#descartar(conn, c);
      return;
    }
    this.#cuandoLibre(() => this.#procesar(conn, crudo));
  }

  /** Chat: lo ven todos, también los espectadores y después de terminar la partida. */
  #recibirChat(conn: ConexionId, c: Conexion, texto: string): void {
    const nombre =
      (c.player !== null ? this.#estado.players[c.player]?.name : c.nombre) ?? "Espectador";
    const m = this.#chat.escribir(c.player ?? conn, { player: c.player, nombre, texto });
    if (m === null) this.#error(conn, "RATE_LIMITED");
    else this.#salida.difundir({ type: "chat", mensajes: [m] });
  }

  #procesar(conn: ConexionId, crudo: unknown): void {
    const c = this.#conexiones.get(conn);
    if (!c) return;

    // 1. Tamaño, antes de parsear o validar nada.
    const objeto = this.#leerCrudo(crudo);
    if (objeto.ok === false) {
      this.#error(conn, "INVALID_ACTION", leerRef(crudo));
      return;
    }
    const ref = leerRef(objeto.valor);

    // 2. Estructura.
    const v = validarMensaje(objeto.valor);
    if (!v.ok) {
      this.#error(conn, v.error, ref);
      return;
    }
    const m = v.mensaje;

    if (m.type === "resync") {
      this.#sincronizar(conn, { role: c.rol, player: c.player });
      return;
    }

    if (m.type === "chat") {
      this.#recibirChat(conn, c, m.text);
      return;
    }

    if (m.type === "seen" || m.type === "presence") {
      if (c.player === null) return;
      if (m.type === "seen") this.#yaLoVio(c.player, m.seq);
      else this.#cambiarPresencia(c.player, m.visible);
      return;
    }

    // 3. Autoridad: el jugador sale de la conexión, nunca del mensaje.
    if (c.rol !== "player" || c.player === null || this.#estado.status === "GAME_OVER") {
      this.#error(conn, "INVALID_ACTION", m.ref);
      return;
    }

    // El anfitrión termina por la fuerza el turno de quien esté bloqueando la partida.
    if (m.action.type === "SKIP_TURN") {
      if (!this.#estado.players[c.player]?.isHost) this.#error(conn, "NOT_HOST", m.ref);
      else if (this.#estado.status === "LOBBY") this.#error(conn, "WRONG_PHASE", m.ref);
      else this.#aplicarTimeout(null);
      return;
    }

    // Votación sobre un ausente (ADR-0031): vale en cualquier turno y no pasa por el motor.
    if (m.action.type === "VOTE_ABSENT") {
      const v = castAbsenceVote(this.#estado, c.player, m.action.player, m.action.choice);
      if (!v.ok) this.#error(conn, v.error, m.ref);
      else this.#publicar(v.state, [], [], sistema("VOTO_AUSENTE"), undefined, true);
      return;
    }

    // 4. Motor, siempre dentro de try/catch y sobre una copia: si lanza, nada cambia.
    let r;
    try {
      // Al empezar, los dados del defensor según cuántos humanos hay (ver defensa.ts).
      const antes = m.action.type === "START_GAME" ? ajustarDefensa(this.#estado) : this.#estado;
      r = this.#motor.applyAction(
        structuredClone(antes),
        c.player,
        m.action,
        restoreRng(this.#estado.rngState),
        this.#reloj.ahora(),
      );
    } catch (e) {
      this.#registro(`el motor lanzó con la acción ${m.action.type}`, e);
      this.#error(conn, "INVALID_ACTION", m.ref);
      return;
    }
    if (!r.ok) {
      this.#error(conn, r.error, m.ref);
      return;
    }
    this.#publicar(r.state, r.events, r.privateEvents, {
      jugador: c.player,
      accion: m.action,
      critico: true,
      conn,
      ref: m.ref,
    });
    this.#vigilarLobbyVacio();
  }

  /**
   * D14: si el lobby se queda sin jugadores conectados (todos salieron, solo quedan bots o
   * todos están reconectando), programa su eliminación a los 30 min; si alguien entra o la
   * partida empieza, la cancela. Una partida terminada sin ninguna conexión (ni espectadores)
   * se elimina igual, para no ocupar un cupo de `MAX_SALAS` para siempre. Al vencer se vuelve
   * a comprobar; eliminar borra también la fila de la base.
   */
  #vigilarLobbyVacio(): void {
    const debeEsperar = this.#sinNadie();
    if (!debeEsperar || this.#cerrada) {
      this.#cancelarEliminacion?.();
      this.#cancelarEliminacion = null;
      return;
    }
    if (this.#cancelarEliminacion) return;
    const espera = this.#enCurso() ? ESPERA_PARTIDA_SIN_HUMANOS_MS : ESPERA_LOBBY_VACIO_MS;
    this.#cancelarEliminacion = this.#reloj.programar(espera, () => {
      this.#cancelarEliminacion = null;
      this.#cuandoLibre(() => {
        if (!this.#sinNadie()) return;
        this.#eliminada = true;
        this.#cancelarPlan?.();
        this.#cancelarPlan = null;
        // Sala pausada: sin reconexiones, ausentes ni bots; no se vuelve a escribir en la base.
        for (const plaza of this.#plazas.values()) {
          plaza.cancelarReconexion?.();
          plaza.cancelarReconexion = null;
        }
        this.#borrarYEliminar();
      });
    });
  }

  /**
   * Lobby sin jugadores conectados, partida terminada sin ninguna conexión, o partida en curso
   * sin ningún humano conectado (pausa: la sala sale de memoria sin tocar su fila y el gestor la
   * recupera con `reanudar()` cuando alguien vuelve; su `actualizada` no se renueva, así que la
   * purga de 7 días la alcanza).
   */
  #sinNadie(): boolean {
    const s = this.#estado.status;
    if (s === "LOBBY") return !this.#hayJugadoresConectados();
    if (s === "GAME_OVER") return this.#conexiones.size === 0;
    // Partida en curso sin ningún humano conectado: se pausa (sale de memoria; la fila se queda).
    return !this.#hayJugadoresConectados();
  }

  /**
   * Avisa a quien eliminó la sala. Un lobby vacío borra además su fila; una partida terminada
   * solo sale de memoria: su fila y su registro de acciones (repeticiones, Fase 4) se conservan
   * hasta `purgar`. Síncrono sin base.
   */
  #borrarYEliminar(): void {
    const fin = (): void => this.#alEliminar?.();
    if (this.#enCurso()) {
      // Abandonada: se marca en la base para que no se recupere (si falla, se elimina igual).
      try {
        const r = this.#repo?.abandonar?.();
        if (r)
          r.then(fin, (e: unknown) => {
            this.#registro("no se pudo marcar la partida como abandonada", e);
            fin();
          });
        else fin();
      } catch (e) {
        this.#registro("no se pudo marcar la partida como abandonada", e);
        fin();
      }
      return;
    }
    if (this.#estado.status !== "LOBBY") {
      fin();
      return;
    }
    const falla = (e: unknown): void => {
      this.#registro("no se pudo borrar la partida de la base", e);
      fin();
    };
    try {
      const r = this.#repo?.borrar?.();
      if (r) r.then(fin, falla);
      else fin();
    } catch (e) {
      falla(e);
    }
  }

  #enCurso(): boolean {
    const s = this.#estado.status;
    return s !== "LOBBY" && s !== "GAME_OVER";
  }

  #hayJugadoresConectados(): boolean {
    for (const c of this.#conexiones.values()) if (c.rol === "player") return true;
    return false;
  }

  /** Aplica el límite de tamaño y devuelve el valor decodificado. No lanza. */
  #leerCrudo(crudo: unknown): { ok: true; valor: unknown } | { ok: false } {
    try {
      let texto: string;
      if (typeof crudo === "string") {
        if (Buffer.byteLength(crudo, "utf8") > MAX_PAYLOAD_BYTES) return { ok: false };
        texto = crudo;
      } else if (crudo instanceof Uint8Array) {
        if (crudo.byteLength > MAX_PAYLOAD_BYTES) return { ok: false };
        texto = Buffer.from(crudo.buffer, crudo.byteOffset, crudo.byteLength).toString("utf8");
      } else if (crudo instanceof ArrayBuffer) {
        if (crudo.byteLength > MAX_PAYLOAD_BYTES) return { ok: false };
        texto = Buffer.from(crudo).toString("utf8");
      } else {
        // Objeto ya decodificado por el transporte: se mide su tamaño serializado.
        const s: unknown = JSON.stringify(crudo);
        if (typeof s !== "string" || Buffer.byteLength(s, "utf8") > MAX_PAYLOAD_BYTES) {
          return { ok: false };
        }
        return { ok: true, valor: crudo };
      }
      return { ok: true, valor: JSON.parse(texto) as unknown };
    } catch {
      return { ok: false };
    }
  }

  /** Mensaje por encima del límite: un aviso por segundo y, si no cesa, expulsión (4008). */
  #descartar(conn: ConexionId, c: Conexion): void {
    if (c.descartes.registrar()) {
      // La expulsión toca el estado: va por la cola (una sola vez) y no mientras se guarda.
      if (c.expulsando) return;
      c.expulsando = true;
      this.#cuandoLibre(() => {
        if (this.#conexiones.get(conn) !== c) return;
        this.#salir(conn, false);
        this.#salida.expulsar(conn, CIERRE.DEMASIADO_RAPIDO, MENSAJES_ERROR.RATE_LIMITED);
        this.#vigilarLobbyVacio();
      });
      return;
    }
    const t = this.#reloj.ahora();
    if (c.ultimoAviso === null || t - c.ultimoAviso >= INTERVALO_AVISO_MS) {
      c.ultimoAviso = t;
      this.#error(conn, "RATE_LIMITED");
    }
  }

  #error(conn: ConexionId, code: ErrorCode, actionRef?: number, mensaje?: string): void {
    this.#salida.enviar(conn, {
      type: "error",
      code,
      message: mensaje ?? MENSAJES_ERROR[code],
      ...(actionRef !== undefined ? { actionRef } : {}),
    });
  }

  // --- Salida ---

  /** Envía `sync` (y `private` a un jugador) a una conexión. */
  #sincronizar(conn: ConexionId, you: Yo): void {
    const t = this.#reloj.ahora();
    this.#salida.enviar(conn, {
      type: "sync",
      seq: this.#seq,
      t,
      state: toPublicState(this.#estado),
      you,
    });
    if (you.role === "player" && you.player !== null) {
      const snapshot = snapshotPrivado(this.#estado, you.player);
      this.#salida.enviar(conn, { type: "private", seq: this.#seq, snapshot, events: [] });
    }
  }

  /**
   * Cambia el estado, sube `seq`, lo guarda y solo después lo transmite: primero `private` a
   * cada jugador conectado (su snapshot completo y sus eventos privados, cambie o no su mano) y
   * después `events` a todos (salvo `excepto`). Cada `private` lleva la `seq` del cambio: el
   * cliente NO debe exigir `private.seq === events.seq` (los cambios solo públicos no lo
   * reenvían) y conserva el último `private` que recibió. `excepto` (la conexión que acaba de
   * entrar) tampoco recibe `private`: ya lo recibe en su `sync`. Con `soloPublico` (cambios que
   * no tocan nada privado: nº de espectadores y conexión de un jugador) no se reenvía `private`
   * a nadie, así entrar y salir no amplifica el tráfico.
   *
   * Orden (SPEC-ARQ-001): guardar antes de transmitir. Con un repositorio asíncrono el núcleo
   * queda `ocupado` hasta que se cumple el guardado y encola todo lo que llegue (una sola cola
   * por sala). Si guardar falla y el cambio es una decisión del juego (`origen.critico`) se
   * revierte en memoria (estado, `seq`, plazo de preparación y RNG de los bots), el emisor
   * recibe un `error` genérico y se reprograman los plazos con retroceso exponencial; los demás
   * cambios (conexiones, espectadores, lobby) ya ocurrieron: se registra el fallo y se transmiten.
   * Al final se reprograman los plazos (un único temporizador, invalidado por la `seq`).
   */
  #publicar(
    estado: GameState,
    eventos: GameEvent[],
    privados: { player: PlayerId; event: PrivateEvent }[],
    origen: Origen,
    excepto?: ConexionId,
    soloPublico = false,
  ): void {
    const previo = {
      estado: this.#estado,
      seq: this.#seq,
      clavePrep: this.#clavePrep,
      plazoPrep: this.#plazoPrep,
      progresoPrep: this.#progresoPrep,
    };
    this.#estado = this.#conPlazoPreparacion(estado);
    this.#seq++;
    if (origen.critico) {
      this.#ultimos = eventos;
      this.#anotarBatalla(eventos);
    }
    const transmitir = (): void => {
      if (this.#cerrada) return;
      this.#reconciliarPlazas();
      for (const [player, plaza] of this.#plazas) {
        if (soloPublico || plaza.conn === null || plaza.conn === excepto) continue;
        const mios = privados.filter((p) => p.player === player).map((p) => p.event);
        this.#salida.enviar(plaza.conn, {
          type: "private",
          seq: this.#seq,
          snapshot: snapshotPrivado(this.#estado, player),
          events: structuredClone(mios),
          ...(plaza.conn === origen.conn && origen.ref !== undefined ? { ack: origen.ref } : {}),
        });
      }
      const msg: MensajeServidor = {
        type: "events",
        seq: this.#seq,
        t: this.#reloj.ahora(),
        events: eventos,
        state: toPublicState(this.#estado),
      };
      this.#salida.difundir(msg, excepto);
      if (origen.critico) {
        this.#fallos = 0;
        this.#noAntesDe = 0;
      }
      this.#planificar();
      this.#vigilarLobbyVacio();
      this.#cuandoLibre(() => this.#revisarAusencias());
    };
    const fallo = (e: unknown): void => {
      this.#registro("no se pudo guardar el estado de la sala", e);
      if (!origen.critico) {
        transmitir();
        return;
      }
      this.#estado = previo.estado;
      this.#seq = previo.seq;
      this.#clavePrep = previo.clavePrep;
      this.#plazoPrep = previo.plazoPrep;
      this.#progresoPrep = previo.progresoPrep;
      if (origen.botsAntes) this.#bots.restaurar(origen.botsAntes);
      origen.alRevertir?.();
      this.#falloConsecutivo();
      if (origen.conn !== undefined && this.#conexiones.has(origen.conn)) {
        this.#error(
          origen.conn,
          "INVALID_ACTION",
          origen.ref,
          "No se pudo guardar la partida. Inténtalo de nuevo.",
        );
      }
      this.#planificar();
    };

    // Nada de lo que falle al transmitir o revertir debe dejar la sala `ocupada` para siempre.
    const seguro = (f: () => void): void => {
      try {
        f();
      } catch (e) {
        this.#registro("fallo al transmitir un cambio de la sala", e);
      }
    };
    let espera: void | Promise<void>;
    try {
      espera = this.#guardar(eventos, origen, soloPublico);
    } catch (e) {
      seguro(() => fallo(e));
      return;
    }
    if (espera === undefined) {
      seguro(transmitir);
      return;
    }
    this.#ocupado = true;
    const fin = (): void => {
      this.#ocupado = false;
      this.#vaciarCola();
    };
    void espera.then(
      () => {
        seguro(transmitir);
        fin();
      },
      (e: unknown) => {
        seguro(() => fallo(e));
        fin();
      },
    );
  }

  /** Un fallo más al resolver por el servidor: el siguiente intento espera el doble (hasta 5 min). */
  #falloConsecutivo(): void {
    this.#fallos++;
    const espera = Math.min(PAUSA_BOT_MS * 2 ** this.#fallos, REINTENTO_MAX_MS);
    this.#noAntesDe = this.#reloj.ahora() + espera;
  }

  /** Registra un fallo repetido solo en el 1.º y cuando el contador llega a una potencia de 2. */
  #registrarLimitado(mensaje: string, error: unknown): void {
    const n = this.#fallos;
    if (n === 0 || (n & (n - 1)) === 0) {
      this.#registro(n === 0 ? mensaje : `${mensaje} (fallo consecutivo n.º ${n + 1})`, error);
    }
  }

  // --- Plazos, bots y ausentes ---

  /**
   * Una tirada de dados se ve en grande en las pantallas del atacante y del defensor, y tarda varios
   * segundos: apunta a quiénes hay que esperar antes de que siga un bot (ADR-0048).
   */
  #anotarBatalla(eventos: readonly GameEvent[]): void {
    const quienes = new Set<PlayerId>();
    for (const e of eventos) {
      if (e.type !== "BATTLE_RESOLVED") continue;
      for (const p of [e.attacker, e.defender])
        if (this.#plazas.get(p)?.conn && !this.#ocultos.has(p)) quienes.add(p);
    }
    if (quienes.size === 0) return;
    this.#viendo = { seq: this.#seq, quienes, hasta: this.#reloj.ahora() + ESPERA_DADOS_MS };
  }

  /** `player` ya vio todo hasta `seq`; si no falta nadie más, el bot sigue. */
  #yaLoVio(player: PlayerId, seq: number): void {
    const v = this.#viendo;
    if (v === null || seq < v.seq || !v.quienes.delete(player) || v.quienes.size > 0) return;
    this.#viendo = null;
    if (this.#botEn === null) return;
    this.#botEn = null;
    this.#planificar();
  }

  /** Alguien dejó de mirar la partida o volvió: al volver recupera su lugar, como si reconectara. */
  #cambiarPresencia(player: PlayerId, visible: boolean): void {
    if (visible) this.#ocultos.delete(player);
    else {
      this.#ocultos.add(player);
      this.#yaLoVio(player, Infinity);
    }
    const estado = visible ? clearAbsence(this.#estado, player) : this.#estado;
    if (estado === this.#estado) {
      this.#revisarAusencias();
      return;
    }
    this.#faltaDesde.delete(player);
    const evento: GameEvent = { type: "PLAYER_CONNECTION", player, status: "connected" };
    this.#publicar(estado, [evento], [], sistema("CONEXION"), undefined, true);
  }

  /**
   * D8: el motor no fija plazos en la preparación; el núcleo estampa en `turnDeadline` el
   * vencimiento de la decisión en curso (`plazoPreparacion`) y lo mantiene mientras sea la misma
   * decisión (mismo reclamo, misma ronda o misma fase). Fuera de la preparación no toca nada.
   */
  #conPlazoPreparacion(estado: GameState): GameState {
    const clave = clavePreparacion(estado);
    if (clave === null) {
      this.#clavePrep = null;
      this.#plazoPrep = null;
      this.#progresoPrep = 0;
      return estado;
    }
    const progreso = progresoRonda(estado);
    if (clave !== this.#clavePrep || progreso < this.#progresoPrep) {
      const duracion = plazoPreparacion(estado);
      this.#plazoPrep = duracion === null ? null : this.#reloj.ahora() + duracion;
      this.#clavePrep = clave;
    }
    this.#progresoPrep = progreso;
    return estado.turnDeadline === this.#plazoPrep
      ? estado
      : { ...estado, turnDeadline: this.#plazoPrep };
  }

  /**
   * ADR-0031: abre la votación sobre cada jugador que falta más de `#graciaMs` (o que tiene a los demás
   * esperando sin mirar la partida, ADR-0048), aplica los resultados y se programa para el siguiente
   * vencimiento. Sin nadie que pueda votar, espera.
   */
  #revisarAusencias(): void {
    this.#cancelarVotaciones?.();
    this.#cancelarVotaciones = null;
    if (this.#cerrada || this.#eliminada || !this.#enCurso()) return;
    const ahora = this.#reloj.ahora();
    let s = this.#estado;
    const eventos: GameEvent[] = [];
    let proximo = Infinity;
    for (const id of Object.keys(this.#estado.players)) {
      const p = s.players[id];
      if (!p || p.isBot) continue;
      const conectado = p.connection === "connected";
      if (conectado && !(this.#ocultos.has(id) && nextActors(s).includes(id))) {
        // Está mirando, o nadie lo espera: si se votaba porque no miraba, ya no hace falta.
        this.#faltaDesde.delete(id);
        if (s.absences?.[id]) s = clearAbsence(s, id);
        continue;
      }
      if (p.eliminated) {
        s = clearAbsence(s, id);
        continue;
      }
      if (p.substitute !== undefined || votersFor(s, id).length === 0) continue;
      const abierta = s.absences?.[id];
      if (!abierta) {
        const desde = this.#faltaDesde.get(id) ?? ahora;
        this.#faltaDesde.set(id, desde);
        const abre = desde + (conectado ? GRACIA_SIN_MIRAR_MS : this.#graciaMs);
        if (ahora >= abre) {
          s = openAbsenceVote(s, id, ahora + VOTACION_MS);
          proximo = Math.min(proximo, ahora + VOTACION_MS);
        } else proximo = Math.min(proximo, abre);
        continue;
      }
      const resultado = absenceVoteResult(s, id, ahora);
      if (resultado === null) {
        proximo = Math.min(proximo, abierta.deadline);
        continue;
      }
      s = substitutePlayer(s, id, resultado);
      eventos.push({ type: "PLAYER_SUBSTITUTED", player: id, by: resultado });
    }
    if (s !== this.#estado) {
      // Al publicar se vuelve a revisar, y entonces se programa lo siguiente.
      this.#publicar(s, eventos, [], sistema("AUSENCIAS"), undefined, true);
      return;
    }
    if (proximo === Infinity) return;
    this.#cancelarVotaciones = this.#reloj.programar(Math.max(1, proximo - ahora), () => {
      this.#cancelarVotaciones = null;
      this.#cuandoLibre(() => this.#revisarAusencias());
    });
  }

  /**
   * Programa el único temporizador de plazos: el más cercano entre el vencimiento del turno o de
   * la defensa (`turnDeadline`/`pendingDefense.deadline`), la jugada del bot (D7, 700 ms) y la
   * resolución de un ausente (D9, 5 s). Se llama tras cada cambio de estado. Tras fallos
   * consecutivos ningún candidato se dispara antes de `#noAntesDe` (retroceso exponencial).
   */
  #planificar(): void {
    this.#cancelarPlan?.();
    this.#cancelarPlan = null;
    if (this.#cerrada || this.#eliminada) return;
    const s = this.#estado;
    if (s.status === "GAME_OVER") {
      for (const plaza of this.#plazas.values()) {
        plaza.cancelarReconexion?.();
        plaza.cancelarReconexion = null;
      }
    }
    if (s.status === "LOBBY" || s.status === "GAME_OVER") {
      this.#botEn = this.#ausenteEn = this.#claveAusente = null;
      return;
    }
    const ahora = this.#reloj.ahora();
    const actores = nextActors(s);
    const hayBot = this.#bots.quienJuega(s) !== null;
    const candidatos: { en: number; tipo: "plazo" | "ausente" | "bot" }[] = [];

    const vence = vencimiento(s);
    if (vence !== null && vence !== this.#plazoFallido)
      candidatos.push({ en: vence, tipo: "plazo" });

    if (hayBot) {
      const espera = Math.round(esperaDeBot(s, this.#ultimos) * RITMO_NORMAL);
      this.#botEn ??=
        Math.max(ahora, this.#viendo?.hasta ?? 0) +
        PAUSA_BOT_MS +
        (s.reinos?.espera ?? 0) +
        espera;
      candidatos.push({ en: this.#botEn, tipo: "bot" });
    } else {
      this.#botEn = null;
    }

    // D9: decide un ausente (y ningún bot por delante): se resuelve a los 5 s de que le toque.
    // Si los demás votaron saltar sus turnos (ADR-0031) se espera menos.
    const humanos = actores.filter((p) => s.players[p]?.isBot !== true);
    const saltados = humanos.every((p) => s.players[p]?.substitute === "skip");
    if (
      !hayBot &&
      humanos.length > 0 &&
      humanos.every(
        (p) => s.players[p]?.connection === "away" || s.players[p]?.substitute === "skip",
      )
    ) {
      const clave = [
        s.status,
        s.turn,
        s.phase,
        s.currentPlayer,
        s.setup?.placeIndex,
        s.pendingDefense?.deadline,
        actores.join(","),
        saltados,
      ].join("|");
      if (clave !== this.#claveAusente || this.#ausenteEn === null) {
        this.#claveAusente = clave;
        this.#ausenteEn =
          ahora + (saltados ? ESPERA_SALTO_MS : ESPERA_AUSENTE_MS) + (s.reinos?.espera ?? 0);
      }
      candidatos.push({ en: this.#ausenteEn, tipo: "ausente" });
    } else {
      this.#claveAusente = this.#ausenteEn = null;
    }

    let primero = candidatos[0];
    for (const c of candidatos) if (primero && c.en < primero.en) primero = c;
    if (!primero) return;
    const { tipo } = primero;
    // Tras un fallo no se reintenta antes de `#noAntesDe`; el candidato conserva su identidad.
    const en = Math.max(primero.en, this.#noAntesDe);
    const seq = this.#seq;
    this.#cancelarPlan = this.#reloj.programar(Math.max(0, en - ahora), () => {
      this.#cancelarPlan = null;
      // Una acción llegó antes: este vencimiento es de una `seq` vieja y no hace nada.
      if (seq !== this.#seq || this.#eliminada || this.#cerrada) return;
      // Un reloj real puede disparar unos ms antes: se vuelve a programar.
      if (this.#reloj.ahora() < en) {
        this.#planificar();
        return;
      }
      this.#cuandoLibre(() => {
        if (seq !== this.#seq) return;
        this.#disparar(tipo, primero.en);
      });
    });
  }

  #disparar(tipo: "plazo" | "ausente" | "bot", en: number): void {
    if (tipo === "bot") {
      this.#botEn = null;
      this.#moverBot();
      return;
    }
    if (tipo === "ausente") {
      this.#ausenteEn = this.#claveAusente = null;
    }
    this.#aplicarTimeout(tipo === "plazo" ? en : null);
  }

  /**
   * Resuelve lo pendiente con `applyTimeout` y lo difunde (con `TURN_TIMED_OUT`). Si el motor
   * falla, lo registra y reintenta con retroceso exponencial; con `plazo` evita reprogramar el
   * mismo vencimiento en bucle.
   */
  #aplicarTimeout(plazo: number | null): void {
    let r;
    try {
      r = this.#motor.applyTimeout(
        structuredClone(this.#estado),
        restoreRng(this.#estado.rngState),
        this.#reloj.ahora(),
      );
    } catch (e) {
      this.#registrarLimitado("applyTimeout lanzó", e);
    }
    if (r?.ok !== true) {
      if (r) this.#registrarLimitado(`applyTimeout rechazó (${r.error})`, null);
      if (plazo !== null) this.#plazoFallido = plazo;
      this.#falloConsecutivo();
      this.#planificar();
      return;
    }
    this.#publicar(r.state, r.events, r.privateEvents, {
      jugador: "sistema",
      accion: { type: "TIMEOUT" },
      critico: true,
    });
  }

  /** D7: un bot juega con `botAction`; si su jugada falla (bug), `applyTimeout` evita el atasco. */
  #moverBot(): void {
    const s = this.#estado;
    const p = this.#bots.quienJuega(s);
    if (p === null) {
      this.#planificar();
      return;
    }
    const botsAntes = this.#bots.estado();
    try {
      const accion = this.#bots.elegir(s, p);
      const r = this.#motor.applyAction(
        structuredClone(s),
        p,
        accion,
        restoreRng(s.rngState),
        this.#reloj.ahora(),
      );
      if (r.ok) {
        this.#publicar(r.state, r.events, r.privateEvents, {
          jugador: p,
          accion,
          critico: true,
          botsAntes,
        });
        return;
      }
      this.#registrarLimitado(`la jugada del bot ${p} fue rechazada (${r.error})`, accion);
    } catch (e) {
      this.#registrarLimitado(`el bot ${p} falló al jugar`, e);
    }
    this.#aplicarTimeout(null);
  }

  /**
   * Guarda el cambio (antes de transmitirlo). Devuelve una promesa si el repositorio es
   * asíncrono; lanza (o rechaza) si no se pudo guardar. Tras eliminar la sala no guarda.
   */
  #guardar(eventos: GameEvent[], origen: Origen, soloPublico: boolean): void | Promise<void> {
    if (!this.#repo || this.#eliminada) return undefined;
    // Un jugador quitado (REMOVE_PLAYER) ya no está en el estado: su asiento no se guarda.
    const asientos: Asiento[] = [...this.#plazas]
      .filter(([player]) => Object.hasOwn(this.#estado.players, player))
      .map(([player, p]) => ({ player, tokenHash: p.tokenHash, bot: false }));
    // Los bots no tienen token: los controla el servidor; `Asiento.bot` se persiste con ellos.
    for (const [player, j] of Object.entries(this.#estado.players)) {
      if (j.isBot) asientos.push({ player, tokenHash: null, bot: true });
    }
    return this.#repo.guardar({
      codigo: this.codigo,
      seq: this.#seq,
      estado: this.#estado,
      asientos,
      rngBots: this.#bots.estado(),
      ts: this.#reloj.ahora(),
      // Entradas, salidas y conexiones (solo públicas) no van al registro de acciones.
      registro: soloPublico
        ? null
        : { jugador: origen.jugador, accion: origen.accion, eventos, ts: this.#reloj.ahora() },
    });
  }

  /** Expulsa y olvida los asientos cuyo jugador ya no está en la partida (p. ej. `REMOVE_PLAYER`). */
  #reconciliarPlazas(): void {
    for (const [player, plaza] of [...this.#plazas]) {
      if (Object.hasOwn(this.#estado.players, player)) continue;
      this.#olvidar(player);
      if (plaza.conn !== null) {
        this.#conexiones.delete(plaza.conn);
        this.#salida.expulsar(plaza.conn, CIERRE.QUITADO, "El anfitrión te quitó de la sala.");
      }
    }
  }
}
