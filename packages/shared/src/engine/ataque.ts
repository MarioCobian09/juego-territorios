// Fase de ataque (SPEC-REG-001 §5): ATTACK, DEFEND (defensor elige dados), AUTO_ATTACK,
// conquista con MOVE_AFTER_CONQUEST, eliminación de jugadores y carta del turno.
// Ruling D: ningún manejador consume el RNG antes de dar la acción por válida.
import type {
  ApplyResult,
  ErrorCode,
  GameEvent,
  GameState,
  PlayerId,
  PrivateEvent,
  Rng,
  TerritoryId,
} from "../protocol/tipos";
import type { Manejador } from "./aplicar";
import { isAdjacent, ownedBy } from "./consultas";
import { bloqueoDeTurno } from "./refuerzo";
import { BONO_BLINDAJE, porPuerto } from "./dinamicas";

/** Ventana del defensor para elegir dados con `defender-chooses` (SPEC-REG-001 §5.2). */
const VENTANA_DEFENSA_MS = 5000;

/** Cartas a partir de las cuales recibir las de un eliminado obliga a canjear (§5.6). */
const CARTAS_CANJE_POR_ELIMINACION = 6;

type Territorio = GameState["territories"][TerritoryId];

type Resultado = {
  state: GameState;
  events: GameEvent[];
  privateEvents: { player: PlayerId; event: PrivateEvent }[];
};

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

function esEnteroEntre(x: unknown, min: number, max: number): x is number {
  return typeof x === "number" && Number.isInteger(x) && x >= min && x <= max;
}

function ordenados(dados: readonly number[]): number[] {
  return [...dados].sort((a, b) => b - a);
}

// --- Cálculos puros ---

/**
 * Resuelve una tirada (§5.3): ordena los dados de cada bando de mayor a menor y compara por
 * pares; el empate lo gana el defensor.
 */
export function resolveBattle(
  attackerDice: number[],
  defenderDice: number[],
): { attackerLosses: number; defenderLosses: number } {
  const a = ordenados(attackerDice);
  const d = ordenados(defenderDice);
  let attackerLosses = 0;
  let defenderLosses = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if ((a[i] as number) > (d[i] as number)) defenderLosses++;
    else attackerLosses++;
  }
  return { attackerLosses, defenderLosses };
}

/**
 * Mínimo a mover tras conquistar (§5.5): siempre 1 (ADR-0029). Antes eran los atacantes que
 * sobrevivieron a la última tirada, pero el jugador quería poder dejar más tropas en el origen.
 * Se conservan los parámetros para no cambiar la firma.
 */
export function conquestMinimum(dice: number, attackerLosses: number): number {
  void dice;
  void attackerLosses;
  return 1;
}

// --- Validación ---

/** Valida origen y destino de un ataque de `p` (§5.1). Devuelve el código de error o null. */
function validarTerritorios(
  state: GameState,
  p: PlayerId,
  from: unknown,
  to: unknown,
): ErrorCode | null {
  if (typeof from !== "string" || !Object.hasOwn(state.territories, from)) {
    return "INVALID_TERRITORY";
  }
  if (typeof to !== "string" || !Object.hasOwn(state.territories, to)) return "INVALID_TERRITORY";
  const origen = state.territories[from] as Territorio;
  const destino = state.territories[to] as Territorio;
  if (origen.owner !== p) return "NOT_OWNER";
  if (origen.armies < 2) return "INSUFFICIENT_ARMIES";
  if (!isAdjacent(state, from, to) && !porPuerto(state, p, from, to)) return "NOT_ADJACENT";
  if (destino.owner === p || destino.owner === null) return "INVALID_TERRITORY";
  return null;
}

/** Bloqueos comunes de ATTACK, AUTO_ATTACK (orden del coordinador). */
function bloqueoDeAtaque(state: GameState, p: PlayerId): ErrorCode | null {
  return bloqueoDeTurno(state, p, state.phase === "ATTACK", { canje: true, porColocar: true });
}

// --- Tirada, conquista y eliminación ---

function tirar(rng: Rng, n: number): number[] {
  return Array.from({ length: n }, () => rng.die());
}

/**
 * Aplica una tirada ya hecha entre `from` (del atacante actual) y `to`: bajas, BATTLE_RESOLVED
 * con los dados ordenados y, si el destino queda en 0, la conquista.
 */
