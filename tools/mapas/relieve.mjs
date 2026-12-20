// Curvas de nivel y sombra suave sobre la tierra, recortadas a los territorios (ADR-0041).
// Son vectores translúcidos en blanco y negro: se ve el color de quien tiene cada territorio.
import { geoNaturalEarth1 } from "d3-geo";
import { CORDILLERAS } from "./cordilleras.mjs";
import { enTierra, territorios } from "./svg.mjs";

const PASO = 4;
const NIVELES = [0.2, 0.42, 0.66];
const INVENTADOS = new Set(["archipielago", "corona", "pangea"]);

/** Ruido suave y repetible en [0, 1]. */
function ruido(semilla) {
  const azar = (i, j) => {
    let h = (i * 374761393 + j * 668265263 + semilla * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const curva = (t) => t * t * (3 - 2 * t);
  return (x, y, escala) => {
    const gx = x / escala;
    const gy = y / escala;
    const i = Math.floor(gx);
    const j = Math.floor(gy);
    const u = curva(gx - i);
    const v = curva(gy - j);
    const a = azar(i, j) + (azar(i + 1, j) - azar(i, j)) * u;
    const b = azar(i, j + 1) + (azar(i + 1, j + 1) - azar(i, j + 1)) * u;
    return a + (b - a) * v;
  };
}

/** La proyección del mapa, deducida de dónde quedaron sus placas de bono. */
function proyeccion(svg, def) {
  const proj = (def.proyeccion?.() ?? geoNaturalEarth1()).scale(1).translate([0, 0]);
  const pares = [...svg.matchAll(/<g data-continente="([^"]+)" transform="translate\(([\d.-]+),([\d.-]+)\)">/g)]
    .filter((m) => def.bonusBadges[m[1]])
    .map((m) => [proj(def.bonusBadges[m[1]]), [Number(m[2]), Number(m[3])]]);
  const media = (f) => pares.reduce((a, p) => a + f(p), 0) / pares.length;
  const px = media((p) => p[0][0]);
  const py = media((p) => p[0][1]);
  const x = media((p) => p[1][0]);
  const y = media((p) => p[1][1]);
  const k =
    pares.reduce((a, [p, q]) => a + (p[0] - px) * (q[0] - x) + (p[1] - py) * (q[1] - y), 0) /
    pares.reduce((a, [p]) => a + (p[0] - px) ** 2 + (p[1] - py) ** 2, 0);
  return (lonlat) => {
    const p = proj(lonlat);
    return p ? [x + (p[0] - px) * k, y + (p[1] - py) * k] : null;
  };
}

/** Sierras en coordenadas del dibujo: las de verdad, o unas inventadas entre territorios. */
function sierras(svg, def, mapa, tierra, semilla) {
  if (!INVENTADOS.has(mapa)) {
    const P = proyeccion(svg, def);
    return CORDILLERAS.map((c) => {
      const linea = c.linea.map(P).filter(Boolean);
      const [ax, ay] = P(c.linea[0]);
      const [bx, by] = P([c.linea[0][0], c.linea[0][1] + c.ancho]);
      return { alto: c.alto, ancho: Math.max(7, Math.hypot(bx - ax, by - ay) * 1.15), linea };
    });
  }
  const r = ruido(semilla + 7);
  const centros = territorios(svg).map((t) => {
    const a = t.anillos.reduce((m, n) => (n.length > m.length ? n : m));
    return [a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length];
  });
  return centros
    .filter((_, i) => i % 4 === 0)
    .map(([x, y], i) => {
      const giro = r(i, 0, 1) * Math.PI;
      const largo = 45 + r(i, 1, 1) * 55;
      const dx = (Math.cos(giro) * largo) / 2;
      const dy = (Math.sin(giro) * largo) / 2;
      return {
        alto: 0.55 + r(i, 2, 1) * 0.45,
        ancho: 17,
        linea: [[x - dx, y - dy], [x + dy * 0.25, y - dx * 0.25], [x + dx, y + dy]],
      };
    })
}

const distancia = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};

/** Curvas cerradas de una rejilla a una altura (cuadrados en marcha). */
function curvas(rejilla, nx, ny, nivel) {
  const tramos = new Map();
  const punto = (clave, x, y) => ({ clave, x, y });
  const h = (i, j) => rejilla[j * nx + i] - nivel;
  const corte = (i, j, k, l) => {
    const a = h(i, j);
    const b = h(k, l);
    const t = a / (a - b);
    return punto(`${i},${j},${k},${l}`, (i + (k - i) * t) * PASO, (j + (l - j) * t) * PASO);
  };
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const lados = [];
      const esquinas = [h(i, j) > 0, h(i + 1, j) > 0, h(i + 1, j + 1) > 0, h(i, j + 1) > 0];
      if (esquinas[0] !== esquinas[1]) lados.push(corte(i, j, i + 1, j));
      if (esquinas[1] !== esquinas[2]) lados.push(corte(i + 1, j, i + 1, j + 1));
      if (esquinas[3] !== esquinas[2]) lados.push(corte(i, j + 1, i + 1, j + 1));
      if (esquinas[0] !== esquinas[3]) lados.push(corte(i, j, i, j + 1));
      for (let n = 0; n + 1 < lados.length; n += 2) {
        const [a, b] = [lados[n], lados[n + 1]];
        if (!tramos.has(a.clave)) tramos.set(a.clave, []);
        if (!tramos.has(b.clave)) tramos.set(b.clave, []);
        tramos.get(a.clave).push(b);
        tramos.get(b.clave).push(a);
      }
    }
  }
  const vistos = new Set();
  const bucles = [];
  for (const inicio of tramos.keys()) {
    if (vistos.has(inicio)) continue;
    const bucle = [];
    let clave = inicio;
    while (clave && !vistos.has(clave)) {
      vistos.add(clave);
      const sig = tramos.get(clave).find((p) => !vistos.has(p.clave));
      if (!sig) break;
      bucle.push([sig.x, sig.y]);
      clave = sig.clave;
    }
    if (bucle.length > 14) bucles.push(bucle); // las motas sueltas ensucian
  }
  return bucles;
}

