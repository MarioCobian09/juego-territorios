// Genera el SVG de un mapa a partir de datos de Natural Earth (world-atlas).
// Uso: node generar.mjs mundo  →  assets/mapas/<id>.svg
// Spec: SPEC-MAP-001 §2.2 · Decisiones: ADR-0018 (generación), ADR-0019 (estilo)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { feature, merge } from "topojson-client";
import { topology } from "topojson-server";
import { presimplify, simplify } from "topojson-simplify";
import { geoNaturalEarth1, geoGraticule10 } from "d3-geo";
import pc from "polygon-clipping";

const here = path.dirname(fileURLToPath(import.meta.url));
const mapId = process.argv[2] ?? "mundo";
const def = await import(`./${mapId}.def.mjs`);
const outDir = path.resolve(here, "../../assets/mapas");

// ---------- Geometría de los países ----------
const topo = JSON.parse(fs.readFileSync(path.join(here, "node_modules/world-atlas/countries-50m.json"), "utf8"));
const countries = new Map(feature(topo, topo.objects.countries).features.map((f) => [f.properties.name, f.geometry]));
const asMulti = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
// Las cajas se muestrean cada PASO_CAJA° en cada lado: un meridiano o paralelo recto en lon/lat se proyecta como curva, y dos
// territorios que comparten una línea de corte (con distinta extensión) deben recortarla con los MISMOS puntos para que las
// fronteras coincidan exactamente.
const PASO_CAJA = 0.5;
const lineaCaja = (a, b) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / PASO_CAJA)); return Array.from({ length: n }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
const box = ([x0, y0, x1, y1]) => {
  // los puntos intermedios caen en múltiplos de PASO_CAJA (alineados entre cajas distintas)
  const ticks = (u, v) => { const s = Math.sign(v - u), out = []; for (let t = Math.ceil(Math.min(u, v) / PASO_CAJA) * PASO_CAJA; t < Math.max(u, v) - 1e-9; t += PASO_CAJA) if (t > Math.min(u, v) + 1e-9) out.push(t); return s < 0 ? out.reverse() : out; };
  const r = [[x0, y0], ...ticks(x0, x1).map((x) => [x, y0]), [x1, y0], ...ticks(y0, y1).map((y) => [x1, y]), [x1, y1], ...ticks(x1, x0).map((x) => [x, y1]), [x0, y1], ...ticks(y1, y0).map((y) => [x0, y]), [x0, y0]];
  return [[r]];
};
// Países cuyos anillos cruzan el antimeridiano (Rusia, Fiyi): un salto de longitud > 180°
// haría que el recorte creara franjas finísimas de lado a lado del mapa. Se lleva el anillo
// a 0..360°, se corta en 180° y la parte oriental vuelve a −180..−170°.
function cortarAntimeridiano(m) {
  const salta = (r) => r.some((p, i) => i && Math.abs(p[0] - r[i - 1][0]) > 180);
  if (!m.some((poly) => poly.some(salta))) return m;
  const norm = m.map((poly) => poly.map((r) => (salta(r) ? r.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : r)));
  const oeste = pc.intersection(norm, box([-180, -90, 180, 90]));
  const este = pc.intersection(norm, box([180, -90, 360, 90])).map((poly) => poly.map((r) => r.map(([x, y]) => [x - 360, y])));
  return pc.union(oeste, este);
}

const geo = {};
for (const t of def.territories) {
  const parts = [];
  for (const s of t.src) {
    const g = countries.get(s.c);
    if (!g) throw new Error(`País no encontrado: "${s.c}" (territorio ${t.id})`);
    let m = cortarAntimeridiano(asMulti(g));
    if (s.box) m = pc.intersection(m, box(s.box));
    if (s.minus) m = pc.difference(m, box(s.minus));
    if (m.length) parts.push(m);
  }
  if (!parts.length) throw new Error(`Territorio vacío: ${t.id}`);
  geo[t.id] = parts.length === 1 ? parts[0] : pc.union(...parts);
}

// ---------- Proyección ----------
const W = 1600, MARGIN = 28;
const proj = geoNaturalEarth1().scale(1).translate([0, 0]);
let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
for (const m of Object.values(geo)) for (const poly of m) for (const [x, y] of poly[0]) {
  const [px, py] = proj([x, y]);
  bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px); by0 = Math.min(by0, py); by1 = Math.max(by1, py);
}
// Espacio extra: arriba para el océano Ártico, abajo para el Austral.
const padTop = 0.06 * (by1 - by0), padBottom = 0.12 * (by1 - by0);
by0 -= padTop; by1 += padBottom;
const k = (W - 2 * MARGIN) / (bx1 - bx0);
const H = Math.round((by1 - by0) * k + 2 * MARGIN);
const P = (lonlat) => { const [px, py] = proj(lonlat); return [MARGIN + (px - bx0) * k, MARGIN + (py - by0) * k]; };
const r1 = (v) => Math.round(v * 10) / 10;

function ringArea(r) { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return a / 2; }
function ringCentroid(r) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < r.length - 1; i++) { const f = r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; a += f; cx += (r[i][0] + r[i + 1][0]) * f; cy += (r[i][1] + r[i + 1][1]) * f; }
  return [cx / (3 * a), cy / (3 * a)];
}
const r05 = (v) => Math.round(v * 20) / 20;
// Proyecta un anillo y redondea a 0,05 px: los puntos compartidos entre vecinos quedan idénticos.
function projectRing(ring) {
  const out = [];
  for (const p of ring) {
    const q = P(p).map(r05);
    const last = out[out.length - 1];
    if (!last || q[0] !== last[0] || q[1] !== last[1]) out.push(q);
  }
  if (out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) out.push(out[0]);
  return out;
}

