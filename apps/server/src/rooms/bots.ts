// Bots del servidor (D7): eligen su jugada con `botAction` y un RNG propio, el mismo que usa
// `playGame` (`createRng(seed ^ 0x9e3779b9)`), separado del RNG del motor.
import {
  botAction,
  createRng,
  nextActors,
  restoreRng,
  type Action,
  type GameState,
  type PlayerId,
  type Rng,
  type RngState,
} from "@territorios/shared";

export class Bots {
  #rng: Rng;

  constructor(semilla: number) {
    this.#rng = createRng((semilla ^ 0x9e3779b9) >>> 0);
  }

  /** Estado del RNG, para guardarlo (la partida recuperada sigue con la misma secuencia). */
  estado(): RngState {
    return this.#rng.getState();
  }

  /** Restaura el RNG desde un estado guardado con `estado()`. */
  restaurar(estado: RngState): void {
    this.#rng = restoreRng(estado);
  }

  /** Primer bot (o ausente por el que juega un bot, ADR-0031) al que le toca decidir, o `null`. */
  quienJuega(estado: GameState): PlayerId | null {
    for (const p of nextActors(estado)) {
      const j = estado.players[p];
      if (j?.isBot === true || j?.substitute === "bot") return p;
    }
    return null;
  }

  /** Jugada del bot `p`. Lanza si no tiene ninguna válida (error de programación). */
  elegir(estado: GameState, p: PlayerId): Action {
    return botAction(estado, p, this.#rng);
  }
}
