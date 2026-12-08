// Núcleo de la sala (ADR-0027, D4): toda la lógica de una sala sin red ni Colyseus. Recibe
// conexiones, valida los mensajes, invoca el motor y decide qué se envía a quién. La `GameRoom`
// solo traduce eventos de Colyseus a estas llamadas; las pruebas usan un `Reloj` falso y una
// `Salida` espía.
import { createHash, randomBytes } from "node:crypto";
import {
  MAX_NOMBRE,
  MAX_PAYLOAD_BYTES,
  applyAction,
  createGame,
  joinLobby,
  leaveLobby,
  normalizarNombre,
  restoreRng,
  setConnection,
  setSpectators,
  snapshotPrivado,
  toPublicState,
  validarMensaje,
  validateConfig,
  type ErrorCode,
  type GameConfig,
  type GameEvent,
  type GameState,
  type MensajeServidor,
  type PlayerId,
  type PrivateEvent,
  type PublicGameState,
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
 * Gancho del plazo de preparación (D8): ms (reloj del servidor) en que vence la preparación,
 * o `null` si no hay plazo. La Tarea 5 lo implementa; hasta entonces nunca hay plazo.
 */
export function plazoPreparacion(estado: Pick<GameState, "status">): number | null {
  void estado; // la Tarea 5 lo usa para calcular el plazo
  return null;
}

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
  /** Límite de mensajes por conexión (D13); por defecto 20 de ráfaga y 20 por segundo. */
  limite?: OpcionesLimite;
  /** Se llama cuando el lobby lleva `ESPERA_LOBBY_VACIO_MS` sin jugadores conectados (D14). */
  alEliminar?: () => void;
}

interface Conexion {
  rol: Rol;
  player: PlayerId | null;
  /** Fichas de mensajes de esta conexión (D13). */
  limite: LimiteTasa;
  /** Cuenta los mensajes descartados; al pasar el máximo en la ventana, se expulsa. */
  descartes: { registrar(): boolean };
  /** Ms (reloj del servidor) del último `RATE_LIMITED` enviado, para avisar una vez por segundo. */
  ultimoAviso: number | null;
}

/** D13: 201 mensajes descartados en 10 s expulsan la conexión. */
const MAX_DESCARTES = 201;
const VENTANA_DESCARTES_MS = 10_000;
/** Un solo aviso `RATE_LIMITED` por segundo. */
const INTERVALO_AVISO_MS = 1000;