// ---------- Simplificación que respeta la topología ----------
// Se descartan islotes < 100 px² (cada territorio conserva su polígono mayor), se construye una
// topología con arcos compartidos y se simplifica por área: las fronteras vecinas siguen idénticas.
const AREA_MIN = 112, MIN_WEIGHT = 15;
const originales = {}; // anillo exterior mayor sin simplificar (respaldo si un territorio quedara vacío)
const entrada = { type: "FeatureCollection", features: [] };
let dropped = 0;
const proyectados = {};
const rejillaVec = new Map(); // rejilla de 2 px con los vértices de cada territorio (para saber quién comparte frontera)
const celdaVec = ([x, y]) => Math.floor(x / 2) + "," + Math.floor(y / 2);
for (const [id, m] of Object.entries(geo)) {
  proyectados[id] = m.map((poly) => poly.map(projectRing).filter((r) => r.length >= 4)).filter((rings) => rings.length)
    .map((rings) => ({ rings, area: Math.abs(ringArea(rings[0])) }));
  for (const p of proyectados[id]) for (const r of p.rings) for (const q of r) { const c = celdaVec(q); (rejillaVec.get(c) ?? rejillaVec.set(c, []).get(c)).push([q[0], q[1], id]); }
}
// Un polígono comparte frontera si algún vértice suyo está a ≤ 1 px de un vértice de OTRO territorio (Jutlandia, Tracia):
// no es una isla y se conserva aunque mida < AREA_MIN.
const tocaVecino = (id, p) => p.rings[0].some(([x, y]) => {
  const cx = Math.floor(x / 2), cy = Math.floor(y / 2);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of rejillaVec.get((cx + i) + "," + (cy + j)) ?? []) {
    if (q[2] !== id && Math.abs(q[0] - x) <= 1 && Math.abs(q[1] - y) <= 1) return true;
  }
  return false;
});
for (const [id] of Object.entries(geo)) {
  const polys = proyectados[id];
  if (!polys.length) throw new Error(`Territorio sin anillos válidos: ${id}`);
  polys.sort((a, b) => b.area - a.area);
  originales[id] = polys[0].rings[0];
  const keep = polys.filter((p, i) => i === 0 || p.area >= AREA_MIN || tocaVecino(id, p));
  dropped += polys.length - keep.length;
  entrada.features.push({ type: "Feature", id, properties: {}, geometry: { type: "MultiPolygon", coordinates: keep.map((p) => p.rings) } });
}
// Limpieza GLOBAL antes de la topología: todas las decisiones se toman sobre el conjunto de vértices de todos los territorios,
// de modo que los dos lados de una frontera reciben exactamente los mismos puntos. Se repite SOLDAR_VUELTAS veces:
//  1) vértices a < SOLDAR_SNAP px (de cualquier territorio) se funden en uno solo;
//  2) un vértice que cae sobre el segmento de OTRO territorio (unión en T, por los recortes de caja) se inserta en ese segmento;
// Pares de territorios con frontera terrestre (enlaces sin ruta de mar): solo entre ellos se sueldan/proyectan los vértices;
// un estrecho entre territorios sin enlace terrestre nunca se cierra.
const vecinosTierra = new Set(def.links.filter(([, , o]) => !o?.sea).flatMap(([a, b]) => [a + "|" + b, b + "|" + a]));
const sonVecinos = (a, b) => a === b || vecinosTierra.has(a + "|" + b);
const SOLDAR_SNAP = 0.6, SOLDAR_T = 0.25, SOLDAR_VUELTAS = 3, ANGULO_ESPINA = 20;
{
  const anillos = [];
  for (const f of entrada.features) for (const poly of f.geometry.coordinates) poly.forEach((r, ri) => anillos.push({ id: f.id, r, poly, ri }));
  const kxy = (p) => p[0] + "," + p[1];
  const angulo = (a, b, c) => {
    const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    return lu && lv ? (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) * 180) / Math.PI : 0;
  };
  for (let vuelta = 0; vuelta < SOLDAR_VUELTAS; vuelta++) {
    // 1) fundir vértices cercanos (unión-búsqueda sobre una rejilla)
    const pts = new Map(); // clave → punto
    const own = new Map();
    for (const { id, r } of anillos) for (const p of r) { if (!pts.has(kxy(p))) pts.set(kxy(p), [p[0], p[1]]); (own.get(kxy(p)) ?? own.set(kxy(p), new Set()).get(kxy(p))).add(id); }
    const compat = (p, q) => { for (const x of own.get(kxy(p))) for (const y of own.get(kxy(q))) if (sonVecinos(x, y)) return true; return false; };
    const lista = [...pts.values()], padre = lista.map((_, i) => i), idx = new Map(lista.map((p, i) => [kxy(p), i]));
    const raiz = (i) => { while (padre[i] !== i) { padre[i] = padre[padre[i]]; i = padre[i]; } return i; };
    const rej = new Map();
    lista.forEach((p, i) => { const k = Math.floor(p[0]) + "," + Math.floor(p[1]); (rej.get(k) ?? rej.set(k, []).get(k)).push(i); });
    lista.forEach((p, i) => {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const j of rej.get((Math.floor(p[0]) + dx) + "," + (Math.floor(p[1]) + dy)) ?? []) {
        if (j > i && Math.hypot(lista[j][0] - p[0], lista[j][1] - p[1]) < SOLDAR_SNAP && compat(p, lista[j])) padre[raiz(j)] = raiz(i);
      }
    });
    const canon = (p) => lista[raiz(idx.get(kxy(p)))];
    for (const A of anillos) {
      const n = [];
      for (const p of A.r.slice(0, -1)) { const c = canon(p); if (!n.length || kxy(n[n.length - 1]) !== kxy(c)) n.push([c[0], c[1]]); }
      while (n.length > 1 && kxy(n[0]) === kxy(n[n.length - 1])) n.pop();
      A.r.length = 0; A.r.push(...n, n[0] ?? [0, 0]);
    }
    // 2) un vértice a < SOLDAR_T px del borde de OTRO territorio se proyecta sobre él (y el punto se inserta en ese borde)
    const segs = [], rejS = new Map(), celda = 4;
    anillos.forEach((A, ai) => { for (let i = 0; i < A.r.length - 1; i++) {
      const k = segs.push({ id: A.id, ai, i }) - 1, p = A.r[i], q = A.r[i + 1];
      for (let x = Math.floor((Math.min(p[0], q[0]) - SOLDAR_T) / celda); x <= Math.floor((Math.max(p[0], q[0]) + SOLDAR_T) / celda); x++)
        for (let y = Math.floor((Math.min(p[1], q[1]) - SOLDAR_T) / celda); y <= Math.floor((Math.max(p[1], q[1]) + SOLDAR_T) / celda); y++) (rejS.get(x + "," + y) ?? rejS.set(x + "," + y, []).get(x + "," + y)).push(k);
    } });
    const mover = new Map(), ins = new Map(); // mover: "id|x,y" → destino; ins: "ai|i" → puntos a insertar
    const hecho = new Set();
    for (const { id, r } of anillos) for (const p of r) {
      const kp = id + "|" + kxy(p);
      if (hecho.has(kp)) continue; hecho.add(kp);
      let mejor = null;
      for (const k of rejS.get(Math.floor(p[0] / celda) + "," + Math.floor(p[1] / celda)) ?? []) {
        const sg = segs[k];
        if (!sonVecinos(id, sg.id) || sg.id === id) continue;
        const A = anillos[sg.ai].r, a = A[sg.i], b = A[sg.i + 1];
        const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
        const q = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < SOLDAR_T && (!mejor || d < mejor.d)) mejor = { d, t, q, sg, a, b };
      }
      if (!mejor || mejor.d < 0.01) continue;
      let dest;
      if (mejor.t <= 0) dest = mejor.a; else if (mejor.t >= 1) dest = mejor.b;
      else { dest = [r05(mejor.q[0]), r05(mejor.q[1])]; const kk = mejor.sg.ai + "|" + mejor.sg.i, l = ins.get(kk) ?? ins.set(kk, []).get(kk); if (!l.some((e) => kxy(e.p) === kxy(dest))) l.push({ t: mejor.t, p: dest }); }
      mover.set(kp, dest);
    }
    if (!mover.size) break;
    for (const A of anillos) { for (let i = 0; i < A.r.length; i++) { const d = mover.get(A.id + "|" + kxy(A.r[i])); if (d) A.r[i] = [d[0], d[1]]; } A.r[A.r.length - 1] = A.r[0]; }
    const porAnillo = new Map();
    for (const [kk, l] of ins) { const [ai, i] = kk.split("|").map(Number); (porAnillo.get(ai) ?? porAnillo.set(ai, []).get(ai)).push([i, l]); }
    for (const [ai, items] of porAnillo) { items.sort((x, y) => y[0] - x[0]); for (const [i, l] of items) { l.sort((x, y) => x.t - y.t); const R = anillos[ai].r; const nuevos = l.map((e) => [e.p[0], e.p[1]]).filter((p) => kxy(p) !== kxy(R[i]) && kxy(p) !== kxy(R[i + 1])); R.splice(i + 1, 0, ...nuevos); } }
  }
  // 3) limpieza de cada anillo (espinas, casi duplicados, pellizcos) tocando SOLO vértices de un único territorio: los compartidos
  //    no se mueven ni se quitan, así las fronteras siguen idénticas por los dos lados.
  {
    const dueños = new Map();
    for (const { id, r } of anillos) for (const p of r) (dueños.get(kxy(p)) ?? dueños.set(kxy(p), new Set()).get(kxy(p))).add(id);
    const propio = (p) => dueños.get(kxy(p)).size === 1;
    const dps = ([x, y], [x1, y1], [x2, y2]) => {
      const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2)) : 0;
      return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
    };
    for (const A of anillos) {
      const p = A.r.slice(0, -1);
      for (let cambio = true; cambio && p.length > 4;) {
        cambio = false;
        for (let i = 0; i < p.length && p.length > 4;) {
          const N = p.length, a = p[(i + N - 1) % N], b = p[i], c = p[(i + 1) % N];
          let malo = false;
          if (propio(b)) {
            const lu = Math.hypot(a[0] - b[0], a[1] - b[1]), lv = Math.hypot(c[0] - b[0], c[1] - b[1]);
            malo = lu < 0.6 || lv < 0.6 || angulo(a, b, c) < ANGULO_ESPINA;
            for (let j = 0; j < N && !malo; j++) { if (j === i || (j + 1) % N === i) continue; malo = dps(b, p[j], p[(j + 1) % N]) < 0.3; }
          }
          if (malo) { p.splice(i, 1); cambio = true; } else i++;
        }
      }
      A.r.length = 0; A.r.push(...p, p[0]);
    }
  }
  // anillos degenerados fuera
  for (const f of entrada.features) {
    f.geometry.coordinates = f.geometry.coordinates.map((poly) => poly.filter((r, i) => r.length >= 4 && (i === 0 ? Math.abs(ringArea(r)) > 0.5 : Math.abs(ringArea(r)) > 0.5))).filter((poly) => poly.length);
    if (!f.geometry.coordinates.length) throw new Error("Territorio vacío tras la limpieza: " + f.id);
  }
}
const topoSimp = simplify(presimplify(topology({ territorios: entrada })), MIN_WEIGHT);
// Suavizado leve (una iteración de Chaikin, corte 0,25) sobre los arcos ya simplificados.
// Los extremos de cada arco (uniones entre territorios) quedan fijos; los arcos cerrados sin unión (islas) se suavizan enteros.
// Como los arcos son compartidos, las fronteras vecinas siguen idénticas.
if (topoSimp.transform) throw new Error('La topología tiene transform: el suavizado espera coordenadas absolutas');
const conteoExtremos = new Map();
for (const a of topoSimp.arcs) if (a.length) for (const p of [a[0], a[a.length - 1]]) { const c = p[0] + ',' + p[1]; conteoExtremos.set(c, (conteoExtremos.get(c) ?? 0) + 1); }
function chaikin(arc) {
  const pts = arc.map((p) => [p[0], p[1]]);
  const n = pts.length;
  if (n < 3) return pts;
  const q = (a, b) => [0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]; // cerca de a
  const r = (a, b) => [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]; // cerca de b
  const cerrado = pts[0][0] === pts[n - 1][0] && pts[0][1] === pts[n - 1][1];
  const libre = cerrado && conteoExtremos.get(pts[0][0] + ',' + pts[0][1]) <= 2; // isla: todo el anillo se suaviza
  const m = libre ? n - 1 : n; // en un anillo cerrado el último punto repite el primero
  const out = [];
  for (let i = 0; i < m; i++) {
    const prev = i > 0 ? pts[i - 1] : pts[m - 1], sig = pts[i + 1 < n ? i + 1 : 1];
    if (!libre && (i === 0 || i === n - 1)) out.push(pts[i]); // extremos de arco (uniones): fijos
    else out.push(r(prev, pts[i]), q(pts[i], sig));
  }
  if (libre) out.push(out[0]);
  return out;
}
topoSimp.arcs = topoSimp.arcs.map(chaikin);

