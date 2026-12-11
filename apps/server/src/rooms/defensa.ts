// Dados del defensor en línea (ADR-0029): las salas nacen con «el defensor elige» (cada uno juega
// en su dispositivo). Al empezar, con menos de dos humanos se pasa a «el máximo automático», como
// en el juego local: nadie tiene que contestar a cada ataque de un bot. Lo que el anfitrión haya
// fijado a mano (`auto-max`) se respeta.
import type { GameState } from "@territorios/shared";

/** Estado con `defenderDice` ajustado a los humanos de la sala; se aplica al empezar la partida. */
export function ajustarDefensa(estado: GameState): GameState {
  const humanos = Object.values(estado.players).filter((p) => !p.isBot).length;
  if (estado.config.defenderDice !== "defender-chooses" || humanos >= 2) return estado;
  return { ...estado, config: { ...estado.config, defenderDice: "auto-max" } };
}
