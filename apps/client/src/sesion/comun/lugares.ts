// Lugares especiales (ADR-0049) para la interfaz, que no importa valores del motor.
import {
  PRODUCCION_FABRICA,
  aSalvoDeMisiles,
  blindado,
  type GameState,
  type PublicGameState,
  type TerritoryId,
} from "@territorios/shared";

export { PRODUCCION_FABRICA };

// Las reglas solo miran el tablero y los lugares, que son públicos.
const estado = (p: PublicGameState) => p as unknown as GameState;

/** ¿Lo protege una fortaleza? Nadie puede atacarlo ni lanzarle misiles. */
export const estaBlindado = (p: PublicGameState, t: TerritoryId): boolean => blindado(estado(p), t);

/** ¿Lo cubre un antimisiles de su dueño? */
export const frenaMisiles = (p: PublicGameState, t: TerritoryId): boolean =>
  aSalvoDeMisiles(estado(p), t);
