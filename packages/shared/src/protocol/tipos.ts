// Tipos del protocolo (SPEC-ARQ-002 §2–§5), de la configuración (SPEC-REG-002 §2)
// y del estado completo del motor. Los identificadores siguen la spec, en inglés.

// --- Identificadores y valores básicos ---

import type { EstadoReinos, JugadaReinos, SucesoReinos } from "../reinos/tipos";

export type PlayerId = string;
export type TerritoryId = string;
export type CardId = string;

export type PlayerColor =
  "red" | "blue" | "green" | "yellow" | "purple" | "orange" | "gold" | "violet" | "brown" | "lime";

/** Tope de jugadores de una partida (ADR-0034); cada mapa pone además el suyo. */
export const MAX_JUGADORES = 10;

export type CardSymbol = "infantry" | "cavalry" | "artillery" | "wild";

/** Carta del mazo. Ids: "c-<territorio>", "comodin-1", "comodin-2". */
export interface Card {
  id: CardId;
  territory: TerritoryId | null;
  symbol: CardSymbol;
}

export type Phase = "REINFORCE" | "ATTACK" | "FORTIFY";

// --- Misiones (SPEC-MAP-001 §3, SPEC-REG-003) ---

export type MissionDefinition =
  | { id: string; type: "conquer-continents"; continents: string[]; plusAny?: number }
  | { id: string; type: "occupy-territories"; count: number }
  | { id: string; type: "occupy-fortified"; count: number; minArmies: number };
// Las misiones "eliminate-player" no van en el mapa: el servidor las genera según los jugadores de la partida.

export type Mission =
  MissionDefinition | { id: string; type: "eliminate-player"; target: PlayerId };

export interface MissionProgress {
  missionId: string;
  complete: boolean;
  parts: { label: string; current: number; target: number }[];
}

// --- Configuración de la partida (SPEC-REG-002 §2) ---

export interface GameConfig {
  preset: "recommended" | "official-2016" | "custom";
  mapId: string;
  maxPlayers: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
  mode: GameMode; // SPEC-REG-003
  // Comodidades en línea (no cambian las reglas)
  territoryDistribution: "random" | "draft"; // SPEC-REG-001 §3.2
  initialPlacement: "simultaneous" | "one-by-one" | "automatic"; // §3.4 (automatic: el motor reparte)
  defenderDice: "auto-max" | "defender-chooses"; // §5.2
  turnTimerSeconds: number | null; // §7 (null = sin límite)
  /** Capital en Cuartel General: la elige cada quien (por defecto) o el juego (ADR-0039). */
  hqChoice?: "secret" | "automatic";
  allowAutoAttack: boolean; // §5.4
  showOdds: boolean; // SPEC-UX-003 §4
  // Sala
  allowSpectators: boolean;
  fogOfWar: boolean; // variante futura
  /** Lugares especiales sorteados por el mapa (ADR-0043, ADR-0049). Apagados por defecto. */
  dynamics?: boolean;
}

/**
 * Lo que puede haber en un lugar especial: misiles, ataques por mar, blindaje, ejércitos gratis, tropas por
 * el aire o protección contra misiles.
 */
export type PlaceType = "arsenal" | "port" | "fortress" | "factory" | "airport" | "radar";

export interface Dinamicas {
  /** Dónde está cada lugar especial (sorteados al empezar). */
  places: Record<TerritoryId, PlaceType>;
  /** Arsenales y fortalezas listos para usarse. */
  loaded: TerritoryId[];
  /** Los que ya se usaron: en el próximo turno de su dueño descansan. */
  resting: TerritoryId[];
  /** Territorios a los que ya les cayó un misil en este turno. */
  struck: TerritoryId[];
  /** Qué protege cada fortaleza (no se puede atacar), hasta que empieza el turno de su dueño. */
  shields: Record<TerritoryId, TerritoryId>;
  /** Costa lejana atacada desde cada puerto en este turno. */
  portTargets: Record<TerritoryId, TerritoryId>;
}

/** Qué se hace con un jugador ausente: juega un bot por él o se saltan sus turnos (ADR-0031). */
export type Substitute = "bot" | "skip";

