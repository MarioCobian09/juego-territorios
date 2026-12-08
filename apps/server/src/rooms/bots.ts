// Bots del servidor (D7): eligen su jugada con `botAction` y un RNG propio, el mismo que usa
// `playGame` (`createRng(seed ^ 0x9e3779b9)`), separado del RNG del motor.
import {
  botAction,
  createRng,
  nextActors,
  type Action,
  type GameState,
  type PlayerId,
  type Rng,
} from "@territorios/shared";

export class Bots {
  readonly #rng: Rng;

  constructor(semilla: number) {
    this.#rng = createRng((semilla ^ 0x9e3779b9) >>> 0);
  }

  /** Primer bot al que le toca decidir ahora, o `null`. */
  quienJuega(estado: GameState): PlayerId | null {
    for (const p of nextActors(estado)) if (estado.players[p]?.isBot === true) return p;
    return null;
  }

  /** Jugada del bot `p`. Lanza si no tiene ninguna válida (error de programación). */
  elegir(estado: GameState, p: PlayerId): Action {
    return botAction(estado, p, this.#rng);
  }
}