// Limpieza de geometría degenerada (zonas donde la costa cruza una línea de corte), SOBRE LOS ARCOS: así los dos lados de una
// frontera usan exactamente los mismos puntos. Los extremos de cada arco quedan fijos. Se quitan, de forma iterativa, los
// vértices interiores que forman una espina (ángulo < ANGULO_ESPINA°), que casi repiten a un vecino (< DIST_MIN px) o que
// quedan a < 0,3 px de un segmento no adyacente (pellizco).
const DIST_MIN = 0.6;
const esArcoCerrado = (p) => p.length > 3 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1] && (conteoExtremos.get(p[0][0] + ',' + p[0][1]) ?? 0) <= 2;
function limpiarArco(arc) {
  const cerrado = esArcoCerrado(arc);
  const p = (cerrado ? arc.slice(0, -1) : arc).map((q) => [q[0], q[1]]);
  const n0 = () => p.length, minimo = cerrado ? 3 : 2;
  const dps = ([x, y], [x1, y1], [x2, y2]) => {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2)) : 0;
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
  };
  for (let cambio = true; cambio && p.length > minimo + 1;) {
    cambio = false;
    for (let i = cerrado ? 0 : 1; i < (cerrado ? p.length : p.length - 1) && p.length > minimo + 1;) {
      const N = p.length, a = p[(i + N - 1) % N], b = p[i], c = p[(i + 1) % N];
      const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      const ang = lu && lv ? (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) * 180) / Math.PI : 0;
      let malo = lu < DIST_MIN || lv < DIST_MIN || ang < ANGULO_ESPINA;
      if (!malo) {
        const nseg = cerrado ? N : N - 1;
        for (let j = 0; j < nseg && !malo; j++) {
          if (j === i || (j + 1) % N === i) continue;
          malo = dps(b, p[j], p[(j + 1) % N]) < 0.3;
        }
      }
      if (malo) { p.splice(i, 1); cambio = true; } else i++;
    }
  }
  return cerrado ? [...p, p[0]] : p;
}
topoSimp.arcs = topoSimp.arcs.map(limpiarArco);

