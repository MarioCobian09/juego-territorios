// Exporta los mapas del generador (assets/mapas/<id>.datos.json) más su parte de juego
// (maps/fuentes/<id>.juego.json) al formato MapDefinition (maps/<id>.json).
// Uso: pnpm export:maps
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { MapAdjacency, MapDefinition } from "../src/maps/definicion";
import { ROTACION_SIMBOLOS } from "../src/maps/definicion";

const raiz = fileURLToPath(new URL("../../../", import.meta.url));
const dirMapas = fileURLToPath(new URL("../maps/", import.meta.url));

/** Datos geográficos que produce tools/mapas. */
interface DatosGenerador {
  id: string;
  name: string;
  width: number;
  height: number;
  continents: { id: string; name: string; bonus: number; color?: string }[];
  territories: { id: string; name: string; continent: string; anchor: [number, number] }[];
  links: ([string, string] | [string, string, "mar"])[];
}

/** Parte de juego del mapa, escrita a mano. */
type FuenteJuego = Pick<MapDefinition, "missions" | "defaultOccupyMission"> &
  Partial<
    Pick<MapDefinition, "version" | "players" | "camera" | "initialArmies" | "continentLabel">
  >;

function leerJson<T>(ruta: string): T {
  return JSON.parse(readFileSync(ruta, "utf8")) as T;
}

function exportar(id: string): MapDefinition {
  const datos = leerJson<DatosGenerador>(`${raiz}assets/mapas/${id}.datos.json`);
  const juego = leerJson<FuenteJuego>(`${dirMapas}fuentes/${id}.juego.json`);

  // Los territorios vienen agrupados por continente; los símbolos rotan en el orden de la
  // lista, así cada continente tiene mezcla y el total queda parejo (15/15/15 en mundo).
  const territories = datos.territories.map((t, i) => ({
    id: t.id,
    name: t.name,
    continent: t.continent,
    labelPos: t.anchor,
    cardSymbol: ROTACION_SIMBOLOS[i % ROTACION_SIMBOLOS.length],
  }));
  const adjacency = datos.links.map(([a, b, tipo]): MapAdjacency =>
    tipo === "mar" ? [a, b, { sea: true }] : [a, b],
  );

  const def: MapDefinition = {
    id: datos.id,
    name: datos.name,
    version: juego.version ?? 1,
    players: juego.players ?? { min: 2, max: 6 },
    viewBox: [0, 0, datos.width, datos.height],
    territories,
    adjacency,
    continents: datos.continents,
    missions: juego.missions,
    defaultOccupyMission: juego.defaultOccupyMission,
    camera: juego.camera ?? { initialZoom: 1, maxZoom: 4 },
    thumbnail: `maps/${id}.png`,
  };
  if (juego.continentLabel !== undefined) def.continentLabel = juego.continentLabel;
  if (juego.initialArmies !== undefined) def.initialArmies = juego.initialArmies;
  return def;
}

const ids = readdirSync(`${dirMapas}fuentes`)
  .filter((f) => f.endsWith(".juego.json"))
  .map((f) => f.slice(0, -".juego.json".length));
for (const id of ids) {
  const def = exportar(id);
  writeFileSync(`${dirMapas}${id}.json`, JSON.stringify(def, null, 2) + "\n");
  console.log(
    `maps/${id}.json: ${def.territories.length} territorios, ${def.adjacency.length} adyacencias`,
  );
}
