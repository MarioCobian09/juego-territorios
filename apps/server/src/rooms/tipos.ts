// Tipos del núcleo de la sala (sin red ni Colyseus).
import type {
  Action,
  ApplyResult,
  ErrorCode,
  GameEvent,
  GameState,
  MensajeServidor,
  PlayerId,
  Rng,
  RngState,
  Rol,
} from "@territorios/shared";

/** Identificador opaco de una conexión (en Colyseus, el `sessionId`). */
export type ConexionId = string;

/** Lo que el núcleo necesita para hablar con las conexiones. */
export interface Salida {
  /** Envía un mensaje a una conexión. */
  enviar(conn: ConexionId, m: MensajeServidor): void;
  /** Envía un mensaje a todas las conexiones salvo, si se da, `excepto`. */
  difundir(m: MensajeServidor, excepto?: ConexionId): void;
  /** Cierra una conexión con un código y un motivo (texto para el usuario). */
  expulsar(conn: ConexionId, codigo: number, motivo: string): void;
}

/** El motor de reglas, inyectable para probar el comportamiento ante fallos. */
export interface Motor {
  applyAction(
    state: GameState,
    playerId: PlayerId,
    action: Action,
    rng: Rng,
    now: number,
  ): ApplyResult;
  /** Resuelve por plazo lo pendiente (`applyTimeout` del motor). */
  applyTimeout?(state: GameState, rng: Rng, now: number): ApplyResult;
}

/**
 * Asiento de la sala. Un humano solo tiene el hash de su token; un bot (`bot: true`) no tiene
 * token (`tokenHash: null`) y lo controla el servidor.
 */
export interface Asiento {
  player: PlayerId;
  tokenHash: string | null;
  bot: boolean;
}

/** Qué cambió en este guardado: una acción de un jugador o de un bot, o un cambio del servidor. */
export interface RegistroCambio {
  jugador: string;
  /** Una `Action` del motor o `{ type: "SISTEMA", motivo }`. */
  accion: unknown;
  eventos: GameEvent[];
  ts: number;
}

/** Lo que se guarda tras cada cambio (antes de transmitirlo). */
export interface Instantanea {
  codigo: string;
  seq: number;
  estado: GameState;
  asientos: Asiento[];
  /** Estado del RNG de los bots (para recuperar la partida con la misma secuencia). */
  rngBots: RngState;
  /** Hora (ms, reloj del servidor) del cambio. */
  ts: number;
  registro: RegistroCambio | null;
}

/**
 * Persistencia de la sala. Se llama antes de transmitir cada cambio. Si devuelve una promesa, el
 * núcleo espera a que se cumpla antes de transmitir y encola lo que llegue mientras tanto; si
 * lanza o la rechaza, los cambios que son decisiones del juego se revierten en memoria.
 */
export interface RepositorioSala {
  guardar(i: Instantanea): void | Promise<void>;
  /** Borra la partida de la base (sala eliminada: lobby vacío o partida terminada). */
  borrar?(): void | Promise<void>;
  /** Marca la partida como abandonada: sigue en la base unos días pero ya no se recupera (D14). */
  abandonar?(): void | Promise<void>;
}

export interface OpcionesUnirse {
  nombre: string;
  token?: string;
  rol?: Rol;
}

export type ResultadoUnirse =
  { ok: true; token: string; rol: Rol; player: PlayerId | null } | { ok: false; error: ErrorCode };

/** Resumen público de una sala para `GET /api/salas/:codigo`. */
export interface ResumenSala {
  fase: "lobby" | "en-curso" | "terminada";
  jugadores: number;
  maxPlayers: number;
  admiteEspectadores: boolean;
}

/** Códigos de cierre propios (rango 4000+ de WebSocket para aplicaciones). */
export const CIERRE = {
  REEMPLAZADA: 4009,
  QUITADO: 4002,
  RECHAZADA: 4003,
  /** Demasiados mensajes descartados por el límite de tasa (D13). */
  DEMASIADO_RAPIDO: 4008,
} as const;