interface Plaza {
  tokenHash: string;
  conn: ConexionId | null;
}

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
  readonly #motor: Motor;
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

  constructor(o: OpcionesNucleo) {
    const invalida = validateConfig(o.config);
    if (invalida) throw new RangeError(`NucleoSala: configuración inválida (${invalida})`);
    this.codigo = o.codigo;
    this.#reloj = o.reloj;
    this.#salida = o.salida;
    this.#repo = o.repo;
    this.#motor = o.motor ?? { applyAction };
    this.#registro = o.registro ?? ((m, e) => console.error(`[sala ${o.codigo}] ${m}`, e));
    this.#alEliminar = o.alEliminar;
    this.#opcionesLimite = o.limite ?? LIMITE_MENSAJES;
    this.#estado = createGame(o.config, [], o.semilla);
    // Una sala que nadie ocupa tampoco debe vivir para siempre (cuenta contra MAX_SALAS).
    this.#vigilarLobbyVacio();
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

  /** Plazo de preparación vigente (D8); `null` hasta que la Tarea 5 lo implemente. */
  get plazoPreparacion(): number | null {
    const s = this.#estado;
    return s.status === "SETUP_CLAIM" || s.status === "SETUP_PLACE" ? plazoPreparacion(s) : null;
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
    if (this.#eliminada) return "INVALID_ACTION";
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
    if (typeof conn !== "string" || this.#conexiones.has(conn)) {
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
    } else {
      r = this.#sentarNuevo(conn, o.nombre);
    }
    this.#vigilarLobbyVacio();
    return r;
  }

  #nuevaConexion(rol: Rol, player: PlayerId | null): Conexion {
    return {
      rol,
      player,
      limite: limiteTasa(this.#reloj, this.#opcionesLimite),
      descartes: contadorDescartes(this.#reloj, MAX_DESCARTES, VENTANA_DESCARTES_MS),
      ultimoAviso: null,
    };
  }

  #reconectar(conn: ConexionId, player: PlayerId, token: string): ResultadoUnirse {
    const plaza = this.#plazas.get(player) as Plaza;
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
    const estado = setConnection(this.#estado, player, "connected");
    if (estado !== this.#estado) {
      const eventos: GameEvent[] = [{ type: "PLAYER_CONNECTION", player, status: "connected" }];
      this.#publicar(estado, eventos, [], conn);
    }
    this.#sincronizar(conn, { role: "player", player });
    return { ok: true, token, rol: "player", player };
  }

  #entrarEspectador(conn: ConexionId): ResultadoUnirse {
    this.#conexiones.set(conn, this.#nuevaConexion("spectator", null));
    this.#publicar(setSpectators(this.#estado, this.#contarEspectadores()), [], [], conn);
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
    this.#plazas.set(id, { tokenHash, conn: null });
    this.#porHash.set(tokenHash, id);
    // La plaza aún no tiene conexión: `publicar` no le manda `private` (lo hace `sincronizar`).
    this.#publicar(r.state, [], [], conn);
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
    if (!this.#conexiones.has(conn)) return;
    this.#salir(conn, consentido);
    this.#vigilarLobbyVacio();
  }

  #salir(conn: ConexionId, consentido: boolean): void {
    const c = this.#conexiones.get(conn) as Conexion;
    this.#conexiones.delete(conn);

    if (c.rol === "spectator") {
      this.#publicar(setSpectators(this.#estado, this.#contarEspectadores()), [], []);
      return;
    }
    const player = c.player as PlayerId;
    const plaza = this.#plazas.get(player);
    if (plaza) plaza.conn = null;

    if (consentido && this.#estado.status === "LOBBY") {
      const r = leaveLobby(this.#estado, player);
      if (r.ok) {
        this.#olvidar(player);
        this.#publicar(r.state, [], []);
      }
      return;
    }
    const estado = setConnection(this.#estado, player, "reconnecting");
    if (estado !== this.#estado) {
      this.#publicar(estado, [{ type: "PLAYER_CONNECTION", player, status: "reconnecting" }], []);
    }
  }

  /** Borra el asiento de `player` (token incluido). */
  #olvidar(player: PlayerId): void {
    const plaza = this.#plazas.get(player);
    if (plaza) this.#porHash.delete(plaza.tokenHash);
    this.#plazas.delete(player);
  }

  // --- Mensajes entrantes ---

  /** Procesa un mensaje crudo (texto JSON, bytes u objeto ya decodificado) de una conexión. */
  recibir(conn: ConexionId, crudo: unknown): void {
    const c = this.#conexiones.get(conn);
    if (!c) return;

    // 0. Límite de tasa (D13): antes de parsear, validar o tocar nada.
    if (!c.limite.intentar()) {
      this.#descartar(conn, c);
      return;
    }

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

    // 3. Autoridad: el jugador sale de la conexión, nunca del mensaje.
    if (c.rol !== "player" || c.player === null || this.#estado.status === "GAME_OVER") {
      this.#error(conn, "INVALID_ACTION", m.ref);
      return;
    }

    // 4. Motor, siempre dentro de try/catch y sobre una copia: si lanza, nada cambia.
    let r;
    try {
      r = this.#motor.applyAction(
        structuredClone(this.#estado),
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
    this.#publicar(r.state, r.events, r.privateEvents);
    this.#vigilarLobbyVacio();
  }

  /**
   * D14: si el lobby se queda sin jugadores conectados (todos salieron, solo quedan bots o
   * todos están reconectando), programa su eliminación a los 30 min; si alguien entra o la
   * partida empieza, la cancela. Al vencer se vuelve a comprobar.
   */
  #vigilarLobbyVacio(): void {
    const debeEsperar = this.#estado.status === "LOBBY" && !this.#hayJugadoresConectados();
    if (!debeEsperar) {
      this.#cancelarEliminacion?.();
      this.#cancelarEliminacion = null;
      return;
    }
    if (this.#cancelarEliminacion) return;
    this.#cancelarEliminacion = this.#reloj.programar(ESPERA_LOBBY_VACIO_MS, () => {
      this.#cancelarEliminacion = null;
      if (this.#estado.status === "LOBBY" && !this.#hayJugadoresConectados()) {
        this.#eliminada = true;
        this.#alEliminar?.();
      }
    });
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
      this.#salir(conn, false);
      this.#salida.expulsar(conn, CIERRE.DEMASIADO_RAPIDO, MENSAJES_ERROR.RATE_LIMITED);
      this.#vigilarLobbyVacio();
      return;
    }
    const t = this.#reloj.ahora();
    if (c.ultimoAviso === null || t - c.ultimoAviso >= INTERVALO_AVISO_MS) {
      c.ultimoAviso = t;
      this.#error(conn, "RATE_LIMITED");
    }
  }

  #error(conn: ConexionId, code: ErrorCode, actionRef?: number): void {
    this.#salida.enviar(conn, {
      type: "error",
      code,
      message: MENSAJES_ERROR[code],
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
   * después `events` a todos (salvo `excepto`). Así, cuando llega el `events` de una `seq`, el
   * cliente ya tiene su `private` de esa misma `seq` y nunca arma su vista con datos de otra.
   * `excepto` (la conexión que acaba de entrar) tampoco recibe `private`: ya lo recibe en su `sync`.
   */
  #publicar(
    estado: GameState,
    eventos: GameEvent[],
    privados: { player: PlayerId; event: PrivateEvent }[],
    excepto?: ConexionId,
  ): void {
    this.#estado = estado;
    this.#seq++;
    this.#reconciliarPlazas();
    this.#guardar();
    for (const [player, plaza] of this.#plazas) {
      if (plaza.conn === null || plaza.conn === excepto) continue;
      const mios = privados.filter((p) => p.player === player).map((p) => p.event);
      this.#salida.enviar(plaza.conn, {
        type: "private",
        seq: this.#seq,
        snapshot: snapshotPrivado(estado, player),
        events: structuredClone(mios),
      });
    }
    const msg: MensajeServidor = {
      type: "events",
      seq: this.#seq,
      t: this.#reloj.ahora(),
      events: eventos,
      state: toPublicState(estado),
    };
    this.#salida.difundir(msg, excepto);
  }

  #guardar(): void {
    if (!this.#repo) return;
    const asientos: Asiento[] = [...this.#plazas].map(([player, p]) => ({
      player,
      tokenHash: p.tokenHash,
      bot: false,
    }));
    // Los bots no tienen token: los controla el servidor y viven en memoria (Tarea 6 los persiste).
    for (const [player, j] of Object.entries(this.#estado.players)) {
      if (j.isBot) asientos.push({ player, tokenHash: null, bot: true });
    }
    try {
      this.#repo.guardar({
        codigo: this.codigo,
        seq: this.#seq,
        estado: this.#estado,
        asientos,
      });
    } catch (e) {
      this.#registro("no se pudo guardar el estado de la sala", e);
    }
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
