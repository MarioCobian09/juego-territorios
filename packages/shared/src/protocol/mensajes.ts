// Mensajes de red entre cliente y servidor (SPEC-ARQ-002 §1, ADR-0027). Todos viajan como
// objetos JSON con un campo `type`; los de servidor llevan `seq`, el contador creciente de
// la partida.
import type {
  Action,
  Card,
  ErrorCode,
  GameEvent,
  Mission,
  PlayerId,
  PrivateEvent,
  PublicGameState,
  TerritoryId,
} from "./tipos";
import type { PrivadoReinos } from "../reinos/tipos";

/** Longitud máxima del nombre de un jugador (en caracteres Unicode). */
export const MAX_NOMBRE = 20;
/** Tamaño máximo de un mensaje entrante (`maxPayload` de Colyseus). */
export const MAX_PAYLOAD_BYTES = 8192;

/** Longitud máxima de un mensaje del chat (en caracteres Unicode). */
export const MAX_CHAT = 300;

/** Un mensaje del chat de la sala, ya validado por el servidor. */
export interface MensajeChat {
  /** Creciente en la sala: sirve para saber cuáles no se han leído. */
  id: number;
  /** Quién lo escribió (`null`: un espectador). */
  player: PlayerId | null;
  nombre: string;
  texto: string;
  /** Reloj del servidor, en ms. */
  t: number;
}

/** Papel de una conexión en la sala. */
export type Rol = "player" | "spectator";

/** Quién es el receptor: su rol y, si juega, su asiento (`null` para un espectador). */
export interface Yo {
  role: Rol;
  player: PlayerId | null;
}

/**
 * Todo lo que el motor necesita de un jugador y no está en el estado público. Solo se envía
 * a su dueño (canal `private`); un espectador jamás lo recibe. Con el estado público,
 * `estadoDeMirada` reconstruye un `GameState` con el que funcionan `validActions` y las
 * sugerencias.
 */
export interface PrivateSnapshot {
  hand: Card[];
  mission: Mission | null;
  /** Cuartel que eligió en `SETUP_HQ` (oculto hasta `HQ_REVEALED`). */
  hqChoice: TerritoryId | null;
  /** Sus colocaciones ocultas de la colocación simultánea, por territorio. */
  setupHidden: Record<TerritoryId, number>;
  round: number;
  fortifiedThisTurn: boolean;
  tradeRequiredByElimination: boolean;
  pendingAttack: { from: TerritoryId; to: TerritoryId; dice: number } | null;
  /** Lo que el motor lleva de la preparación y le afecta a este jugador (`null` fuera de ella). */
  setup: {
    placeIndex: number;
    roundOwnPlaced: number;
    roundNeutralPlaced: number;
    neutralToPlace: number;
    /** ¿Ya confirmó su colocación simultánea? */
    confirmed: boolean;
    /** Neutrales que le toca colocar en la simultánea con 2 jugadores. */
    neutralShare: number;
  } | null;
  /** Modo Reinos: su mano, sus cartas elegidas y su puja. */
  reinos?: PrivadoReinos | null;
}

// --- Cliente → servidor ---

export type MensajeCliente =
  | { type: "action"; ref: number; action: Action }
  | { type: "resync" }
  /** Ya vio en pantalla todo hasta `seq` (acabó la animación): los bots pueden seguir (ADR-0048). */
  | { type: "seen"; seq: number }
  /** Dejó de mirar la partida (otra app, pantalla apagada) o volvió (ADR-0048). */
  | { type: "presence"; visible: boolean }
  | { type: "chat"; text: string };

// --- Servidor → cliente ---

export type MensajeServidor =
  | { type: "sync"; seq: number; t: number; state: PublicGameState; you: Yo }
  | { type: "events"; seq: number; t: number; events: GameEvent[]; state: PublicGameState }
  /** `ack`: la `ref` de la jugada propia que este cambio atendió (suelta el cerrojo del cliente). */
  | { type: "private"; seq: number; snapshot: PrivateSnapshot; events: PrivateEvent[]; ack?: number }
  | { type: "error"; code: ErrorCode; message: string; actionRef?: number }
  /** Mensajes nuevos del chat; con `historial`, los últimos de la sala (al entrar o volver). */
  | { type: "chat"; mensajes: MensajeChat[]; historial?: true }
  /** Solo al cliente que acaba de crear un asiento; el token no se vuelve a enviar. */
  | { type: "token"; token: string; role: Rol; player: PlayerId | null };