// ---------- Costas más gruesas ----------
// Un arco que usa un solo territorio es costa; uno compartido es frontera y no se toca. Los puntos de la costa se desplazan
// D_COSTA px hacia el mar con normales promediadas (con tope de pico). En arcos abiertos el desplazamiento crece de 0 en los
// extremos (uniones con fronteras) a D_COSTA en AFLOJE px de recorrido; los arcos cerrados (islas) se desplazan completos.
const D_COSTA = 1.2, AFLOJE = 6, TOPE_PICO = 1.6;
const usoArcos = new Map(); // arco → [{ terr, rev, sgn, hueco }]
{
  const arcos = topoSimp.arcs;
  const uso = usoArcos;
  const coordsArco = (i) => (i >= 0 ? arcos[i] : arcos[~i].slice().reverse());
  for (const g of topoSimp.objects.territorios.geometries) {
    const polys = g.type === "Polygon" ? [g.arcs] : g.arcs;
    for (const poly of polys) poly.forEach((ring, ri) => {
      const sgn = Math.sign(ringArea(ring.flatMap(coordsArco)));
      for (const idx of ring) { const k = idx >= 0 ? idx : ~idx; (uso.get(k) ?? uso.set(k, []).get(k)).push({ terr: g.id, rev: idx < 0, sgn, hueco: ri > 0 }); }
    });
  }
  // Rejilla con los segmentos de todos los arcos (y sus territorios) para no cerrar estrechos al engrosar.
  const MIN_ESTRECHO = 1.8, CE = 4;
  const segsE = [], rejE = new Map();
  arcos.forEach((arc, k) => {
    const O = new Set((uso.get(k) ?? []).map((u) => u.terr));
    for (let i = 0; i < arc.length - 1; i++) {
      const a = arc[i], b = arc[i + 1], j = segsE.push({ a, b, O, k, i }) - 1;
      for (let x = Math.floor((Math.min(a[0], b[0]) - 4) / CE); x <= Math.floor((Math.max(a[0], b[0]) + 4) / CE); x++)
        for (let y = Math.floor((Math.min(a[1], b[1]) - 4) / CE); y <= Math.floor((Math.max(a[1], b[1]) + 4) / CE); y++) (rejE.get(x + "," + y) ?? rejE.set(x + "," + y, []).get(x + "," + y)).push(j);
    }
  });
  const distOtros = (x, y, kArco, iVert) => {
    let m = Infinity;
    for (const j of rejE.get(Math.floor(x / CE) + "," + Math.floor(y / CE)) ?? []) {
      const { a, b, k: kS, i: iS } = segsE[j];
      if (kS === kArco && Math.abs(iS - iVert) <= 8) continue; // vecinos inmediatos en el mismo arco
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2)) : 0;
      m = Math.min(m, Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy));
    }
    return m;
  };
  let desplazados = 0;
  arcos.forEach((arc, k) => {
    const u = uso.get(k);
    if (!u || u.length !== 1 || arc.length < 3) return; // frontera (compartido) o degenerado
    const { rev, sgn, hueco } = u[0];
    const cerrado = esArcoCerrado(arc);
    const m = cerrado ? arc.length - 1 : arc.length;
    // Lado del mar respecto al sentido de almacenamiento: interior a la izquierda si el área (con signo) es > 0.
    const izq = (rev ? -sgn : sgn) > 0;
    const marIzq = hueco ? izq : !izq;
    const nSeg = (i) => { // normal unitaria hacia el mar del segmento i→i+1
      const p = arc[i % m === i ? i : i % m], q = arc[(i + 1) % m === (i + 1) ? i + 1 : (i + 1) % m];
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1;
      return marIzq ? [-dy / l, dx / l] : [dy / l, -dx / l];
    };
    const acum = [0];
    for (let i = 1; i < arc.length; i++) acum.push(acum[i - 1] + Math.hypot(arc[i][0] - arc[i - 1][0], arc[i][1] - arc[i - 1][1]));
    const total = acum[acum.length - 1];
    const nuevo = arc.map((p) => [p[0], p[1]]);
    for (let i = cerrado ? 0 : 1; i < (cerrado ? m : arc.length - 1); i++) {
      const n1 = nSeg((i - 1 + m) % m), n2 = nSeg(i);
      const sx = n1[0] + n2[0], sy = n1[1] + n2[1], sl = Math.hypot(sx, sy);
      if (sl < 1e-6) continue;
      const ux = sx / sl, uy = sy / sl;
      const cos = ux * n2[0] + uy * n2[1];
      const miter = Math.min(TOPE_PICO, 1 / Math.max(cos, 1e-3));
      const t = cerrado ? 1 : Math.min(1, Math.min(acum[i], total - acum[i]) / AFLOJE);
      let f = D_COSTA * t * miter;
      for (let paso = 0; paso < 4 && f > 0; paso++) {
        if (distOtros(arc[i][0] + ux * f, arc[i][1] + uy * f, k, i) >= MIN_ESTRECHO) break;
        f = paso === 3 ? 0 : f * 0.5;
      }
      nuevo[i] = [r05(arc[i][0] + ux * f), r05(arc[i][1] + uy * f)];
    }
    if (cerrado) nuevo[m] = nuevo[0];
    arcos[k] = nuevo; desplazados++;
  });
}
// Limpieza por anillo (espinas, casi duplicados, pellizcos) del resultado de feature()/merge(); luego la «reconciliación» de abajo
// vuelve a soldar los vecinos, de modo que ambos lados de una frontera acaban con los mismos puntos.
const duenosArco = new Map(); // "x,y" → territorios que usan ese punto (en los arcos de la topología)
usoArcos.forEach((us, k) => { for (const q of topoSimp.arcs[k]) { const kk = q[0] + "," + q[1]; const S = duenosArco.get(kk) ?? duenosArco.set(kk, new Set()).get(kk); us.forEach((u) => S.add(u.terr)); } });
const compartido = (q) => (duenosArco.get(q[0] + "," + q[1])?.size ?? 0) > 1;
function limpiarAnillo(r, protegido = compartido) {
  const p = r.slice(0, -1).map((q) => [q[0], q[1]]);
  const dps = ([x, y], [x1, y1], [x2, y2]) => {
    const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / l2)) : 0;
    return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
  };
  // Autotoques exactos (un mismo vértice dos veces en el anillo, forma de «8»): se conserva el lazo mayor.
  for (let again = true; again;) {
    again = false;
    const vistos = new Map();
    for (let i = 0; i < p.length && !again; i++) {
      const k = p[i][0] + "," + p[i][1];
      if (!vistos.has(k)) { vistos.set(k, i); continue; }
      const a = vistos.get(k), lazoA = p.slice(a, i), lazoB = [...p.slice(i), ...p.slice(0, a)];
      if (lazoA.length >= 3 && lazoB.length >= 3) {
        const ar = (l) => Math.abs(ringArea([...l, l[0]]));
        const mejor = ar(lazoA) >= ar(lazoB) ? lazoA : lazoB;
        p.length = 0; p.push(...mejor); again = true;
      }
    }
  }
  // Cruces entre segmentos no adyacentes: se conserva el lazo mayor, cerrado en el punto de cruce.
  for (let again = true, guard = 0; again && guard++ < 50;) {
    again = false;
    const N = p.length;
    for (let i = 0; i < N && !again; i++) for (let j = i + 2; j < N && !again; j++) {
      if (i === 0 && j === N - 1) continue;
      const a = p[i], b = p[(i + 1) % N], c = p[j], d = p[(j + 1) % N];
      const r = [b[0] - a[0], b[1] - a[1]], q = [d[0] - c[0], d[1] - c[1]], den = r[0] * q[1] - r[1] * q[0];
      if (!den) continue;
      const t = ((c[0] - a[0]) * q[1] - (c[1] - a[1]) * q[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
      const X = [a[0] + t * r[0], a[1] + t * r[1]];
      const lazoA = [X, ...p.slice(i + 1, j + 1)], lazoB = [...p.slice(j + 1), ...p.slice(0, i + 1), X];
      const ar = (l) => Math.abs(ringArea([...l, l[0]]));
      const mejor = ar(lazoA) >= ar(lazoB) ? lazoA : lazoB;
      if (mejor.length >= 3) { p.length = 0; p.push(...mejor); again = true; }
    }
  }
  for (let cambio = true; cambio && p.length > 3;) {
    cambio = false;
    for (let i = 0; i < p.length && p.length > 3;) {
      const N = p.length, a = p[(i + N - 1) % N], b = p[i], c = p[(i + 1) % N];
      const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      const ang = lu && lv ? (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) * 180) / Math.PI : 0;
      let malo = false;
      if (!protegido(b)) {
        malo = lu < 0.6 || ang < ANGULO_ESPINA;
        for (let j = 0; j < N && !malo; j++) { if (j === i || (j + 1) % N === i) continue; malo = dps(b, p[j], p[(j + 1) % N]) < 0.3; }
      }
      if (malo) { p.splice(i, 1); cambio = true; } else i++;
    }
  }
  return p.length >= 3 ? [...p, p[0]] : r;
}
// Separación mínima de costas: ningún vértice de una costa queda a menos de SEPARACION px de otra parte de costa (de otro
// territorio sin frontera terrestre, de otro anillo o del mismo arco lejos de él). Así los estrechos, golfos y fiordos no se
// cierran (el mar interior no queda «encerrado») ni las costas opuestas de un istmo se tocan; cada lado se aparta la mitad.
const SEPARACION = 1.8, VENTANA = 10;
{
  const arcos = topoSimp.arcs, k2 = (p) => p[0] + "," + p[1];
  const extremos = arcos.map((arc) => new Set(arc.length ? [k2(arc[0]), k2(arc[arc.length - 1])] : []));
  for (let ronda = 0; ronda < 4; ronda++) {
    const segs = [], rej = new Map(), C = 4;
    arcos.forEach((arc, k) => {
      const O = new Set((usoArcos.get(k) ?? []).map((u) => u.terr)), costa = (usoArcos.get(k) ?? []).length === 1;
      for (let i = 0; i < arc.length - 1; i++) {
        const a = arc[i], b = arc[i + 1], j = segs.push({ a, b, O, k, i, costa }) - 1;
        for (let x = Math.floor((Math.min(a[0], b[0]) - SEPARACION) / C); x <= Math.floor((Math.max(a[0], b[0]) + SEPARACION) / C); x++)
          for (let y = Math.floor((Math.min(a[1], b[1]) - SEPARACION) / C); y <= Math.floor((Math.max(a[1], b[1]) + SEPARACION) / C); y++) (rej.get(x + "," + y) ?? rej.set(x + "," + y, []).get(x + "," + y)).push(j);
      }
    });
    const mov = new Map();
    arcos.forEach((arc, k) => {
      const u = usoArcos.get(k);
      if (!u || u.length !== 1) return; // solo costas
      const T = u[0].terr;
      arc.forEach((p, ip) => {
        let mx = 0, my = 0;
        for (const j of rej.get(Math.floor(p[0] / C) + "," + Math.floor(p[1] / C)) ?? []) {
          const sg = segs[j];
          if (sg.k === k) continue;
          else {
            let comun = false; for (const e of extremos[k]) if (extremos[sg.k].has(e)) comun = true;
            if (comun) continue;
            let vecino = false; for (const o of sg.O) if (sonVecinos(T, o)) vecino = true;
            if (vecino) continue;
          }
          const { a, b } = sg;
          const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
          const qx = a[0] + t * dx, qy = a[1] + t * dy, d = Math.hypot(p[0] - qx, p[1] - qy);
          if (d < SEPARACION) { const f = (SEPARACION - d + 0.1) / 2 / (d || 1); mx += (p[0] - qx) * f; my += (p[1] - qy) * f; }
        }
        if (mx || my) mov.set(k2(p), [r05(p[0] + mx), r05(p[1] + my)]);
      });
    });
    if (!mov.size) break;
    arcos.forEach((arc, k) => { arcos[k] = arc.map((p) => mov.get(k2(p)) ?? p); });
  }
}
const limpiarPoly = (rings, prot) => rings.map((r) => limpiarAnillo(r, prot)).filter((r, i) => r.length >= 4 && (i === 0 || Math.abs(ringArea(r)) >= AREA_MIN));
// Reconciliación: todo vértice a < RECON_T px del borde de OTRO territorio se proyecta sobre él (y se inserta en ese borde),
// RECON_RONDAS veces; después las coordenadas se redondean a 0,1 px (la precisión del SVG).
const RECON_T = 1.8, RECON_RONDAS = 6, ESPINA_GLOBAL = 16;
function reconciliar(anillos) {
  const kxy = (p) => p[0] + "," + p[1];
  for (let ronda = 0; ronda < RECON_RONDAS; ronda++) {
    // espinas muy agudas (< ESPINA_GLOBAL°): se quita el vértice de TODOS los anillos que lo usan
    const malos = new Set();
    for (const { r } of anillos) {
      const n = r.length - 1;
      if (n < 5) continue;
      for (let i = 0; i < n; i++) {
        const a = r[(i + n - 1) % n], b = r[i], c = r[(i + 1) % n];
        const ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1], lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        const ang = lu && lv ? (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (lu * lv)))) * 180) / Math.PI : 0;
        if (ang < ESPINA_GLOBAL) malos.add(kxy(b));
      }
    }
    if (malos.size) for (const A of anillos) { const p = A.r.slice(0, -1).filter((q) => !malos.has(kxy(q))); if (p.length >= 3) { A.r.length = 0; A.r.push(...p, p[0]); } }
    const segs = [], rej = new Map(), C = 4;
    anillos.forEach((A, ai) => { for (let i = 0; i < A.r.length - 1; i++) {
      const k = segs.push({ id: A.id, ai, i }) - 1, p = A.r[i], q = A.r[i + 1];
      for (let x = Math.floor((Math.min(p[0], q[0]) - RECON_T) / C); x <= Math.floor((Math.max(p[0], q[0]) + RECON_T) / C); x++)
        for (let y = Math.floor((Math.min(p[1], q[1]) - RECON_T) / C); y <= Math.floor((Math.max(p[1], q[1]) + RECON_T) / C); y++) (rej.get(x + "," + y) ?? rej.set(x + "," + y, []).get(x + "," + y)).push(k);
    } });
    const mover = new Map(), ins = new Map(), hecho = new Set();
    for (const { id, r } of anillos) for (const p of r) {
      const kp = id + "|" + kxy(p);
      if (hecho.has(kp)) continue; hecho.add(kp);
      const mejorPor = new Map();
      for (const k of rej.get(Math.floor(p[0] / C) + "," + Math.floor(p[1] / C)) ?? []) {
        const sg = segs[k];
        if (!sonVecinos(id, sg.id) || sg.id === id) continue;
        const A = anillos[sg.ai].r, a = A[sg.i], b = A[sg.i + 1];
        const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
        const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
        const q = [a[0] + t * dx, a[1] + t * dy], d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d < RECON_T && d < (mejorPor.get(sg.id)?.d ?? Infinity)) mejorPor.set(sg.id, { d, t, q, sg, a, b });
      }
      // se proyecta sobre el vecino más cercano que aún no contiene al punto
      let mejor = null;
      for (const m of mejorPor.values()) if (m.d > 0.02 && (!mejor || m.d < mejor.d)) mejor = m;
      if (!mejor) continue;
      let dest;
      if (mejor.t <= 0) dest = mejor.a; else if (mejor.t >= 1) dest = mejor.b;
      else { dest = [mejor.q[0], mejor.q[1]]; const kk = mejor.sg.ai + "|" + mejor.sg.i, l = ins.get(kk) ?? ins.set(kk, []).get(kk); if (!l.some((e) => kxy(e.p) === kxy(dest))) l.push({ t: mejor.t, p: dest }); }
      mover.set(kp, dest);
    }
    if (!mover.size) break;
    for (const A of anillos) { for (let i = 0; i < A.r.length; i++) { const d = mover.get(A.id + "|" + kxy(A.r[i])); if (d) A.r[i] = [d[0], d[1]]; } A.r[A.r.length - 1] = A.r[0]; }
    const porAnillo = new Map();
    for (const [kk, l] of ins) { const [ai, i] = kk.split("|").map(Number); (porAnillo.get(ai) ?? porAnillo.set(ai, []).get(ai)).push([i, l]); }
    for (const [ai, items] of porAnillo) { items.sort((x, y) => y[0] - x[0]); for (const [i, l] of items) { l.sort((x, y) => x.t - y.t); const R = anillos[ai].r; R.splice(i + 1, 0, ...l.map((e) => [e.p[0], e.p[1]]).filter((p) => kxy(p) !== kxy(R[i]) && kxy(p) !== kxy(R[i + 1]))); } }
  }
  for (const A of anillos) { for (let i = 0; i < A.r.length; i++) A.r[i] = [r1(A.r[i][0]), r1(A.r[i][1])]; A.r[A.r.length - 1] = A.r[0]; }
  // Último repaso: espinas y pellizcos que haya dejado la reconciliación, tocando solo vértices que no comparte ningún otro territorio.
  const dueños = new Map();
  for (const { id, r } of anillos) for (const p of r) (dueños.get(kxy(p)) ?? dueños.set(kxy(p), new Set()).get(kxy(p))).add(id);
  for (const A of anillos) {
    const lim = limpiarAnillo(A.r, (q) => (dueños.get(kxy(q))?.size ?? 0) > 1);
    A.r.length = 0; A.r.push(...lim);
  }
}
const todos = {}, rejillaFin = new Map();
for (const f of feature(topoSimp, topoSimp.objects.territorios).features) {
  todos[f.id] = asMulti(f.geometry).map((poly) => limpiarPoly(poly)).filter((rings) => rings.length && rings[0].length >= 4 && ringArea(rings[0]) !== 0)
    .map((rings) => ({ rings, area: Math.abs(ringArea(rings[0])) })).sort((x, y) => y.area - x.area);
  for (const p of todos[f.id]) for (const q of p.rings[0]) { const c = celdaVec(q); (rejillaFin.get(c) ?? rejillaFin.set(c, []).get(c)).push([q[0], q[1], f.id]); }
}
reconciliar(Object.entries(todos).flatMap(([id, polys]) => polys.flatMap((p) => p.rings.map((r) => ({ id, r })))));
for (const polys of Object.values(todos)) for (const p of polys) p.area = Math.abs(ringArea(p.rings[0]));
rejillaFin.clear();
for (const [id, polys] of Object.entries(todos)) for (const p of polys) for (const q of p.rings[0]) { const c = celdaVec(q); (rejillaFin.get(c) ?? rejillaFin.set(c, []).get(c)).push([q[0], q[1], id]); }
const tocaVecinoFin = (id, p) => p.rings[0].some(([x, y]) => {
  const cx = Math.floor(x / 2), cy = Math.floor(y / 2);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of rejillaFin.get((cx + i) + "," + (cy + j)) ?? []) {
    if (q[2] !== id && Math.abs(q[0] - x) <= 1 && Math.abs(q[1] - y) <= 1) return true;
  }
  return false;
});
// El suavizado y la simplificación encogen las islas: se vuelve a aplicar el umbral (se conserva el mayor y los que comparten frontera).
const shapes = {}, pequenasFrontera = [];
for (const [id, polys] of Object.entries(todos)) {
  shapes[id] = polys.filter((p, i) => i === 0 || p.area >= AREA_MIN || tocaVecinoFin(id, p));
  if (!shapes[id].length) shapes[id] = [{ rings: [originales[id]], area: Math.abs(ringArea(originales[id])) }];
  for (const p of shapes[id]) if (p.area < AREA_MIN) pequenasFrontera.push(p.rings[0]);
}
const toPath = (polys) => polys.map(({ rings }) => rings.map((r) => "M" + r.slice(0, -1).map(([x, y]) => `${r1(x)},${r1(y)}`).join("L") + "Z").join("")).join("");

