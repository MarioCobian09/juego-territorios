// ¿Cumplió cada quien su misión? Solo se puede preguntar al terminar, cuando las misiones ya son públicas.
import { missionProgress } from "@territorios/shared";
import type { GameState, Mission, PlayerId, PublicGameState } from "@territorios/shared";

export function misionCumplida(publico: PublicGameState, id: PlayerId, mision: Mission): boolean {
  const estado = { ...publico, missions: { [id]: mision } } as unknown as GameState;
  return missionProgress(estado, id)?.complete ?? false;
}
