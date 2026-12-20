// Coloca los nombres de los océanos donde caben enteros sobre el agua (ADR-0041).
// Uso desde `decorar.mjs` (y al final de `generar.mjs`).
import { anillosDeTierra, cajasOcupadas, cortaAnillos } from "./svg.mjs";

/** Ancho aproximado de un rótulo en mayúsculas cursivas (letra + separación). */
const ancho = (texto, letra, sep) => texto.length * (letra * 0.64 + sep);
const FORMATOS = [
  { letra: 19, sep: 7, lineas: 1 },
  { letra: 19, sep: 5, lineas: 2 },
  { letra: 16, sep: 3, lineas: 1 },
  { letra: 15, sep: 3, lineas: 2 },
  { letra: 12, sep: 2, lineas: 2 },
];
const AIRE = 6;

function partes(nombre, lineas) {
  const p = nombre.split(" ");
  if (lineas === 1 || p.length < 2) return [nombre];
  const m = Math.ceil(p.length / 2);
  return [p.slice(0, m).join(" "), p.slice(m).join(" ")];
}

/** Caja que ocupa el rótulo centrado en (x, y), siendo `y` la línea base del primer renglón. */
export function cajaRotulo(x, y, trozos, letra, sep) {
  const w = Math.max(...trozos.map((t) => ancho(t, letra, sep)));
  return [x - w / 2, y - letra * 0.8, x + w / 2, y + letra * 0.25 + (trozos.length - 1) * (letra + 4)];
}

const pisa = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export function colocarOceanos(svg) {
  const capa = /<g id="oceanos"([^>]*)>([\s\S]*?)<\/g>/.exec(svg);
  if (!capa) return svg;
  const [, atributos, dentro] = capa;
  const rotulos = [...dentro.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)"[^>]*>([\s\S]*?)<\/text>/g)].map(
    (m) => ({
      x: Number(m[1]),
      y: Number(m[2]),
      nombre: m[3].replace(/<\/tspan><tspan[^>]*>/g, " ").replace(/<[^>]+>/g, ""),
    }),
  );
  const [, , W, H] = /viewBox="([^"]+)"/.exec(svg)[1].split(" ").map(Number);
  const tierra = anillosDeTierra(svg);
  const ocupadas = cajasOcupadas(svg);
  const nuevos = [];
  for (const r of rotulos) {
    let mejor = null;
    for (const f of FORMATOS) {
      const trozos = partes(r.nombre, f.lineas);
      for (let y = 24; y < H - 12; y += 8) {
        for (let x = 20; x < W - 20; x += 8) {
          const d = Math.hypot(x - r.x, y - r.y);
          if (mejor && d >= mejor.d) continue;
          const c = cajaRotulo(x, y, trozos, f.letra, f.sep);
          const caja = [c[0] - AIRE, c[1] - AIRE, c[2] + AIRE, c[3] + AIRE];
          if (caja[0] < 4 || caja[2] > W - 4 || caja[1] < 4 || caja[3] > H - 4) continue;
          if (ocupadas.some((o) => pisa(o, caja)) || cortaAnillos(caja, tierra)) continue;
          mejor = { d, x, y, f, trozos, caja };
        }
      }
      // Se prefiere el formato grande aunque quede algo más lejos.
      if (mejor && mejor.d < 260) break;
    }
    if (!mejor) continue; // sin hueco en todo el mapa: ese nombre no se muestra
    ocupadas.push(mejor.caja);
    const { x, y, f, trozos } = mejor;
    const estilo = f.letra === 19 && f.sep === 7 ? "" : ` font-size="${f.letra}" letter-spacing="${f.sep}"`;
    const texto =
      trozos.length === 1
        ? trozos[0]
        : trozos.map((t, i) => `<tspan x="${x}" dy="${i ? f.letra + 4 : 0}">${t}</tspan>`).join("");
    nuevos.push(`<text x="${x}" y="${y}"${estilo}>${texto}</text>`);
  }
  return svg.replace(capa[0], () => `<g id="oceanos"${atributos}>\n${nuevos.join("\n")}\n</g>`);
}