// ---------- Estilo «tablero minimalista» (ADR-0018, ADR-0019 revisado) ----------
// Mar profundo con retícula hexagonal, costas con brillo suave, territorios de color plano
// con contorno fino, contorno algo más grueso por continente y montañas simples.
const outline = "#13212a", seaDeep = "#0a2a35", seaMid = "#145463", seaLight = "#1f7684";
const contById = Object.fromEntries(def.continents.map((c) => [c.id, c]));
function shade(hex, w) { // w > 0 aclara, w < 0 oscurece
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return "#" + c.map((v) => Math.round(w >= 0 ? v + (255 - v) * w : v * (1 + w)).toString(16).padStart(2, "0")).join("");
}
const tints = [0, 0.14, -0.1, 0.07, -0.05, 0.2, -0.14, 0.1, -0.02];
const tintIndex = {};
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

// Contorno de cada continente: fusión de sus territorios sobre la MISMA topología simplificada,
// así coincide exactamente con los territorios.
const contOutline = {};
for (const c of def.continents) {
  const geoms = topoSimp.objects.territorios.geometries.filter((g) => def.territories.find((t) => t.id === g.id)?.continent === c.id);
  const todas = [];
  for (const poly of merge(topoSimp, geoms).coordinates) {
    const rings = limpiarPoly(poly, () => false);
    if (rings.length && rings[0].length >= 4 && ringArea(rings[0]) !== 0) todas.push({ rings, area: Math.abs(ringArea(rings[0])) });
  }
  // Mismo criterio que en los territorios: sin islas pequeñas en la silueta (se conserva la mayor y las que comparten frontera).
  todas.sort((x, y) => y.area - x.area);
  const polys = todas.filter((p, i) => i === 0 || p.area >= AREA_MIN || pequenasFrontera.some((q) => inside(ringCentroid(q), p.rings[0])));
  contOutline[c.id] = polys;
}

