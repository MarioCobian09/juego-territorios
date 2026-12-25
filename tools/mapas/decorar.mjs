// Océanos en el agua y relieve sobre la tierra para los mapas ya generados (ADR-0041 y ADR-0045).
// Uso: node decorar.mjs [id…]   (sin ids: todos)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { colocarOceanos } from "./oceanos.mjs";
import { pintarRelieve } from "./relieve.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "../../assets/mapas");
/** Los que también se dibujan como mapa antiguo, en tinta (Reinos, ADR-0047). */
const ANTIGUOS = new Set(["europa"]);

export async function decorar(mapa) {
  const archivo = path.join(dir, `${mapa}.svg`);
  const def = await import(pathToFileURL(path.join(here, `${mapa}.def.mjs`)).href);
  const svg = colocarOceanos(fs.readFileSync(archivo, "utf8"))
    // El relieve en vectores de antes ya no se usa.
    .replace(/<g id="relieve"[\s\S]*?<!--\/relieve-->\n?/, "");
  fs.writeFileSync(archivo, svg);
  const terreno = path.join(dir, "relieve", `${mapa}.webp`);
  fs.mkdirSync(path.dirname(terreno), { recursive: true });
  await pintarRelieve(svg, def, mapa, terreno);
  if (ANTIGUOS.has(mapa))
    await pintarRelieve(svg, def, mapa, path.join(dir, "relieve", `${mapa}-tinta.webp`), true);
  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  console.log(`${mapa}: ${kb(Buffer.byteLength(svg))}, terreno ${kb(fs.statSync(terreno).size)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2);
  const todos = fs.readdirSync(dir).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));
  for (const id of ids.length ? ids : todos) await decorar(id);
}
