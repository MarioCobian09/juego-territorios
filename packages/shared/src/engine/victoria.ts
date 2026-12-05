// Comprobación de victoria (SPEC-REG-001 §8). Stub de la Tarea 7: solo detecta la conquista
// mundial (queda un único jugador activo). La Tarea 9 lo reemplaza con todos los modos.
import type { GameEvent, GameState } from "../protocol/tipos";
import { applyConquestMove } from "./ataque";
import { activePlayers } from "./consultas";

/**
 * Si queda un solo jugador activo (no eliminado), termina la partida: `status` GAME_OVER,
 * `lastWinner` y evento GAME_OVER. Si había un movimiento de conquista pendiente, antes se
 * mueve el mínimo (ARMIES_MOVED) para que ningún territorio quede con 0 ejércitos (§1); se
 * limpian también el ataque y la defensa pendientes. Si no, devuelve el mismo estado y ningún evento.
 */
export function checkVictory(state: GameState): { state: GameState; events: GameEvent[] } {
  const activos = activePlayers(state);
  const ganador = activos[0];
  if (activos.length !== 1 || ganador === undefined) return { state, events: [] };
  const movido = applyConquestMove(state, state.pendingConquestMove?.min ?? 0);
  return {
    state: {
      ...movido.state,
      status: "GAME_OVER",
      lastWinner: { winner: ganador, reason: "world-conquest" },
      pendingConquestMove: null,
      pendingAttack: null,
      pendingDefense: null,
    },
    events: [...movido.events, { type: "GAME_OVER", winner: ganador, reason: "world-conquest" }],
  };
}

/**
 * Fin de ronda (lo llama `endTurn` al completar una vuelta, con `round` ya incrementado).
 * Stub de la Tarea 8: no hace nada. La Tarea 9 comprueba aquí el límite de turnos.
 */
export function checkRoundEnd(state: GameState): { state: GameState; events: GameEvent[] } {
  return { state, events: [] };
}