// Crestas de ola: puntos del mar lejos de la costa (decoración que la vista previa anima).
const landRings = Object.values(shapes).flatMap((ps) => ps.map((p) => p.rings[0]));
function inside([x, y], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}
const verts = landRings.flat();
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const waves = [];
for (let y = MARGIN + 40; y < H - MARGIN - 20; y += 66) {
  for (let x = MARGIN + 30; x < W - MARGIN - 30; x += 92) {
    const p = [x + (rnd() - 0.5) * 50, y + (rnd() - 0.5) * 36];
    if (landRings.some((r) => inside(p, r))) continue;
    if (verts.some((v) => Math.abs(v[0] - p[0]) < 26 && Math.abs(v[1] - p[1]) < 20)) continue;
    waves.push([r1(p[0]), r1(p[1]), Math.round(rnd() * 100) / 100]);
  }
}

const svg = [];
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="'Trebuchet MS', 'Segoe UI', sans-serif">`);
svg.push(`<title>${esc(def.meta.name)}</title>`);
svg.push(`<defs>
  <radialGradient id="mar" gradientUnits="userSpaceOnUse" cx="${W / 2}" cy="${r1(H * 0.45)}" r="${W * 0.62}">
    <stop offset="0" stop-color="${seaLight}"/><stop offset="0.55" stop-color="${seaMid}"/><stop offset="1" stop-color="${seaDeep}"/>
  </radialGradient>
  <pattern id="hex" width="42" height="72.75" patternUnits="userSpaceOnUse" patternTransform="scale(0.8)">
    <path d="M21,0 L42,12.12 L42,36.37 L21,48.5 L0,36.37 L0,12.12 Z M21,48.5 L21,72.75" fill="none" stroke="#bdf4ff" stroke-opacity="0.07" stroke-width="1.2"/>
  </pattern>
  <filter id="costa" filterUnits="userSpaceOnUse" x="-40" y="-40" width="${W + 80}" height="${H + 80}" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius="4" result="d1"/>
    <feGaussianBlur in="d1" stdDeviation="7" result="b1"/>
    <feFlood flood-color="#8ff0ff" flood-opacity="0.45"/><feComposite in2="b1" operator="in" result="brillo"/>
    <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="d2"/>
    <feFlood flood-color="#e9fdff" flood-opacity="0.85"/><feComposite in2="d2" operator="in" result="borde"/>
    <feMerge><feMergeNode in="brillo"/><feMergeNode in="borde"/></feMerge>
  </filter>
  <path id="ola" d="M-9,0 q4.5,-5 9,0 t9,0" fill="none" stroke="#d6fbff" stroke-width="1.6" stroke-linecap="round"/>
  <path id="montana" d="M-11,5 L-4,-6 L0,-1 L4,-5 L11,5 Z" fill="#000" fill-opacity="0.08" stroke="#13212a" stroke-opacity="0.38" stroke-width="1.4" stroke-linejoin="round"/>