function aplicarTirada(
  state: GameState,
  from: TerritoryId,
  to: TerritoryId,
  dadosAtacante: number[],
  dadosDefensor: number[],
): Resultado {
  const origen = state.territories[from] as Territorio;
  const destino = state.territories[to] as Territorio;
  const blindado = state.dynamics?.shields[destino.owner ?? ""] === to;
  const defensa = blindado
    ? dadosDefensor.map((d) => Math.min(6, d + BONO_BLINDAJE))
    : dadosDefensor;
  const { attackerLosses, defenderLosses } = resolveBattle(dadosAtacante, defensa);
  const s: GameState = {
    ...state,
    territories: {
      ...state.territories,
      [from]: { ...origen, armies: origen.armies - attackerLosses },
      [to]: { ...destino, armies: destino.armies - defenderLosses },
    },
  };
  const events: GameEvent[] = [
    {
      type: "BATTLE_RESOLVED",
      attacker: state.currentPlayer as PlayerId,
      defender: destino.owner ?? "neutral",
      from,
      to,
      attackerDice: ordenados(dadosAtacante),
      defenderDice: ordenados(defensa),
      ...(blindado ? { shielded: true } : {}),
      attackerLosses,
      defenderLosses,
    },
  ];
  if (destino.armies - defenderLosses > 0) return { state: s, events, privateEvents: [] };
  const c = conquistar(s, from, to, conquestMinimum(dadosAtacante.length, attackerLosses));
  return { state: c.state, events: [...events, ...c.events], privateEvents: c.privateEvents };
}

/** El atacante actual toma `to` (con 0 ejércitos); queda pendiente el movimiento. Puede eliminar al dueño anterior. */
function conquistar(state: GameState, from: TerritoryId, to: TerritoryId, min: number): Resultado {
  const atacante = state.currentPlayer as PlayerId;
  const destino = state.territories[to] as Territorio;
  // El dueño anterior puede ser el neutral (2 jugadores); el destino de un ataque nunca está vacío.
  const anterior: PlayerId | "neutral" = destino.owner ?? "neutral";
  const origen = state.territories[from] as Territorio;
  let s: GameState = {
    ...state,
    territories: { ...state.territories, [to]: { owner: atacante, armies: 0 } },
    pendingConquestMove: { from, to, min, max: origen.armies - 1 },
    conqueredThisTurn: true,
  };
  if (s.dynamics && s.dynamics.shields[anterior] === to) {
    const shields = { ...s.dynamics.shields };
    delete shields[anterior];
    s = { ...s, dynamics: { ...s.dynamics, shields } };
  }
  const events: GameEvent[] = [
    { type: "TERRITORY_CONQUERED", territory: to, by: atacante, from: anterior },
  ];
  const privateEvents: Resultado["privateEvents"] = [];

  // Eliminación (§5.6): el neutral nunca se elimina.
  const eliminado = s.players[anterior];
  if (eliminado && ownedBy(s, anterior).length === 0) {
    const recibidas = s.hands[anterior] ?? [];
    const mano = [...(s.hands[atacante] ?? []), ...recibidas];
    s = {
      ...s,
      players: { ...s.players, [anterior]: { ...eliminado, eliminated: true } },
      hands: { ...s.hands, [anterior]: [], [atacante]: mano },
      tradeRequiredByElimination:
        s.tradeRequiredByElimination || mano.length >= CARTAS_CANJE_POR_ELIMINACION,
    };
    events.push({
      type: "PLAYER_ELIMINATED",
      player: anterior,
      by: atacante,
      cardsTransferred: recibidas.length,
    });
    privateEvents.push({
      player: atacante,
      event: { type: "HAND_UPDATED", hand: structuredClone(mano) },
    });
  }
  return { state: s, events, privateEvents };
}

function aceptar(r: Resultado): ApplyResult {
  return { ok: true, ...r };
}

/** Lo que tarda en verse una tirada de dados: ese rato no cuenta en el plazo del turno. */
export const PAUSA_BATALLA_MS = 4500;

/** Devuelve al turno `ms` de plazo (sin plazo, no hay nada que devolver). */
function pausarReloj(state: GameState, ms: number): GameState {
  return state.turnDeadline === null || state.turnDeadline === undefined
    ? state
    : { ...state, turnDeadline: state.turnDeadline + ms };
}

