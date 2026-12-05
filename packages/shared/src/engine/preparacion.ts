// Preparación de la partida (SPEC-REG-001 §3). Stub de la Tarea 4: la Tarea 5 lo reemplaza
// con el reparto de territorios y la colocación inicial.
import type { GameEvent, GameState, Rng } from "../protocol/tipos";

/** Empieza la preparación tras START_GAME. Stub: solo deja `status = "SETUP_PLACE"`. */
export function startSetup(state: GameState, rng: Rng): { state: GameState; events: GameEvent[] } {
  void rng; // la Tarea 5 lo usa para el reparto
  return { state: { ...state, status: "SETUP_PLACE" }, events: [] };
}