</defs>`);
// Mar
// El mar se extiende más allá del lienzo para que la cámara nunca vea un borde.
svg.push(`<g id="mar"><rect x="${-W}" y="${-H}" width="${3 * W}" height="${3 * H}" fill="url(#mar)"/><rect x="${-W}" y="${-H}" width="${3 * W}" height="${3 * H}" fill="url(#hex)"/></g>`);
// Olas (decorativas; la vista previa las anima)
svg.push(`<g id="olas" opacity="0.2">${waves.map(([x, y, f]) => `<use href="#ola" x="${x}" y="${y}" data-f="${f}"/>`).join("")}</g>`);
// Nombres de océanos
svg.push(`<g id="oceanos" fill="#cdf6fb" fill-opacity="0.3" font-style="italic" font-size="19" text-anchor="middle" letter-spacing="7">`);
for (const o of def.oceans) { const [x, y] = P(o.at); svg.push(`<text x="${r1(x)}" y="${r1(y)}">${esc(o.name.toUpperCase())}</text>`); }
svg.push(`</g>`);
// Rutas marítimas (puntos de luz que la vista previa hace fluir)
svg.push(`<g id="rutas" stroke="#e3fcff" stroke-opacity="0.75" stroke-width="2.2" stroke-dasharray="0.1 7" stroke-linecap="round" fill="none">`);
for (const [a, b, opt] of def.links) {
  if (!opt?.sea) continue;
  const [p, q] = opt.sea.map(P);
  if (opt.wrap) {
    const [L, R] = p[0] < q[0] ? [p, q] : [q, p];
    svg.push(`<path data-ruta="${a}|${b}" d="M${r1(L[0])},${r1(L[1])}L0,${r1(L[1] + 8)}"/>`);
    svg.push(`<path data-ruta="${a}|${b}" d="M${r1(R[0])},${r1(R[1])}L${W},${r1(R[1] + 8)}"/>`);
  } else {
    // ligera curva para que no parezcan reglas
    const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, dx = q[0] - p[0], dy = q[1] - p[1];
    const bend = 0.12;
    svg.push(`<path data-ruta="${a}|${b}" d="M${r1(p[0])},${r1(p[1])}Q${r1(mx - dy * bend)},${r1(my + dx * bend)} ${r1(q[0])},${r1(q[1])}"/>`);
  }
}
svg.push(`</g>`);
// Brillo de costa (usa la silueta de cada continente)
const contPath = (id) => toPath(contOutline[id]);
svg.push(`<g id="costa" filter="url(#costa)" fill="#000">${def.continents.map((c) => `<path d="${contPath(c.id)}"/>`).join("")}</g>`);
// Territorios
svg.push(`<g id="tierra">`);
svg.push(`<g id="territorios" stroke="${outline}" stroke-width="1.8" stroke-linejoin="round">`);
for (const t of def.territories) {
  const c = contById[t.continent];
  tintIndex[c.id] = (tintIndex[c.id] ?? -1) + 1;
  const fill = shade(c.color, tints[tintIndex[c.id] % tints.length]);
  svg.push(`<path id="${t.id}" class="territorio" data-continente="${c.id}" fill="${fill}" d="${toPath(shapes[t.id])}"><title>${esc(t.name)}</title></path>`);
}
svg.push(`</g>`);
// Contorno de cada continente
svg.push(`<g id="continentes" fill="none" stroke="${outline}" stroke-width="3" stroke-linejoin="round" pointer-events="none">`);
for (const c of def.continents) svg.push(`<path id="silueta-${c.id}" data-continente="${c.id}" d="${contPath(c.id)}"/>`);
svg.push(`</g></g>`);
// Montañas simples: cada una debe caer dentro de algún territorio (nunca en el mar).
const anillosTierra = Object.values(shapes).flatMap((ps) => ps.map((p) => p.rings));
const enTierra = (p) => anillosTierra.some(([ext, ...huecos]) => inside(p, ext) && !huecos.some((h) => inside(p, h)));
const GLIFO_MONTANA = [[-11, 5], [-4, -6], [0, -1], [4, -5], [11, 5]]; // vértices de #montana (deben coincidir con su <path>)
const montanas = def.montanas.map((ll, i) => {
  const p = P(ll);
  // Los 5 vértices del glifo (no solo el centro) deben caer en tierra.
  const fuera = GLIFO_MONTANA.filter(([gx, gy]) => !enTierra([p[0] + gx, p[1] + gy])).length;
  if (fuera) throw new Error(`Montaña ${i} (${ll.join(", ")}) tiene ${fuera} de 5 vértices fuera de todo territorio: muévela o quítala en mundo.def.mjs`);
  return p.map(r1);
});
svg.push(`<g id="montanas" pointer-events="none">${montanas.map(([x, y]) => `<use href="#montana" x="${x}" y="${y}"/>`).join("")}</g>`);
// Etiquetas
const anchors = {};
svg.push(`<g id="nombres" font-size="10" font-weight="bold" text-anchor="middle" fill="#ffffff" stroke="${outline}" stroke-width="3" paint-order="stroke" stroke-linejoin="round" letter-spacing="0.6" pointer-events="none">`);
for (const t of def.territories) {
  let pos;
  if (def.labelOverrides[t.id]) pos = P(def.labelOverrides[t.id]);
  else { const big = shapes[t.id].reduce((a, b) => (b.area > a.area ? b : a)); pos = ringCentroid(big.rings[0]); }
  anchors[t.id] = pos.map(r1);
  const words = t.name.toUpperCase().split(" ");
  const lines = words.length > 2 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : words.length === 2 && t.name.length > 14 ? words : [words.join(" ")];
  const y0 = pos[1] - ((lines.length - 1) * 11) / 2 + 4;
  svg.push(`<text data-territorio="${t.id}" x="${r1(pos[0])}" y="${r1(y0)}">${lines.map((l, i) => `<tspan x="${r1(pos[0])}" dy="${i ? 11 : 0}">${esc(l)}</tspan>`).join("")}</text>`);
}
svg.push(`</g>`);
// Placas de bono por continente
svg.push(`<g id="bonos" text-anchor="middle" pointer-events="none">`);
for (const c of def.continents) {
  const [x, y] = P(def.bonusBadges[c.id]);
  const label = c.name.toUpperCase(), w = Math.max(96, label.length * 7.4 + 44);
  svg.push(`<g data-continente="${c.id}" transform="translate(${r1(x)},${r1(y)})">`
    + `<rect x="${r1(-w / 2)}" y="-13" width="${r1(w)}" height="26" rx="13" fill="${seaDeep}" fill-opacity="0.85" stroke="${c.color}" stroke-width="2"/>`
    + `<circle cx="${r1(-w / 2 + 13)}" cy="0" r="15" fill="${c.color}" stroke="#fff" stroke-width="2"/>`
    + `<text x="${r1(-w / 2 + 13)}" y="6" font-size="16" font-weight="bold" fill="#fff" stroke="${outline}" stroke-width="2.5" paint-order="stroke">+${c.bonus}</text>`
    + `<text x="${r1(14)}" y="4" font-size="11" font-weight="bold" fill="#eafcff" letter-spacing="1">${esc(label)}</text></g>`);
}
svg.push(`</g>`);
svg.push(`</svg>`);

fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, `${mapId}.svg`);
fs.writeFileSync(out, svg.join("\n"));
// Datos para la vista previa (y, más adelante, para packages/shared): nombres, anclas y vecinos.
const datos = {
  id: def.meta.id, name: def.meta.name, width: W, height: H,
  continents: def.continents.map(({ id, name, bonus, color }) => ({ id, name, bonus, color })),
  territories: def.territories.map((t) => ({ id: t.id, name: t.name, continent: t.continent, anchor: anchors[t.id] })),
  links: def.links.map(([a, b, opt]) => (opt?.sea ? [a, b, "mar"] : [a, b])),
};
fs.writeFileSync(path.join(outDir, `${mapId}.datos.json`), JSON.stringify(datos, null, 1));
const vertices = Object.values(shapes).flat().reduce((n, p) => n + p.rings.reduce((m, r) => m + r.length, 0), 0);
console.log(`OK ${out}  ${W}x${H}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB  · vértices: ${vertices} · montañas: ${montanas.length} · olas: ${waves.length} · polígonos descartados por pequeños: ${dropped}`);
