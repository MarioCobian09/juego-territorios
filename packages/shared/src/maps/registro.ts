// Registro de los mapas incluidos en el paquete y vecinos precalculados.
import type { TerritoryId } from "../protocol/tipos";
import type { MapDefinition } from "./definicion";
import clasico from "../../maps/clasico.json" with { type: "json" };
import mundo from "../../maps/mundo.json" with { type: "json" };
import prueba from "../../maps/prueba.json" with { type: "json" };

// Los JSON se tipan por inferencia (arrays en vez de tuplas); los valida `validate:maps`.
const MAPAS: Record<string, MapDefinition> = {
  prueba: prueba as unknown as MapDefinition,
  mundo: mundo as unknown as MapDefinition,
  clasico: clasico as unknown as MapDefinition,
};

/** Devuelve la definición del mapa, o undefined si no existe. */
export function getMap(id: string): MapDefinition | undefined {
  return Object.hasOwn(MAPAS, id) ? MAPAS[id] : undefined;
}

// Adyacencia simétrica por id de mapa, calculada la primera vez que se pide. Se guarda
// también el objeto del mapa: si llega otra definición con el mismo id, se recalcula.
const cache = new Map<string, { def: MapDefinition; ady: Map<TerritoryId, TerritoryId[]> }>();

function adyacencia(map: MapDefinition): Map<TerritoryId, TerritoryId[]> {
  const guardada = cache.get(map.id);
  if (guardada?.def === map) return guardada.ady;
  const ady = new Map(map.territories.map((t) => [t.id, [] as TerritoryId[]]));
  for (const [a, b] of map.adjacency) {
    ady.get(a)?.push(b);
    ady.get(b)?.push(a);
  }
  cache.set(map.id, { def: map, ady });
  return ady;
}

/** Territorios vecinos de `t` en el mapa (lista vacía si `t` no existe). */
export function neighbors(map: MapDefinition, t: TerritoryId): readonly TerritoryId[] {
  return adyacencia(map).get(t) ?? [];
}
