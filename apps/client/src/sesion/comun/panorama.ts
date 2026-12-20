// Cómo va cada quien ahora mismo, solo con datos públicos (ADR-0040).
import { reinforcementsFor, type GameState, type PublicGameState } from "@territorios/shared";

export interface FilaPanorama {
  id: string;
  territorios: number;
  ejercitos: number;
  /** Lo que recibiría al empezar su turno, sin contar cartas. */
  refuerzo: number;
}

export function panoramaDe(publico: PublicGameState): FilaPanorama[] {
  return publico.turnOrder.map((id) => {
    const suyos = Object.values(publico.territories).filter((t) => t.owner === id);
    return {
      id,
      territorios: suyos.length,
      ejercitos: suyos.reduce((n, t) => n + t.armies, 0),
      // El cálculo solo mira el tablero y el mapa, que son públicos.
      refuerzo:
        suyos.length === 0 ? 0 : reinforcementsFor(publico as unknown as GameState, id).total,
    };
  });
}