/** Un punto de cada dos, unidos con curvas: pocas cifras y contornos suaves. */
function trazo(bucle) {
  const p = bucle.filter((_, i) => i % 3 === 0);
  if (p.length < 3) return "";
  const n = (v) => Math.round(v);
  const medio = (a, b) => `${n((a[0] + b[0]) / 2)},${n((a[1] + b[1]) / 2)}`;
  let d = `M${medio(p[p.length - 1], p[0])}`;
  p.forEach((q, i) => {
    d += `Q${n(q[0])},${n(q[1])} ${medio(q, p[(i + 1) % p.length])}`;
  });
  return d + "Z";
}

export function ponerRelieve(svg, def, mapa) {
  const sinEl = svg.replace(/<g id="relieve"[\s\S]*?<!--\/relieve-->\n?/, "");
  const [, , W, H] = /viewBox="([^"]+)"/.exec(sinEl)[1].split(" ").map(Number);
  const tierra = territorios(sinEl);
  const todos = tierra.flatMap((t) => t.anillos);
  const semilla = [...mapa].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  const r = ruido(semilla);
  const nx = Math.ceil(W / PASO) + 1;
  const ny = Math.ceil(H / PASO) + 1;
  const altura = new Float32Array(nx * ny);
  for (const s of sierras(sinEl, def, mapa, todos, semilla)) {
    const xs = s.linea.map((p) => p[0]);
    const ys = s.linea.map((p) => p[1]);
    const radio = s.ancho * 2.5;
    const i0 = Math.max(1, Math.floor((Math.min(...xs) - radio) / PASO));
    const i1 = Math.min(nx - 2, Math.ceil((Math.max(...xs) + radio) / PASO));
    const j0 = Math.max(1, Math.floor((Math.min(...ys) - radio) / PASO));
    const j1 = Math.min(ny - 2, Math.ceil((Math.max(...ys) + radio) / PASO));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        // El ruido tuerce y adelgaza la sierra para que no parezca un tubo.
        const x = i * PASO + (r(i * PASO, j * PASO, 23) - 0.5) * s.ancho * 1.3;
        const y = j * PASO + (r(j * PASO, i * PASO, 29) - 0.5) * s.ancho * 1.3;
        let d = Infinity;
        for (let n = 0; n + 1 < s.linea.length; n++)
          d = Math.min(d, distancia(x, y, s.linea[n], s.linea[n + 1]));
        const v = s.alto * Math.exp(-((d / s.ancho) ** 2)) * (0.55 + 0.9 * r(i * PASO, j * PASO, 13));
        const c = j * nx + i;
        if (v > altura[c]) altura[c] = v;
      }
    }
  }
  // Lomas sueltas y bajas para el resto de la tierra.
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const loma = (r(i * PASO, j * PASO, 46) - 0.66) * 0.9;
      const c = j * nx + i;
      if (loma > altura[c]) altura[c] = loma;
    }
  const d = NIVELES.map((nivel) => curvas(altura, nx, ny, nivel).map(trazo).join(""));
  const id = `rel-${mapa}`;
  const capas = d
    .map((camino, n) =>
      camino
        ? `<path id="${id}-${n}" d="${camino}" fill="none"/>` +
          `<use href="#${id}-${n}" transform="translate(3 4)" fill="#000" fill-opacity="0.09"/>` +
          `<use href="#${id}-${n}" transform="translate(-1 -1.5)" fill="#fff" fill-opacity="0.07"/>` +
          `<use href="#${id}-${n}" fill="none" stroke="#000" stroke-opacity="0.22" stroke-width="0.9"/>`
        : "",
    )
    .join("\n");
  const grupo =
    `<g id="relieve" pointer-events="none" fill-rule="evenodd" clip-path="url(#${id})">` +
    `<clipPath id="${id}"><path d="${tierra.map((t) => t.d).join("")}"/></clipPath>\n` +
    // Los <use> heredan el relleno: el camino original no pinta nada por sí solo.
    `<defs>${d.map((c, n) => (c ? `<path id="${id}-${n}" d="${c}"/>` : "")).join("")}</defs>\n` +
    capas.replace(/<path id="[^"]+" d="[^"]+" fill="none"\/>/g, "") +
    `</g><!--/relieve-->\n`;
  return sinEl.replace('<g id="continentes"', () => `${grupo}<g id="continentes"`);
}