export type GameMode =
  | { type: "world-conquest" }
  | { type: "secret-missions" }
  | { type: "headquarters"; short: boolean } // Cuartel General; short = objetivo reducido
  | { type: "turn-limit"; rounds: number }
  | { type: "reinos" }; // reglas propias sobre el mapa de Europa (SPEC-REG-004)

// --- Acciones (SPEC-ARQ-002 §2) ---

export type Action =
  // Lobby
  | { type: "SET_READY"; ready: boolean }
  | { type: "PICK_COLOR"; color: PlayerColor }
  | { type: "UPDATE_CONFIG"; config: Partial<GameConfig> } // solo el anfitrión
  | { type: "START_GAME" } // solo el anfitrión
  | { type: "ADD_BOT" } // solo el anfitrión, solo en LOBBY (Fase 2)
  | { type: "REMOVE_PLAYER"; player: PlayerId } // solo el anfitrión, solo en LOBBY; no puede quitarse a sí mismo
  // Anfitrión, en partida
  | { type: "SET_DEFENDER_DICE"; mode: GameConfig["defenderDice"] } // solo el anfitrión, en vivo (no con una defensa pendiente)
  | { type: "SET_TURN_TIMER"; seconds: number | null } // solo el anfitrión, en vivo
  | { type: "SKIP_TURN" } // solo el anfitrión: el servidor resuelve lo pendiente como si venciera el plazo
  // Cualquier jugador, en partida (lo atiende el servidor, no el motor)
  | { type: "VOTE_ABSENT"; player: PlayerId; choice: Substitute }
  // Preparación
  | { type: "CLAIM"; territory: TerritoryId } // modo draft
  | { type: "PLACE"; territory: TerritoryId; count: number }
  | { type: "PLACE_NEUTRAL"; territory: TerritoryId } // 2 jugadores (SPEC-REG-001 §9)
  | { type: "UNPLACE"; territory: TerritoryId; count: number } // retira lo que él mismo colocó, antes de terminar
  | { type: "CONFIRM_PLACEMENT" } // colocación simultánea
  | { type: "CHOOSE_HQ"; territory: TerritoryId } // modo Cuartel General
  // Defensa (solo con defenderDice = "defender-chooses")
  | { type: "DEFEND"; dice: 1 | 2 }
  // Turno
  | { type: "TRADE_CARDS"; cardIds: [CardId, CardId, CardId]; bonusTerritory?: TerritoryId }
  | { type: "ATTACK"; from: TerritoryId; to: TerritoryId; dice: 1 | 2 | 3 }
  | { type: "AUTO_ATTACK"; from: TerritoryId; to: TerritoryId; stopAt: number }
  | { type: "MOVE_AFTER_CONQUEST"; count: number }
  | { type: "FORTIFY"; from: TerritoryId; to: TerritoryId; count: number }
  | { type: "REINOS"; jugada: JugadaReinos } // modo Reinos (SPEC-REG-004)
  // Lugares especiales
  | { type: "BOMB"; territory: TerritoryId; from?: TerritoryId } // sin `from`, el primer arsenal listo
  | { type: "SHIELD"; territory: TerritoryId }
  | { type: "END_PHASE" }; // refuerzo→ataque (si ya colocó todo), ataque→fortificar, fortificar→fin del turno

// --- Eventos (SPEC-ARQ-002 §3) ---

export type RazonVictoria = "world-conquest" | "mission" | "headquarters" | "turn-limit" | "reinos";

