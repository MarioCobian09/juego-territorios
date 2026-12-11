// Bots de la sesión local: elección del bot que actúa y su acción (usa botAction del motor).
import { botAction, createRng, nextActors, restoreRng } from "@territorios/shared";
import type { Action, GameState, PlayerId, Rng, RngState } from "@territorios/shared";

/** Semilla del azar de los bots, derivada de la de la partida (igual que `playGame`). */
export function crearRngBots(semilla: number): Rng {
  return createRng((semilla ^ 0x9e3779b9) >>> 0);
}

export function restaurarRngBots(estado: RngState): Rng {
  return restoreRng(estado);
}

/** Primer bot que puede actuar ahora (o null si le toca a un humano o terminó). */
export function proximoBot(state: GameState, esBot: (p: PlayerId) => boolean): PlayerId | null {
  return nextActors(state).find(esBot) ?? null;
}

/** Acción del bot `p` en el estado actual. */
export function accionDeBot(state: GameState, p: PlayerId, rng: Rng): Action {
  return botAction(state, p, rng, { repartir: true });
}
