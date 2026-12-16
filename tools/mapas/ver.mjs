// Captura de un mapa generado para revisarlo a ojo. Uso: node ver.mjs <id> <salida.png> [ancho]
import { chromium } from "playwright-core";
import fs from "node:fs";
const [id, salida, ancho = "1400"] = process.argv.slice(2);
const svg = fs.readFileSync(new URL(`../../assets/mapas/${id}.svg`, import.meta.url), "utf8");
const d = JSON.parse(fs.readFileSync(new URL(`../../assets/mapas/${id}.datos.json`, import.meta.url), "utf8"));
const alto = Math.round((Number(ancho) * d.height) / d.width);
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: Number(ancho), height: alto } });
await p.setContent(`<style>*{margin:0}svg{width:100vw;height:100vh;display:block}</style>${svg}`);
await p.screenshot({ path: salida });
await b.close();