/** Un ataque a una costa no vecina sale por el puerto: en el turno solo vale ese destino. */
function conDestinoDePuerto(state: GameState, from: TerritoryId, to: TerritoryId): GameState {
  if (!state.dynamics || isAdjacent(state, from, to)) return state;
  return { ...state, dynamics: { ...state.dynamics, portTarget: to } };
}

// --- Manejadores ---

/** ATTACK (§5.1–§5.3). Con `defender-chooses` y un defensor que no es el neutral, espera DEFEND. */
export const attack: Manejador<"ATTACK"> = (state, playerId, action, rng, now) => {
  const bloqueo = bloqueoDeAtaque(state, playerId);
  if (bloqueo) return rechazo(bloqueo);
  const invalido = validarTerritorios(state, playerId, action.from, action.to);
  if (invalido) return rechazo(invalido);
  const { from, to } = action;
  const origen = state.territories[from] as Territorio;
  const destino = state.territories[to] as Territorio;
  const dice: unknown = action.dice;
  if (!esEnteroEntre(dice, 1, Math.min(3, origen.armies - 1))) return rechazo("INVALID_COUNT");

  // Validado.
  state = conDestinoDePuerto(state, from, to);
  const declarado: GameEvent = { type: "ATTACK_DECLARED", from, to, dice };
  if (state.config.defenderDice === "defender-chooses" && destino.owner !== "neutral") {
    const deadline = now + VENTANA_DEFENSA_MS;
    return aceptar({
      state: {
        ...state,
        pendingAttack: { from, to, dice },
        pendingDefense: { territory: to, deadline },
      },
      events: [declarado, { type: "DEFENSE_REQUESTED", territory: to, deadline }],
      privateEvents: [],
    });
  }
  const dadosAtacante = tirar(rng, dice);
  const dadosDefensor = tirar(rng, Math.min(2, destino.armies));
  const r = aplicarTirada(state, from, to, dadosAtacante, dadosDefensor);
  return aceptar({
    ...r,
    state: pausarReloj(r.state, PAUSA_BATALLA_MS),
    events: [declarado, ...r.events],
  });
};

/** DEFEND: el dueño del territorio atacado elige 1..min(2, ejércitos) dados; se resuelve la tirada. */
export const defend: Manejador<"DEFEND"> = (state, playerId, action, rng, now) => {
  if (state.status !== "IN_TURN") return rechazo("WRONG_PHASE");
  const pendiente = state.pendingAttack;
  if (!state.pendingDefense || !pendiente) return rechazo("WRONG_PHASE");
  const destino = state.territories[pendiente.to];
  const origen = state.territories[pendiente.from];
  if (!destino || !origen) return rechazo("WRONG_PHASE"); // estado incoherente
  if (destino.owner !== playerId) return rechazo("NOT_YOUR_TURN");
  const dice: unknown = action.dice;
  if (!esEnteroEntre(dice, 1, Math.min(2, destino.armies))) return rechazo("INVALID_COUNT");

  // Validado: primero los dados del atacante, después los del defensor.
  const dadosAtacante = tirar(rng, pendiente.dice);
  const dadosDefensor = tirar(rng, dice);
  const limpio: GameState = { ...state, pendingAttack: null, pendingDefense: null };
  // Tampoco cuenta lo que se esperó al defensor: el turno no es suyo.
  const esperado = Math.max(0, now - (state.pendingDefense.deadline - VENTANA_DEFENSA_MS));
  const r = aplicarTirada(limpio, pendiente.from, pendiente.to, dadosAtacante, dadosDefensor);
  return aceptar({ ...r, state: pausarReloj(r.state, esperado + PAUSA_BATALLA_MS) });
};

/**
 * AUTO_ATTACK (§5.4): tiradas con el máximo de dados de los dos bandos (también con
 * `defender-chooses`) mientras el origen tenga más que `stopAt` y el destino no esté vacío.
 */
