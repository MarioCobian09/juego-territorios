// Fase de fortificación (SPEC-REG-001 §6) y fin del turno: carta del turno (§5.7), paso al
// siguiente jugador activo, cierre de ronda e inicio del turno siguiente.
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
import { drawTurnCard } from "./ataque";
import { activePlayers, connectedOwned } from "./consultas";
import { destinosMovimiento } from "./dinamicas";
import { bloqueoDeTurno, startTurn } from "./refuerzo";
import { checkRoundEnd } from "./victoria";

type EventosPrivados = { player: PlayerId; event: PrivateEvent }[];

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

/** Siguiente jugador no eliminado en `turnOrder` después de `actual`, dando la vuelta. */
function siguienteJugador(state: GameState, actual: PlayerId | null): PlayerId | null {
  const activos = new Set(activePlayers(state));
  const orden = state.turnOrder;
  const n = orden.length;
  const i = actual === null ? -1 : orden.indexOf(actual);
  for (let paso = 1; paso <= n; paso++) {
    const p = orden[(i + paso + n) % n];
    if (p !== undefined && activos.has(p)) return p;
  }
  return null;
}

/**
 * Termina el turno del jugador actual, en este orden: carta del turno (`drawTurnCard`);
 * elige al siguiente jugador activo; si es el primero de los activos en `turnOrder` (vuelta
 * completa), `round += 1` y `checkRoundEnd`; si la partida terminó, se detiene ahí; si no,
 * `startTurn` del siguiente. No toca `turn` (lo incrementa `startTurn`, Ruling F) ni usa el RNG.
 */
export function endTurn(
  state: GameState,
  _rng: Rng,
  now: number,
): { state: GameState; events: GameEvent[]; privateEvents: EventosPrivados } {
  const actual = state.currentPlayer;
  const carta =
    actual === null ? { state, events: [], privateEvents: [] } : drawTurnCard(state, actual);
  let s = carta.state;
  const events: GameEvent[] = [...carta.events];

  const siguiente = siguienteJugador(s, actual);
  if (siguiente === null) return { state: s, events, privateEvents: carta.privateEvents };

  // El primero de turnOrder entre los activos (activePlayers conserva el orden de turno).
  const primero = activePlayers(s)[0];
  if (siguiente === primero) {
    const ronda = checkRoundEnd({ ...s, round: s.round + 1 });
    s = ronda.state;
    events.push(...ronda.events);
    if (s.status === "GAME_OVER") return { state: s, events, privateEvents: carta.privateEvents };
  }

  const turno = startTurn(s, siguiente, now);
  return {
    state: turno.state,
    events: [...events, ...turno.events],
    privateEvents: carta.privateEvents,
  };
}

/** ¿Es `t` un id de territorio de la partida? */
function esTerritorio(state: GameState, t: unknown): t is TerritoryId {
  return typeof t === "string" && Object.hasOwn(state.territories, t);
}

/**
 * FORTIFY: en FORTIFY, o en ATTACK si no hay nada pendiente (pasa la fase implícitamente, sin
 * PHASE_CHANGED). Mueve `count` ejércitos entre dos territorios propios distintos unidos por una
 * cadena de territorios propios (o por un aeropuerto propio), dejando ≥ 1 en el origen, y termina el
 * turno.
 */
export const fortify: Manejador<"FORTIFY"> = (state, playerId, action, rng, now) => {
  const fasePermitida = state.phase === "FORTIFY" || state.phase === "ATTACK";
  const bloqueo = bloqueoDeTurno(state, playerId, fasePermitida, {
    canje: true,
    porColocar: true,
  });
  if (bloqueo) return rechazo(bloqueo);

  const from: unknown = action.from;
  const to: unknown = action.to;
  if (!esTerritorio(state, from) || !esTerritorio(state, to)) {
    return rechazo("INVALID_TERRITORY");
  }
  const origen = state.territories[from] as GameState["territories"][TerritoryId];
  const destino = state.territories[to] as GameState["territories"][TerritoryId];
  if (origen.owner !== playerId || destino.owner !== playerId) return rechazo("NOT_OWNER");
  if (from === to) return rechazo("INVALID_TERRITORY");
  if (!destinosMovimiento(state, from).has(to)) return rechazo("NOT_CONNECTED");
  const porAire = !connectedOwned(state, from).has(to);
  const count: unknown = action.count;
  if (
    typeof count !== "number" ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > origen.armies - 1
  ) {
    return rechazo("INVALID_COUNT");
  }

  // Validado: se aplica.
  const movido: GameState = {
    ...state,
    territories: {
      ...state.territories,
      [from]: { ...origen, armies: origen.armies - count },
      [to]: { ...destino, armies: destino.armies + count },
    },
    fortifiedThisTurn: true,
  };
  const fin = endTurn(movido, rng, now);
  return {
    ok: true,
    state: fin.state,
    events: [
      {
        type: "ARMIES_MOVED",
        from,
        to,
        count,
        reason: "fortify",
        ...(porAire ? { air: true } : {}),
      },
      ...fin.events,
    ],
    privateEvents: fin.privateEvents,
  };
};

/** END_PHASE desde FORTIFY: termina el turno (sin nada pendiente). */
export const endFortify: Manejador<"END_PHASE"> = (state, playerId, _action, rng, now) => {
  const bloqueo = bloqueoDeTurno(state, playerId, state.phase === "FORTIFY", {
    canje: true,
    porColocar: true,
  });
  if (bloqueo) return rechazo(bloqueo);
  const fin = endTurn(state, rng, now);
  return { ok: true, ...fin };
};
