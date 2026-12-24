// Vecindad entre territorios para la interfaz (que no importa el motor).
import { getMap, neighbors, type TerritoryId } from "@territorios/shared";

/** Territorios con frontera (o ruta marítima) con `id` en ese mapa. */
export function vecinosDe(mapaId: string, id: TerritoryId): readonly TerritoryId[] {
  const mapa = getMap(mapaId);
  return mapa ? neighbors(mapa, id) : [];
}
