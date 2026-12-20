// Océanos en el agua y relieve sobre la tierra para los mapas ya generados (ADR-0041).
// Uso: node decorar.mjs [id…]   (sin ids: todos)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { colocarOceanos } from "./oceanos.mjs";
import { ponerRelieve } from "./relieve.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "../../assets/mapas");

export async function decorar(mapa) {
  const archivo = path.join(dir, `${mapa}.svg`);
  const def = await import(pathToFileURL(path.join(here, `${mapa}.def.mjs`)).href);
  const svg = ponerRelieve(colocarOceanos(fs.readFileSync(archivo, "utf8")), def, mapa);
  fs.writeFileSync(archivo, svg);
  console.log(`${mapa}: ${(Buffer.byteLength(svg) / 1024).toFixed(0)} KB`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2);
  const todos = fs.readdirSync(dir).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4));
  for (const id of ids.length ? ids : todos) await decorar(id);
}
