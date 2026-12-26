// Fase de refuerzo (SPEC-REG-001 §4): inicio del turno, cálculo de refuerzos, canje de
// cartas (TRADE_CARDS), colocación (PLACE) y fin de las fases de refuerzo y ataque (END_PHASE).
import type {
  ApplyResult,
  Card,
  CardId,
  ErrorCode,
  GameEvent,
  GameState,
  Phase,
  PlayerId,
  TerritoryId,
} from "../protocol/tipos";
import type { Manejador } from "./aplicar";
import { controlsContinent, mapOf, ownedBy, threat } from "./consultas";
import { alEmpezarTurno } from "./dinamicas";
import { RITMO_NORMAL, duracionInicio } from "./presentacion";

/** Ejércitos que da el bono de territorio de un canje. */
const BONO_TERRITORIO = 2;

/** Valores escalonados de los primeros canjes; después, +5 cada uno. */
const VALORES_CANJE: readonly number[] = [4, 6, 8, 10, 12, 15];

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

function pendientes(state: GameState, p: PlayerId): number {
  return state.players[p]?.armiesToPlace ?? 0;
}

/** Copia de `players` con `armiesToPlace` de `p` cambiado. */
function conPendientes(state: GameState, p: PlayerId, n: number): GameState["players"] {
  const jugador = state.players[p];
  return jugador ? { ...state.players, [p]: { ...jugador, armiesToPlace: n } } : state.players;
}

// --- Cálculos ---

/** Ejércitos extra por cada capital que se controla, propia o ajena (modo Cuartel General). */
export const BONO_CAPITAL = 2;

/**
 * Refuerzos de `p`: max(3, ⌊territorios/3⌋) + bonos de los continentes completos (en el orden del mapa)
 * + `BONO_CAPITAL` por cada capital ya revelada que controle.
 */
export function reinforcementsFor(
  state: GameState,
  p: PlayerId,
): {
  base: number;
  continents: { id: string; bonus: number }[];
  capitals: number;
  total: number;
} {
  const base = Math.max(3, Math.floor(ownedBy(state, p).length / 3));
  const continents = mapOf(state)
    .continents.filter((c) => controlsContinent(state, p, c.id))
    .map((c) => ({ id: c.id, bonus: c.bonus }));
  const capitals =
    BONO_CAPITAL *
    Object.values(state.headquarters ?? {}).filter((t) => state.territories[t]?.owner === p).length;
  const total = continents.reduce((s, c) => s + c.bonus, base + capitals);
  return { base, continents, capitals, total };
}

/** Ejércitos del canje número `tradesCount` de la partida (0 = el primero): 4, 6, 8, 10, 12, 15, 20, 25… */
export function tradeValue(tradesCount: number): number {
  const fijo = VALORES_CANJE[tradesCount];
  if (fijo !== undefined) return fijo;
  return 15 + 5 * (tradesCount - (VALORES_CANJE.length - 1));
}

/** ¿Forman las cartas un grupo canjeable? 3 iguales, 3 distintos o 2 cualesquiera + comodín. */
export function isValidSet(cards: Card[]): boolean {
  if (cards.length !== 3) return false;
  if (cards.some((c) => c.symbol === "wild")) return true;
  const simbolos = new Set(cards.map((c) => c.symbol));
  return simbolos.size === 1 || simbolos.size === 3;
}

/**
 * ¿Debe `p` canjear antes de seguir? Solo en su turno: con 5 o más cartas en REINFORCE o tras
 * recibir cartas de un eliminado.
 */
export function mustTrade(state: GameState, p: PlayerId): boolean {
  if (state.currentPlayer !== p) return false;
  if ((state.hands[p]?.length ?? 0) < 5) return false;
  return state.phase === "REINFORCE" || state.tradeRequiredByElimination;
}

/**
 * Validaciones comunes de las acciones del jugador en turno, en este orden:
 * NOT_YOUR_TURN → fase (`faseValida`) → defensa pendiente (WRONG_PHASE) → movimiento de
 * conquista pendiente (PENDING_CONQUEST_MOVE) → canje obligatorio (MUST_TRADE_CARDS, si
 * `canje`) → ejércitos por colocar (INVALID_COUNT, si `porColocar`). Devuelve null si pasa.
 */
