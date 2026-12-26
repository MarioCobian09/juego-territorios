// La presentación del principio y el ritmo de lo que se ve (ADR-0048, ADR-0050), para la interfaz, que no
// importa valores del motor.
import {
  ESPERA_TRASLADO_MS,
  RITMO_NORMAL,
  escenasDeInicio,
  recienEmpezada,
  type EscenaInicio,
  type GameState,
  type PublicGameState,
} from "@territorios/shared";

export { ESPERA_TRASLADO_MS, RITMO_NORMAL };
export type { EscenaInicio };

/** Lo que hay que enseñar del mapa si la partida acaba de empezar; vacío si ya no toca. */
export const presentacionDe = (p: PublicGameState): EscenaInicio[] =>
  recienEmpezada(p as unknown as GameState) ? escenasDeInicio(p) : [];