export type GameEvent =
  | { type: "GAME_STARTED"; turnOrder: PlayerId[] }
  | { type: "TERRITORIES_ASSIGNED"; assignments: Record<TerritoryId, PlayerId | "neutral"> }
  | { type: "PHASE_CHANGED"; phase: Phase; player: PlayerId }
  | { type: "TURN_STARTED"; player: PlayerId; turn: number; deadline: number | null }
  | {
      type: "REINFORCEMENTS_GRANTED";
      player: PlayerId;
      base: number;
      continents: { id: string; bonus: number }[];
      /** Extra por las capitales que controla (solo en Cuartel General). */
      capitals?: number;
    }
  | {
      type: "CARDS_TRADED";
      player: PlayerId;
      symbols: CardSymbol[];
      armies: number;
      bonusTerritory?: TerritoryId;
    }
  | { type: "ARMIES_PLACED"; player: PlayerId | "neutral"; territory: TerritoryId; count: number }
  | { type: "ARMIES_REMOVED"; player: PlayerId | "neutral"; territory: TerritoryId; count: number }
  | {
      type: "BATTLE_RESOLVED";
      attacker: PlayerId;
      defender: PlayerId | "neutral";
      from: TerritoryId;
      to: TerritoryId;
      attackerDice: number[];
      defenderDice: number[];
      attackerLosses: number;
      defenderLosses: number;
    }
  | { type: "BOMB_GRANTED"; player: PlayerId; territories: TerritoryId[] } // arsenales que se cargan
  | {
      type: "BOMB_DROPPED";
      player: PlayerId;
      territory: TerritoryId;
      removed: number;
      from: TerritoryId;
    }
  /** Cada una de esas fábricas da `count` ejércitos, que se quedan en ella. */
  | { type: "TROOPS_PRODUCED"; player: PlayerId; territories: TerritoryId[]; count: number }
  | { type: "SHIELD_RAISED"; player: PlayerId; territory: TerritoryId; from: TerritoryId }
  | {
      type: "TERRITORY_CONQUERED";
      territory: TerritoryId;
      by: PlayerId;
      from: PlayerId | "neutral";
    }
  | {
      type: "ARMIES_MOVED";
      from: TerritoryId;
      to: TerritoryId;
      count: number;
      reason: "conquest" | "fortify";
      /** Por el aeropuerto: los dos territorios no están unidos. */
      air?: true;
    }
  | { type: "CARD_AWARDED"; player: PlayerId } // público: solo indica que recibió una carta
  | { type: "PLAYER_ELIMINATED"; player: PlayerId; by: PlayerId; cardsTransferred: number }
  | { type: "TURN_TIMED_OUT"; player: PlayerId; phase: Phase | null } // null en la preparación
  | {
      type: "PLAYER_CONNECTION";
      player: PlayerId;
      status: "connected" | "reconnecting" | "away";
    }
  | { type: "PLAYER_SUBSTITUTED"; player: PlayerId; by: Substitute } // resultado de la votación
  | { type: "ATTACK_DECLARED"; from: TerritoryId; to: TerritoryId; dice: number } // dispara la cámara de batalla
  | { type: "DEFENSE_REQUESTED"; territory: TerritoryId; deadline: number } // defensor elige dados
  | { type: "REINOS"; suceso: SucesoReinos }
  | { type: "HQ_REVEALED"; headquarters: Record<PlayerId, TerritoryId> }
  | { type: "CONFIG_CHANGED"; turnTimerSeconds: number | null } // ajuste del anfitrión en partida
  | {
      type: "GAME_OVER";
      winner: PlayerId;
      reason: RazonVictoria;
      missions?: Record<PlayerId, Mission>; // se revelan al final
    };

/** Eventos que solo viajan por el canal "private". */
export type PrivateEvent =
  | { type: "CARD_DRAWN"; card: Card }
  | { type: "HAND_UPDATED"; hand: Card[] }
  | { type: "MISSION_ASSIGNED"; mission: Mission }
  | { type: "MISSION_CHANGED"; mission: Mission; reason: "target-left" }
  | { type: "MISSION_PROGRESS"; progress: MissionProgress };

// --- Estado público sincronizado (SPEC-ARQ-002 §4) ---