export function bloqueoDeTurno(
  state: GameState,
  p: PlayerId,
  faseValida: boolean,
  opciones: { canje: boolean; porColocar: boolean },
): ErrorCode | null {
  if (state.status !== "IN_TURN") return "WRONG_PHASE";
  if (state.currentPlayer !== p) return "NOT_YOUR_TURN";
  if (!faseValida) return "WRONG_PHASE";
  if (state.pendingDefense) return "WRONG_PHASE";
  if (state.pendingConquestMove) return "PENDING_CONQUEST_MOVE";
  if (opciones.canje && mustTrade(state, p)) return "MUST_TRADE_CARDS";
  if (opciones.porColocar && pendientes(state, p) > 0) return "INVALID_COUNT";
  return null;
}

// --- Inicio del turno ---

/**
 * Empieza el turno de `playerId`: fase REINFORCE, plazo según `config.turnTimerSeconds`,
 * refuerzos calculados en `armiesToPlace` y marcas del turno a cero.
 */
export function startTurn(
  state: GameState,
  playerId: PlayerId,
  now: number,
): { state: GameState; events: GameEvent[] } {
  const segundos = state.config.turnTimerSeconds;
  const turn = state.turn + 1;
  // En el primer turno, el tiempo de la presentación del mapa no cuenta (ADR-0050).
  const antes = turn === 1 && segundos ? Math.round(duracionInicio(state) * RITMO_NORMAL) : 0;
  const deadline = segundos ? now + segundos * 1000 + antes : null;
  const r = reinforcementsFor(state, playerId);
  const din = alEmpezarTurno(state, playerId);
  const s: GameState = {
    ...din.state,
    status: "IN_TURN",
    phase: "REINFORCE",
    currentPlayer: playerId,
    turn,
    turnDeadline: deadline,
    players: conPendientes(state, playerId, r.total),
    conqueredThisTurn: false,
    fortifiedThisTurn: false,
    tradeRequiredByElimination: false,
  };
  return {
    state: s,
    events: [
      { type: "TURN_STARTED", player: playerId, turn, deadline },
      { type: "PHASE_CHANGED", phase: "REINFORCE", player: playerId },
      {
        type: "REINFORCEMENTS_GRANTED",
        player: playerId,
        base: r.base,
        continents: r.continents,
        ...(r.capitals > 0 ? { capitals: r.capitals } : {}),
      },
      ...din.events,
    ],
  };
}

// --- Canje ---

/** Cartas de la mano de `p` para `cardIds`, o null si no son 3 ids distintos de su mano. */
function cartasDeLaMano(state: GameState, p: PlayerId, cardIds: unknown): Card[] | null {
  if (!Array.isArray(cardIds) || cardIds.length !== 3) return null;
  if (!cardIds.every((id) => typeof id === "string")) return null;
  const ids = cardIds as CardId[];
  if (new Set(ids).size !== 3) return null;
  const mano = state.hands[p] ?? [];
  const cartas: Card[] = [];
  for (const id of ids) {
    const c = mano.find((x) => x.id === id);
    if (!c) return null;
    cartas.push(c);
  }
  return cartas;
}

/** El candidato más amenazado; desempata por menos ejércitos y luego por id. */
export function masAmenazado(state: GameState, candidatos: TerritoryId[]): TerritoryId | undefined {
  return [...candidatos].sort((a, b) => {
    const amenaza = threat(state, b) - threat(state, a);
    if (amenaza !== 0) return amenaza;
    const ejercitos = (state.territories[a]?.armies ?? 0) - (state.territories[b]?.armies ?? 0);
    if (ejercitos !== 0) return ejercitos;
    return a < b ? -1 : a > b ? 1 : 0;
  })[0];
}

/**
 * TRADE_CARDS: en REINFORCE, o en ATTACK con canje obligatorio por eliminación. Valida todo
 * antes de barajar (Ruling D). Las cartas vuelven al mazo y se baraja el mazo entero.
 */
