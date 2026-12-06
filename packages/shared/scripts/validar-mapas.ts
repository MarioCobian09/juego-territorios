// Valida los mapas de maps/*.json (SPEC-MAP-001 §4). Si existe assets/mapas/<id>.svg,
// compara también los territorios con sus <path class="territorio">.
// Uso: pnpm validate:maps [archivo.json …]   (sin argumentos valida todos los de maps/)
// Sale con código 1 si algún mapa tiene errores.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import type { MapDefinition } from "../src/maps/definicion";
import { validateMap } from "../src/maps/validar";

const raiz = fileURLToPath(new URL("../../../", import.meta.url));
const dirMapas = fileURLToPath(new URL("../maps/", import.meta.url));

/** IDs de los <path> con class="territorio" de un SVG. */
function idsDelSvg(svg: string): string[] {
  const ids: string[] = [];
  for (const [etiqueta] of svg.matchAll(/<path\b[^>]*>/g)) {
    if (!/\bclass="territorio"/.test(etiqueta)) continue;
    const id = /\bid="([^"]+)"/.exec(etiqueta)?.[1];
    if (id !== undefined) ids.push(id);
  }
  return ids;
}

const archivos =
  process.argv.length > 2
    ? process.argv.slice(2)
    : readdirSync(dirMapas)
        .filter((f) => f.endsWith(".json"))
        .map((f) => `${dirMapas}${f}`);

let fallos = 0;
for (const archivo of archivos) {
  const def = JSON.parse(readFileSync(archivo, "utf8")) as MapDefinition;
  const rutaSvg = `${raiz}assets/mapas/${def.id}.svg`;
  const svgIds = existsSync(rutaSvg) ? idsDelSvg(readFileSync(rutaSvg, "utf8")) : undefined;
  const errores = validateMap(def, svgIds);
  const conSvg = svgIds ? ` (con ${svgIds.length} <path> del SVG)` : "";
  if (errores.length === 0) {
    console.log(`OK    ${basename(archivo)}: ${def.territories.length} territorios${conSvg}`);
  } else {
    fallos++;
    console.error(`ERROR ${basename(archivo)}${conSvg}:`);
    for (const e of errores) console.error(`  - ${e}`);
  }
}

if (fallos > 0) {
  console.error(`${fallos} mapa(s) con errores.`);
  process.exit(1);
}
