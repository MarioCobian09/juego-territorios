// Despachador del motor de reglas: applyAction(state, playerId, action, rng, now).
// Función pura: no muta `state`, nunca lanza ante entradas del cliente y escribe
// `rngState` solo cuando la acción se acepta.
import type { Action, ApplyResult, ErrorCode, GameState, PlayerId, Rng } from "../protocol/tipos";
import { pickColor, setReady, startGame, updateConfig } from "./partida";
import { claim, confirmPlacement, placeNeutral, placeSetup } from "./preparacion";

/**
 * Manejador de un tipo de acción. Recibe el estado (que no debe mutar), el jugador ya
 * verificado, la acción, el RNG y la hora en ms; devuelve el resultado. El despachador
 * se encarga de `rngState`.
 */
export type Manejador<T extends Action["type"]> = (
  state: GameState,
  playerId: PlayerId,
  action: Extract<Action, { type: T }>,
  rng: Rng,
  now: number,
) => ApplyResult;

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

/** Aplica una acción del jugador. Ver SPEC-ARQ-002 §2 y §5. */
export function applyAction(
  state: GameState,
  playerId: PlayerId,
  action: Action,
  rng: Rng,
  now = 0,
): ApplyResult {
  if (state.status === "GAME_OVER") return rechazo("INVALID_ACTION");
  if (typeof playerId !== "string" || !Object.hasOwn(state.players, playerId)) {
    return rechazo("INVALID_ACTION");
  }
  if (typeof action !== "object" || action === null) return rechazo("INVALID_ACTION");

  let r: ApplyResult;
  switch (action.type) {
    // Lobby
    case "SET_READY":
      r = setReady(state, playerId, action, rng, now);
      break;
    case "PICK_COLOR":
      r = pickColor(state, playerId, action, rng, now);
      break;
    case "UPDATE_CONFIG":
      r = updateConfig(state, playerId, action, rng, now);
      break;
    case "START_GAME":
      r = startGame(state, playerId, action, rng, now);
      break;
    // Preparación
    case "CLAIM":
      r = claim(state, playerId, action, rng, now);
      break;
    case "PLACE":
      // En SETUP_PLACE es la colocación inicial; el refuerzo lo agrega la Tarea 6.
      r =
        state.status === "SETUP_PLACE"
          ? placeSetup(state, playerId, action, rng, now)
          : rechazo("WRONG_PHASE");
      break;
    case "PLACE_NEUTRAL":
      r = placeNeutral(state, playerId, action, rng, now);
      break;
    case "CONFIRM_PLACEMENT":
      r = confirmPlacement(state, playerId, action, rng, now);
      break;
    // Aún sin implementar (Tareas 6 en adelante)
    case "CHOOSE_HQ":
    case "DEFEND":
    case "TRADE_CARDS":
    case "ATTACK":
    case "AUTO_ATTACK":
    case "MOVE_AFTER_CONQUEST":
    case "FORTIFY":
    case "END_PHASE":
      r = rechazo("WRONG_PHASE");
      break;
    default:
      r = rechazo("INVALID_ACTION"); // tipo desconocido
  }

  if (!r.ok) return r;
  return { ...r, state: { ...r.state, rngState: rng.getState() } };
}