export const tradeCards: Manejador<"TRADE_CARDS"> = (state, playerId, action, rng) => {
  const fasePermitida =
    state.phase === "REINFORCE" || (state.phase === "ATTACK" && state.tradeRequiredByElimination);
  const bloqueo = bloqueoDeTurno(state, playerId, fasePermitida, {
    canje: false,
    porColocar: false,
  });
  if (bloqueo) return rechazo(bloqueo);

  const cartas = cartasDeLaMano(state, playerId, action.cardIds);
  if (!cartas || !isValidSet(cartas)) return rechazo("INVALID_CARD_SET");

  // Candidatos al bono: territorios propios que aparecen en las cartas canjeadas.
  const candidatos = cartas
    .map((c) => c.territory)
    .filter((t): t is TerritoryId => t !== null && state.territories[t]?.owner === playerId);
  let bono: TerritoryId | undefined;
  if (action.bonusTerritory !== undefined) {
    if (!candidatos.includes(action.bonusTerritory)) return rechazo("INVALID_TERRITORY");
    bono = action.bonusTerritory;
  } else {
    bono = masAmenazado(state, candidatos);
  }

  // Validado: se aplica.
  const armies = tradeValue(state.tradesCount);
  const canjeadas = new Set(cartas.map((c) => c.id));
  const mano = (state.hands[playerId] ?? []).filter((c) => !canjeadas.has(c.id));
  const deck = rng.shuffle([...state.deck, ...cartas]);
  let territories = state.territories;
  const events: GameEvent[] = [
    {
      type: "CARDS_TRADED",
      player: playerId,
      symbols: cartas.map((c) => c.symbol),
      armies,
      ...(bono !== undefined ? { bonusTerritory: bono } : {}),
    },
  ];
  if (bono !== undefined) {
    const actual = state.territories[bono] as GameState["territories"][TerritoryId];
    territories = {
      ...territories,
      [bono]: { ...actual, armies: actual.armies + BONO_TERRITORIO },
    };
    events.push({
      type: "ARMIES_PLACED",
      player: playerId,
      territory: bono,
      count: BONO_TERRITORIO,
    });
  }

  return {
    ok: true,
    state: {
      ...state,
      territories,
      players: conPendientes(state, playerId, pendientes(state, playerId) + armies),
      hands: { ...state.hands, [playerId]: mano },
      deck,
      tradesCount: state.tradesCount + 1,
      tradeRequiredByElimination: state.tradeRequiredByElimination && mano.length >= 5,
    },
    events,
    privateEvents: [
      { player: playerId, event: { type: "HAND_UPDATED", hand: structuredClone(mano) } },
    ],
  };
};

// --- Colocación y fin de fase ---

/**
 * PLACE en IN_TURN: en REINFORCE, o en ATTACK mientras queden ejércitos por colocar (los del
 * canje obligatorio tras una eliminación, SPEC-REG-001 §5.6).
 */
export const placeReinforcement: Manejador<"PLACE"> = (state, playerId, action) => {
  const fasePermitida =
    state.phase === "REINFORCE" || (state.phase === "ATTACK" && pendientes(state, playerId) > 0);
  const bloqueo = bloqueoDeTurno(state, playerId, fasePermitida, {
    canje: true,
    porColocar: false,
  });
  if (bloqueo) return rechazo(bloqueo);
  const t: unknown = action.territory;
  if (typeof t !== "string" || !Object.hasOwn(state.territories, t)) {
    return rechazo("INVALID_TERRITORY");
  }
  const actual = state.territories[t] as GameState["territories"][TerritoryId];
  if (actual.owner !== playerId) return rechazo("NOT_OWNER");
  const count: unknown = action.count;
  if (
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > pendientes(state, playerId)
  ) {
    return rechazo("INVALID_COUNT");
  }

  return {
    ok: true,
    state: {
      ...state,
      territories: { ...state.territories, [t]: { ...actual, armies: actual.armies + count } },
      players: conPendientes(state, playerId, pendientes(state, playerId) - count),
    },
    events: [{ type: "ARMIES_PLACED", player: playerId, territory: t, count }],
    privateEvents: [],
  };
};

/**
 * END_PHASE: de REINFORCE a ATTACK y de ATTACK a FORTIFY, con todo colocado, sin canje
 * obligatorio ni nada pendiente. Desde FORTIFY lo maneja endFortify (fortificacion.ts).
 */
export const endPhase: Manejador<"END_PHASE"> = (state, playerId) => {
  const siguiente: Phase | null =
    state.phase === "REINFORCE" ? "ATTACK" : state.phase === "ATTACK" ? "FORTIFY" : null;
  const bloqueo = bloqueoDeTurno(state, playerId, siguiente !== null, {
    canje: true,
    porColocar: true,
  });
  if (bloqueo || siguiente === null) return rechazo(bloqueo ?? "WRONG_PHASE");
  return {
    ok: true,
    state: { ...state, phase: siguiente },
    events: [{ type: "PHASE_CHANGED", phase: siguiente, player: playerId }],
    privateEvents: [],
  };
};
