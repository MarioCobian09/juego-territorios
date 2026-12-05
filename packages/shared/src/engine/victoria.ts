// Comprobación de victoria (SPEC-REG-001 §8). Stub de la Tarea 7: solo detecta la conquista
// mundial (queda un único jugador activo). La Tarea 9 lo reemplaza con todos los modos.
import type { GameEvent, GameState } from "../protocol/tipos";
import { activePlayers } from "./consultas";

/**
 * Si queda un solo jugador activo (no eliminado), termina la partida: `status` GAME_OVER,
 * `lastWinner` y evento GAME_OVER; se limpian el movimiento de conquista, el ataque y la
 * defensa pendientes. Si no, devuelve el mismo estado y ningún evento.
 */
export function checkVictory(state: GameState): { state: GameState; events: GameEvent[] } {
  const activos = activePlayers(state);
  const ganador = activos[0];
  if (activos.length !== 1 || ganador === undefined) return { state, events: [] };
  return {
    state: {
      ...state,
      status: "GAME_OVER",
      lastWinner: { winner: ganador, reason: "world-conquest" },
      pendingConquestMove: null,
      pendingAttack: null,
      pendingDefense: null,
    },
    events: [{ type: "GAME_OVER", winner: ganador, reason: "world-conquest" }],
  };
}
