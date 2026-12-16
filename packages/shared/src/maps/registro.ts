// Registro de los mapas incluidos en el paquete y vecinos precalculados.
// Las definiciones se congelan en profundidad al cargarlas: nadie puede cambiar un mapa
// compartido por todas las partidas.
import type { TerritoryId } from "../protocol/tipos";
import type { MapDefinition } from "./definicion";
import archipielago from "../../maps/archipielago.json" with { type: "json" };
import britanicas from "../../maps/britanicas.json" with { type: "json" };
import clasico from "../../maps/clasico.json" with { type: "json" };
import corona from "../../maps/corona.json" with { type: "json" };
import europa from "../../maps/europa.json" with { type: "json" };
import japon from "../../maps/japon.json" with { type: "json" };
import mexico from "../../maps/mexico.json" with { type: "json" };
import mundo from "../../maps/mundo.json" with { type: "json" };
import norteamerica from "../../maps/norteamerica.json" with { type: "json" };
import pangea from "../../maps/pangea.json" with { type: "json" };
import prueba from "../../maps/prueba.json" with { type: "json" };

/** Congela un valor en profundidad (Object.freeze recursivo) y lo devuelve. */
function congelarProfundo<T>(valor: T): T {
  if (valor !== null && typeof valor === "object" && !Object.isFrozen(valor)) {
    Object.freeze(valor);
    for (const v of Object.values(valor)) congelarProfundo(v);
  }
  return valor;
}

// Los JSON se tipan por inferencia (arrays en vez de tuplas); los valida `validate:maps`.
const MAPAS: Readonly<Record<string, MapDefinition>> = congelarProfundo({
  prueba: prueba as unknown as MapDefinition,
  mundo: mundo as unknown as MapDefinition,
  clasico: clasico as unknown as MapDefinition,
  europa: europa as unknown as MapDefinition,
  mexico: mexico as unknown as MapDefinition,
  japon: japon as unknown as MapDefinition,
  norteamerica: norteamerica as unknown as MapDefinition,
  britanicas: britanicas as unknown as MapDefinition,
  archipielago: archipielago as unknown as MapDefinition,
  pangea: pangea as unknown as MapDefinition,
  corona: corona as unknown as MapDefinition,
});

/** Devuelve la definición del mapa (congelada en profundidad), o undefined si no existe. */
export function getMap(id: string): MapDefinition | undefined {
  return Object.hasOwn(MAPAS, id) ? MAPAS[id] : undefined;
}

// Adyacencia simétrica por id de mapa, calculada la primera vez que se pide. Se guarda
// también el objeto del mapa: si llega otra definición con el mismo id, se recalcula.
const cache = new Map<
  string,
  { def: MapDefinition; ady: Map<TerritoryId, readonly TerritoryId[]> }
>();

function adyacencia(map: MapDefinition): Map<TerritoryId, readonly TerritoryId[]> {
  const guardada = cache.get(map.id);
  if (guardada?.def === map) return guardada.ady;
  const listas = new Map(map.territories.map((t) => [t.id, [] as TerritoryId[]]));
  for (const [a, b] of map.adjacency) {
    listas.get(a)?.push(b);
    listas.get(b)?.push(a);
  }
  // Las listas se congelan: `neighbors` las devuelve sin copiar.
  const ady = new Map<TerritoryId, readonly TerritoryId[]>();
  for (const [t, vs] of listas) ady.set(t, Object.freeze(vs));
  cache.set(map.id, { def: map, ady });
  return ady;
}

const SIN_VECINOS: readonly TerritoryId[] = Object.freeze([]);

/** Territorios vecinos de `t` en el mapa (lista congelada; vacía si `t` no existe). */
export function neighbors(map: MapDefinition, t: TerritoryId): readonly TerritoryId[] {
  return adyacencia(map).get(t) ?? SIN_VECINOS;
}