export const autoAttack: Manejador<"AUTO_ATTACK"> = (state, playerId, action, rng) => {
  const bloqueo = bloqueoDeAtaque(state, playerId);
  if (bloqueo) return rechazo(bloqueo);
  if (!state.config.allowAutoAttack) return rechazo("INVALID_ACTION");
  const invalido = validarTerritorios(state, playerId, action.from, action.to);
  if (invalido) return rechazo(invalido);
  const { from, to } = action;
  const origenInicial = (state.territories[from] as Territorio).armies;
  const stopAt: unknown = action.stopAt;
  // Debe poder hacerse al menos una tirada: 1 ≤ stopAt < ejércitos del origen.
  if (!esEnteroEntre(stopAt, 1, origenInicial - 1)) return rechazo("INVALID_COUNT");

  // Validado.
  const events: GameEvent[] = [
    { type: "ATTACK_DECLARED", from, to, dice: Math.min(3, origenInicial - 1) },
  ];
  let s = conDestinoDePuerto(state, from, to);
  let privateEvents: Resultado["privateEvents"] = [];
  for (;;) {
    const origen = (s.territories[from] as Territorio).armies;
    const destino = s.territories[to] as Territorio;
    if (destino.owner === playerId || origen <= stopAt || origen < 2 || destino.armies <= 0) break;
    const dadosAtacante = tirar(rng, Math.min(3, origen - 1));
    const dadosDefensor = tirar(rng, Math.min(2, destino.armies));
    const r = aplicarTirada(s, from, to, dadosAtacante, dadosDefensor);
    s = r.state;
    events.push(...r.events);
    privateEvents = [...privateEvents, ...r.privateEvents];
  }
  return aceptar({ state: pausarReloj(s, PAUSA_BATALLA_MS), events, privateEvents });
};

/** MOVE_AFTER_CONQUEST (§5.5): mueve entre `min` y `max` del origen al territorio conquistado. */
export const moveAfterConquest: Manejador<"MOVE_AFTER_CONQUEST"> = (state, playerId, action) => {
  if (state.status !== "IN_TURN") return rechazo("WRONG_PHASE");
  if (state.currentPlayer !== playerId) return rechazo("NOT_YOUR_TURN");
  const pendiente = state.pendingConquestMove;
  if (!pendiente) return rechazo("WRONG_PHASE");
  const count: unknown = action.count;
  if (!esEnteroEntre(count, pendiente.min, pendiente.max)) return rechazo("INVALID_COUNT");
  const m = applyConquestMove(state, count);
  return aceptar({ state: m.state, events: m.events, privateEvents: [] });
};

/**
 * Hace el movimiento de conquista pendiente con `count` ejércitos (ya validado) y lo limpia.
 * Puro; sin movimiento pendiente devuelve el mismo estado y ningún evento. Lo usan
 * MOVE_AFTER_CONQUEST y checkVictory (mueve el mínimo antes de GAME_OVER).
 */
export function applyConquestMove(
  state: GameState,
  count: number,
): { state: GameState; events: GameEvent[] } {
  const pendiente = state.pendingConquestMove;
  if (!pendiente) return { state, events: [] };
  const { from, to } = pendiente;
  const origen = state.territories[from] as Territorio;
  const destino = state.territories[to] as Territorio;
  return {
    state: {
      ...state,
      territories: {
        ...state.territories,
        [from]: { ...origen, armies: origen.armies - count },
        [to]: { ...destino, armies: destino.armies + count },
      },
      pendingConquestMove: null,
    },
    events: [{ type: "ARMIES_MOVED", from, to, count, reason: "conquest" }],
  };
}

// --- Carta del turno ---

/**
 * Carta del turno (§5.7): si `p` conquistó al menos un territorio y el mazo no está vacío,
 * roba la primera carta (CARD_AWARDED público y CARD_DRAWN privado). La llama endTurn (Tarea 8).
 */
export function drawTurnCard(state: GameState, p: PlayerId): Resultado {
  const carta = state.deck[0];
  if (!state.conqueredThisTurn || carta === undefined) {
    return { state, events: [], privateEvents: [] };
  }
  return {
    state: {
      ...state,
      deck: state.deck.slice(1),
      hands: { ...state.hands, [p]: [...(state.hands[p] ?? []), carta] },
    },
    events: [{ type: "CARD_AWARDED", player: p }],
    privateEvents: [{ player: p, event: { type: "CARD_DRAWN", card: structuredClone(carta) } }],
  };
}