export interface PublicGameState {
  status: "LOBBY" | "SETUP_CLAIM" | "SETUP_PLACE" | "SETUP_HQ" | "IN_TURN" | "GAME_OVER";
  config: GameConfig;
  players: Record<
    PlayerId,
    {
      name: string;
      color: PlayerColor;
      isHost: boolean;
      isBot: boolean;
      ready: boolean;
      connection: "connected" | "reconnecting" | "away";
      eliminated: boolean;
      cardCount: number;
      armiesToPlace: number;
      /** Está ausente y los demás ya decidieron (ADR-0031); desaparece al volver. */
      substitute?: Substitute;
    }
  >;
  /** Votaciones abiertas por cada ausente (ADR-0031). */
  absences?: Record<PlayerId, { deadline: number; votes: Record<PlayerId, Substitute> }>;
  /** En la preparación: quién ya terminó de colocar o de elegir capital (nunca qué ni dónde). */
  setupDone?: PlayerId[];
  turnOrder: PlayerId[];
  currentPlayer: PlayerId | null;
  phase: "REINFORCE" | "ATTACK" | "FORTIFY" | null;
  turn: number;
  /** Rondas completas jugadas (opcional: un servidor anterior no la manda). */
  round?: number;
  turnDeadline: number | null; // epoch en ms
  territories: Record<TerritoryId, { owner: PlayerId | "neutral" | null; armies: number }>;
  pendingConquestMove: { from: TerritoryId; to: TerritoryId; min: number; max: number } | null;
  pendingDefense: { territory: TerritoryId; deadline: number } | null;
  headquarters: Record<PlayerId, TerritoryId> | null; // visible tras HQ_REVEALED
  /** Solo con los lugares especiales activados. */
  dynamics?: Dinamicas;
  tradesCount: number;
  conqueredThisTurn: boolean;
  spectators: number;
  /** Solo en el modo Reinos; sin los secretos de nadie. */
  reinos?: EstadoReinos;
}

// --- Códigos de error (SPEC-ARQ-002 §5) ---

export type ErrorCode =
  | "NOT_YOUR_TURN"
  | "WRONG_PHASE"
  | "INVALID_TERRITORY"
  | "NOT_OWNER"
  | "NOT_ADJACENT"
  | "NOT_CONNECTED"
  | "INSUFFICIENT_ARMIES"
  | "INVALID_COUNT"
  | "INVALID_CARD_SET"
  | "MUST_TRADE_CARDS"
  | "PENDING_CONQUEST_MOVE"
  | "NOT_HOST"
  | "GAME_FULL"
  | "RATE_LIMITED"
  | "INVALID_CONFIG"
  | "COLOR_TAKEN"
  | "PLAYERS_NOT_READY"
  | "INVALID_ACTION"; // acción no permitida en esta configuración o tras GAME_OVER

// --- Azar (ADR-0007) ---

/** Estado interno de sfc32: cuatro palabras de 32 bits sin signo. */
export type RngState = [number, number, number, number];

export interface Rng {
  /** Entero uniforme en [0, maxExclusive). */
  int(maxExclusive: number): number;
  /** Dado de 6 caras: 1..6. */
  die(): number;
  /** Mezcla Fisher–Yates; devuelve una copia y no muta la entrada. */
  shuffle<T>(xs: readonly T[]): T[];
  getState(): RngState;
}

// --- Estado completo del servidor (nunca se sincroniza entero) ---

/** Datos públicos de un jugador que guarda el motor: `cardCount` se calcula desde `hands`. */
export type PlayerState = Omit<PublicGameState["players"][PlayerId], "cardCount">;

export interface GameState extends Omit<PublicGameState, "players"> {
  players: Record<PlayerId, PlayerState>;
  hands: Record<PlayerId, Card[]>;
  deck: Card[];
  missions: Record<PlayerId, Mission> | null;
  pendingHqChoices: Record<PlayerId, TerritoryId>;
  seed: number;
  rngState: RngState;
  round: number; // rondas completas
  fortifiedThisTurn: boolean;
  /** Canje obligatorio tras recibir cartas de un eliminado (lo activa la Tarea 7; vuelve a false con 4 cartas o menos). */
  tradeRequiredByElimination: boolean;
  pendingAttack: { from: TerritoryId; to: TerritoryId; dice: number } | null; // espera DEFEND
  lastWinner: {
    winner: PlayerId;
    reason: RazonVictoria;
  } | null;
  setup: {
    placeIndex: number; // a quién le toca (uno por uno), índice en turnOrder
    roundOwnPlaced: number; // 2 jugadores
    roundNeutralPlaced: number; // 2 jugadores
    neutralToPlace: number;
    hidden: Record<PlayerId, Record<TerritoryId, number>>; // lo que colocó cada uno en la preparación (propios y neutrales); en la simultánea, aún sin revelar
    confirmed: PlayerId[];
    neutralShare: Record<PlayerId, number>; // simultánea con 2 jugadores: neutrales que coloca cada uno
  } | null;
}

export type ApplyResult =
  | {
      ok: true;
      state: GameState;
      events: GameEvent[];
      privateEvents: { player: PlayerId; event: PrivateEvent }[];
    }
  | { ok: false; error: ErrorCode };
