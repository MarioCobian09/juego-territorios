// Fase de refuerzo (SPEC-REG-001 §4). Stub de la Tarea 5 (Ruling A): la Tarea 6 lo reemplaza
// con el cálculo de refuerzos, el plazo del turno y sus eventos.
import type { GameEvent, GameState, PlayerId } from "../protocol/tipos";

/** Empieza el turno de `playerId`. Stub: deja `IN_TURN`, fase `REINFORCE` y turno 1. */
export function startTurn(
  state: GameState,
  playerId: PlayerId,
  now: number,
): { state: GameState; events: GameEvent[] } {
  void now; // la Tarea 6 lo usa para `turnDeadline`
  return {
    state: { ...state, status: "IN_TURN", phase: "REINFORCE", currentPlayer: playerId, turn: 1 },
    events: [],
  };
}
