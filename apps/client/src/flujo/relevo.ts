// Reglas de la pantalla de relevo (SPEC-UX-001 §6): cuándo hay que pasar el dispositivo.
import type { PlayerId } from "@territorios/shared";

export interface JugadorRelevo {
  id: PlayerId;
  bot: boolean;
}

/**
 * ¿Hay que mostrar el relevo? `anterior` es el último humano que decidió (null si aún ninguno)
 * y `siguiente` el humano que decide ahora (null si decide un bot o nadie).
 * Nunca con un solo humano ni si sigue un bot; sí si cambia el humano (o es el primero).
 */
export function necesitaRelevo(
  anterior: PlayerId | null,
  siguiente: PlayerId | null,
  jugadores: readonly JugadorRelevo[],
): boolean {
  if (siguiente === null) return false;
  const j = jugadores.find((x) => x.id === siguiente);
  if (!j || j.bot) return false;
  if (jugadores.filter((x) => !x.bot).length < 2) return false;
  return anterior !== siguiente;
}

/**
 * El humano que decide ahora: se queda `anterior` si sigue entre quienes deciden (colocación
 * simultánea), si no el primer humano de la lista; null si solo deciden bots.
 */
export function humanoQueDecide(
  decide: readonly PlayerId[],
  jugadores: readonly JugadorRelevo[],
  anterior: PlayerId | null,
): PlayerId | null {
  const esHumano = (id: PlayerId) => jugadores.some((j) => j.id === id && !j.bot);
  if (anterior !== null && decide.includes(anterior) && esHumano(anterior)) return anterior;
  return decide.find(esHumano) ?? null;
}
