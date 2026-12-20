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

const cerrarAnillo = (r) => { const a = r[0], b = r[r.length - 1]; return a[0] === b[0] && a[1] === b[1] ? r : [...r, a]; };
function escalar(m, f) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of m) for (const r of poly) for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return m.map((poly) => poly.map((r) => r.map(([x, y]) => [cx + (x - cx) * f, cy + (y - cy) * f])));
}
const geo = {};
for (const t of def.territories) {
  const parts = [];
  for (const s of t.src) {
    // tierra: polígono [lon, lat] que se añade tal cual (rellena un mar diminuto)
    if (s.tierra) { parts.push([[cerrarAnillo(s.tierra)]]); continue; }
    // multi: multipolígono [lon, lat] ya hecho (mapas sembrados, siembra.mjs)
    if (s.multi) { parts.push(s.multi); continue; }
    const g = countries.get(s.c);
    if (!g) throw new Error(`País no encontrado: "${s.c}" (territorio ${t.id})`);
    let m = cortarAntimeridiano(asMulti(g));
    if (s.box) m = pc.intersection(m, box(s.box));
    // poly: recorte con un polígono [lon, lat] dibujado a mano (fronteras con forma orgánica en vez de rectas de caja)
    if (s.poly) m = pc.intersection(m, [[cerrarAnillo(s.poly)]]);
    if (s.minus) m = pc.difference(m, box(s.minus));
    if (s.minusPoly) m = pc.difference(m, [[cerrarAnillo(s.minusPoly)]]);
    // escala: agranda una isla pequeña alrededor del centro de su caja (licencia de tablero para que se pueda jugar sobre ella)
    if (s.escala) m = escalar(m, s.escala);
    if (m.length) parts.push(m);
  }
  if (!parts.length) throw new Error(`Territorio vacío: ${t.id}`);
  geo[t.id] = parts.length === 1 ? parts[0] : pc.union(...parts);
}

// ---------- Proyección ----------
const W = 1600, MARGIN = 28;
// `proyeccion`: la que pida el mapa (Japón va girado para que quepa a lo ancho; Norteamérica es cónica).
const proj = (def.proyeccion?.() ?? geoNaturalEarth1()).scale(1).translate([0, 0]);
let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
for (const m of Object.values(geo)) for (const poly of m) for (const [x, y] of poly[0]) {
  const [px, py] = proj([x, y]);
  bx0 = Math.min(bx0, px); bx1 = Math.max(bx1, px); by0 = Math.min(by0, py); by1 = Math.max(by1, py);
}
// `margen`: mar de más a izquierda y derecha, en anchos de la tierra (mapas altos en pantallas apaisadas).
const [margenIzq, margenDer] = def.estilo?.margen ?? [0, 0];
{ const ancho = bx1 - bx0; bx0 -= ancho * margenIzq; bx1 += ancho * margenDer; }
// Espacio extra: arriba para el océano Ártico, abajo para el Austral.
const [arriba, abajo] = def.estilo?.aire ?? [0.06, 0.12];
const padTop = arriba * (by1 - by0), padBottom = abajo * (by1 - by0);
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

// ---------- Partición en raster ----------
// Cada píxel de un lienzo K veces mayor tiene un único dueño (0 = mar, 1..n = territorios): no puede haber solapes, cuñas ni
// fronteras dobles. Sobre esa rejilla se cierran rendijas, se quitan islas pequeñas, se engrosan las costas, se abren los
// estrechos entre territorios sin frontera y se vectorizan los contornos sobre las aristas entre píxeles (las fronteras
// compartidas quedan con coordenadas idénticas). Después topojson simplifica y se suaviza con Chaikin.
// Estilo opcional del mapa (`export const estilo` en su definición): chaikin, suavidad, pesoMinimo, tolFrontera.
const estilo = def.estilo ?? {};
const AREA_MIN = 112, MIN_WEIGHT = Number(process.env.PESO ?? estilo.pesoMinimo ?? 12);
const K = 4, WK = W * K, HK = H * K, NPIX = WK * HK;
const D_COSTA = 1.7;          // px que se engrosan las costas
const GAP_RENDIJA = 2;        // px raster: un mar de ≤ 2 px entre tierra a ambos lados es una rendija
const GAP_CUNA = 2.2;         // px: mar más estrecho que esto entre tierra enlazada es una cuña y se cierra
const ANCHO_MIN = 2.25;       // px: radio de la apertura; la tierra más fina que 2·ANCHO_MIN se engrosa D_ISLA
const CANAL_MIN = 1.2;         // px: semianchura mínima de un paso entre mares grandes
const R_MODA = 3, PASADAS_MODA = 1; // filtro de moda: radio (px de rejilla) y pasadas
const CONTRAER = 2.0;          // px: un tramo entre dos uniones más corto que esto (escalón en una unión de tres) se contrae a un punto
const D_ISLA = 1.0;           // px extra que se engrosan las islas pequeñas
const ISLA_PX2 = 400;         // px²: se consideran islas pequeñas las menores que esto
const SEPARACION = 2.4;       // px: distancia mínima entre territorios sin frontera terrestre
const SEPARACION_RUTA = 5;    // px: ídem entre territorios unidos por una ruta marítima (el canal se ve y la ruta lo cruza)
const AGUA_MAX = 250;         // px²: un mar encerrado menor que esto se rellena
const idsT = def.territories.map((t) => t.id);
const nT = idsT.length;
const etiquetaDe = Object.fromEntries(idsT.map((id, i) => [id, i + 1]));
const vecinosTierra = new Set(def.links.filter(([, , o]) => !o?.sea).flatMap(([a, b]) => [a + "|" + b, b + "|" + a]));
// separar[a * (nT + 1) + b] = radio (px de rejilla) que debe separar a de b, o 0 si comparten frontera terrestre
const vecinosRuta = new Set(def.links.filter(([, , o]) => o?.sea).flatMap(([a, b]) => [a + "|" + b, b + "|" + a]));
const separar = new Uint8Array((nT + 1) * (nT + 1));
for (let a = 1; a <= nT; a++) for (let b = 1; b <= nT; b++) {
  const par = idsT[a - 1] + "|" + idsT[b - 1];
  if (a !== b && !vecinosTierra.has(par)) separar[a * (nT + 1) + b] = Math.ceil((vecinosRuta.has(par) ? SEPARACION_RUTA : SEPARACION) * K);
}
const tiempo0 = Date.now();
const etiqueta = new Uint8Array(NPIX);

// 1) rasterizar (relleno par-impar por polígono, centro de píxel)
for (const id of idsT) {
  const lab = etiquetaDe[id];
  for (const poly of geo[id]) {
    const anillos = poly.map((r) => r.map((p) => P(p)));
    let ymin = Infinity, ymax = -Infinity;
    for (const r of anillos) for (const [, y] of r) { ymin = Math.min(ymin, y); ymax = Math.max(ymax, y); }
    const y0 = Math.max(0, Math.floor(ymin * K - 0.5)), y1 = Math.min(HK - 1, Math.ceil(ymax * K - 0.5));
    const filas = Array.from({ length: y1 - y0 + 1 }, () => []);
    for (const r of anillos) for (let i = 0; i < r.length - 1; i++) {
      const [ax, ay] = r[i], [bx, by] = r[i + 1];
      if (ay === by) continue;
      const ya = Math.max(y0, Math.ceil(Math.min(ay, by) * K - 0.5)), yb = Math.min(y1, Math.floor(Math.max(ay, by) * K - 0.5));
      for (let y = ya; y <= yb; y++) {
        const yc = (y + 0.5) / K;
        if ((ay > yc) === (by > yc)) continue;
        filas[y - y0].push(ax + ((yc - ay) * (bx - ax)) / (by - ay));
      }
    }
    filas.forEach((xs, j) => {
      xs.sort((p, q) => p - q);
      const y = y0 + j;
      for (let m = 0; m + 1 < xs.length; m += 2) {
        for (let x = Math.max(0, Math.ceil(xs[m] * K - 0.5)); x <= Math.min(WK - 1, Math.floor(xs[m + 1] * K - 0.5)); x++) if (!etiqueta[y * WK + x]) etiqueta[y * WK + x] = lab;
      }
    });
  }
}

// 2) cerrar rendijas: mar de ≤ GAP_RENDIJA px con tierra a los dos lados (horizontal o vertical)
function cerrarRendijas(gap = GAP_RENDIJA) {
  for (let y = 0; y < HK; y++) {
    let x = 0;
    const o = y * WK;
    while (x < WK) {
      if (etiqueta[o + x] !== 0) { x++; continue; }
      let e = x; while (e < WK && etiqueta[o + e] === 0) e++;
      if (x > 0 && e < WK && e - x <= gap && !separar[etiqueta[o + x - 1] * (nT + 1) + etiqueta[o + e]]) { const l = etiqueta[o + x - 1]; for (let i = x; i < e; i++) etiqueta[o + i] = l; }
      x = e;
    }
  }
  for (let x = 0; x < WK; x++) {
    let y = 0;
    while (y < HK) {
      if (etiqueta[y * WK + x] !== 0) { y++; continue; }
      let e = y; while (e < HK && etiqueta[e * WK + x] === 0) e++;
      if (y > 0 && e < HK && e - y <= gap && !separar[etiqueta[(y - 1) * WK + x] * (nT + 1) + etiqueta[e * WK + x]]) { const l = etiqueta[(y - 1) * WK + x]; for (let i = y; i < e; i++) etiqueta[i * WK + x] = l; }
      y = e;
    }
  }
}
cerrarRendijas(); cerrarRendijas();

// 3) componentes conexos (4-conectividad) por etiqueta; devuelve [{ lab, ini, area, toca }]
const cola = new Int32Array(NPIX);
function componentes() {
  const vis = new Uint8Array(NPIX), comps = [];
  for (let p0 = 0; p0 < NPIX; p0++) {
    const lab = etiqueta[p0];
    if (!lab || vis[p0]) continue;
    let h = 0, t = 0, area = 0, toca = false;
    cola[t++] = p0; vis[p0] = 1;
    while (h < t) {
      const p = cola[h++], x = p % WK;
      area++;
      const vs = [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1];
      for (const q of vs) {
        if (q < 0) continue;
        const l = etiqueta[q];
        if (l === lab) { if (!vis[q]) { vis[q] = 1; cola[t++] = q; } } else if (l !== 0) toca = true;
      }
      // diagonales: dos territorios que solo se tocan en una esquina también comparten frontera
      if (!toca) for (const q of [x > 0 && p >= WK ? p - WK - 1 : -1, x < WK - 1 && p >= WK ? p - WK + 1 : -1, x > 0 && p < NPIX - WK ? p + WK - 1 : -1, x < WK - 1 && p < NPIX - WK ? p + WK + 1 : -1]) if (q >= 0 && etiqueta[q] !== 0 && etiqueta[q] !== lab) toca = true;
    }
    comps.push({ lab, ini: p0, area, toca });
  }
  return comps;
}
function vaciar(ini, lab, valor = 0) {
  let h = 0, t = 0;
  cola[t++] = ini; etiqueta[ini] = valor;
  while (h < t) {
    const p = cola[h++], x = p % WK;
    for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) if (q >= 0 && etiqueta[q] === lab) { etiqueta[q] = valor; cola[t++] = q; }
  }
}
// 4) quitar islas pequeñas (se conserva el componente mayor de cada territorio y los que comparten frontera con otro)
let dropped = 0;
function quitarIslas() {
  const comps = componentes(), mayor = new Map();
  for (const c of comps) if (c.area > (mayor.get(c.lab)?.area ?? 0)) mayor.set(c.lab, c);
  const pendientes = [];
  for (const c of comps) {
    if (c === mayor.get(c.lab) || c.area >= AREA_MIN * K * K) continue;
    // recoge los píxeles del islote y las etiquetas vecinas (8 vecinos)
    const px = [c.ini], cuenta = new Map();
    etiqueta[c.ini] = 255;
    for (let i = 0; i < px.length; i++) {
      const p = px[i], x = p % WK, y = (p - x) / WK;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= WK || yy >= HK) continue;
        const q = yy * WK + xx, l = etiqueta[q];
        if (l === c.lab) { if (dx === 0 || dy === 0) { etiqueta[q] = 255; px.push(q); } } else if (l && l !== 255) cuenta.set(l, (cuenta.get(l) ?? 0) + 1);
      }
    }
    // un islote pegado a un territorio enlazado se funde con él; los demás desaparecen
    const mejor = [...cuenta].filter(([l]) => !separar[c.lab * (nT + 1) + l]).sort((u, v) => v[1] - u[1])[0];
    const dest = cuenta.size && mejor ? 255 : 0; // 255: se conserva tal cual (comparte frontera)
    for (const p of px) etiqueta[p] = c.lab; // se restaura hasta haber visto todos los islotes
    pendientes.push({ px, dest, lab: c.lab });
  }
  for (const { px, dest, lab } of pendientes) { if (dest === 255) continue; for (const p of px) etiqueta[p] = 0; dropped++; }
}

// 5) abrir estrechos entre territorios sin frontera terrestre: la tierra de A a < SEPARACION px de un píxel de B se vuelve mar
const R = Math.ceil(Math.max(SEPARACION, SEPARACION_RUTA) * K);
function separarEstrechos() { for (let i = 0; i < R + 2 && separarCapa() > 0; i++); }
function separarCapa() {
  const quitar = [];
  for (let y = 0; y < HK; y++) for (let x = 0; x < WK; x++) {
    const a = etiqueta[y * WK + x];
    if (!a) continue;
    // solo píxeles de borde (algún vecino de otra etiqueta o mar) pueden estar frente a otro territorio a través del mar
    if (!((x > 0 && etiqueta[y * WK + x - 1] !== a) || (x < WK - 1 && etiqueta[y * WK + x + 1] !== a) || (y > 0 && etiqueta[(y - 1) * WK + x] !== a) || (y < HK - 1 && etiqueta[(y + 1) * WK + x] !== a))) continue;
    const fila = a * (nT + 1);
    let cerca = false;
    for (let dy = -R; dy <= R && !cerca; dy++) {
      const yy = y + dy; if (yy < 0 || yy >= HK) continue;
      for (let dx = -R; dx <= R; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= WK || dx * dx + dy * dy > R * R) continue;
        const b = etiqueta[yy * WK + xx];
        if (b && separar[fila + b] && dx * dx + dy * dy <= separar[fila + b] * separar[fila + b]) { cerca = true; break; }
      }
    }
    if (cerca) quitar.push(y * WK + x);
  }
  for (const p of quitar) etiqueta[p] = 0;
  return quitar.length;
}
separarEstrechos();
quitarIslas();

// transformada de distancia (aprox. euclídea, chamfer 1/√2) in situ: d = 0 en los píxeles fuente, INF en el resto
const INF = 1e9, D1 = Math.SQRT2;
function chamfer(d) {
  for (let y = 0; y < HK; y++) for (let x = 0; x < WK; x++) {
    const p = y * WK + x; let v = d[p];
    if (v === 0) continue;
    if (x > 0) v = Math.min(v, d[p - 1] + 1);
    if (y > 0) { v = Math.min(v, d[p - WK] + 1); if (x > 0) v = Math.min(v, d[p - WK - 1] + D1); if (x < WK - 1) v = Math.min(v, d[p - WK + 1] + D1); }
    d[p] = v;
  }
  for (let y = HK - 1; y >= 0; y--) for (let x = WK - 1; x >= 0; x--) {
    const p = y * WK + x; let v = d[p];
    if (v === 0) continue;
    if (x < WK - 1) v = Math.min(v, d[p + 1] + 1);
    if (y < HK - 1) { v = Math.min(v, d[p + WK] + 1); if (x < WK - 1) v = Math.min(v, d[p + WK + 1] + D1); if (x > 0) v = Math.min(v, d[p + WK - 1] + D1); }
    d[p] = v;
  }
}
// Abre un canal de radio C a lo largo de los píxeles de "camino", salvo que la tierra que corta pertenezca a más de un territorio:
// un estrecho entre dos territorios (Bósforo, estrechos daneses) se deja cerrado (mares interiores permitidos).
function abrirCanal(camino, C) {
  const dueños = new Set();
  const visitar = (fn) => {
    for (const p of camino) {
      const px = p % WK, py = (p - px) / WK;
      for (let dy = -C; dy <= C; dy++) for (let dx = -C; dx <= C; dx++) {
        const x = px + dx, y = py + dy;
        if (dx * dx + dy * dy <= C * C && x >= 0 && y >= 0 && x < WK && y < HK) fn(y * WK + x);
      }
    }
  };
  visitar((q) => { if (etiqueta[q]) dueños.add(etiqueta[q]); });
  if (dueños.size > 1) return false;
  visitar((q) => { etiqueta[q] = 0; });
  return true;
}
const antes = Uint8Array.from(etiqueta); // costa antes de engrosar (para reabrir canales)
// mar conectado con el borde del lienzo (4-conectividad) en la rejilla arr
function marExterior(arr) {
  const vis = new Uint8Array(NPIX);
  let h = 0, t = 0;
  const empuja = (p) => { if (!arr[p] && !vis[p]) { vis[p] = 1; cola[t++] = p; } };
  for (let x = 0; x < WK; x++) { empuja(x); empuja((HK - 1) * WK + x); }
  for (let y = 0; y < HK; y++) { empuja(y * WK); empuja(y * WK + WK - 1); }
  while (h < t) {
    const p = cola[h++], x = p % WK;
    if (x > 0) empuja(p - 1); if (x < WK - 1) empuja(p + 1); if (p >= WK) empuja(p - WK); if (p < NPIX - WK) empuja(p + WK);
  }
  return vis;
}
// 6) engrosar: dilatación por etiqueta más cercana (octágono: 8 vecinos y 4 vecinos alternados), D_COSTA px
{
  const pasos = Math.round(D_COSTA * K);
  let prev = new Uint8Array(NPIX);
  for (let it = 0; it < pasos; it++) {
    prev.set(etiqueta);
    const diag = it % 2 === 0;
    for (let y = 0; y < HK; y++) for (let x = 0; x < WK; x++) {
      const p = y * WK + x;
      if (prev[p]) continue;
      let l = 0;
      if (x > 0) l = prev[p - 1];
      if (!l && x < WK - 1) l = prev[p + 1];
      if (!l && y > 0) l = prev[p - WK];
      if (!l && y < HK - 1) l = prev[p + WK];
      if (!l && diag) {
        if (x > 0 && y > 0) l = prev[p - WK - 1];
        if (!l && x < WK - 1 && y > 0) l = prev[p - WK + 1];
        if (!l && x > 0 && y < HK - 1) l = prev[p + WK - 1];
        if (!l && x < WK - 1 && y < HK - 1) l = prev[p + WK + 1];
      }
      if (l) etiqueta[p] = l;
    }
  }
  prev = null;
}
// el engrosado puede acercar de nuevo territorios sin frontera: se vuelven a separar
separarEstrechos();

// 6c) cuñas de mar: entre tierra del mismo territorio o de territorios con frontera, un mar más estrecho que ~1,6 px se cierra
cerrarRendijas(Math.round(GAP_CUNA * K));
separarEstrechos();
// 7a') islas pequeñas: se engrosan algo más (D_ISLA) para que ninguna quede más fina que el ancho mínimo de tierra
{
  const chicos = new Uint8Array(NPIX);
  for (const c of componentes()) if (c.area < ISLA_PX2 * K * K) { const px = [c.ini]; chicos[c.ini] = 1; for (let i = 0; i < px.length; i++) { const p = px[i], x = p % WK; for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) if (q >= 0 && etiqueta[q] === c.lab && !chicos[q]) { chicos[q] = 1; px.push(q); } } }
  // tierra más fina que 2·ANCHO_MIN: lo que desaparece al abrir (erosión + dilatación) con radio ANCHO_MIN
  {
    const r = ANCHO_MIN * K, INF = 1e9;
    const dMar = new Float32Array(NPIX);
    for (let p = 0; p < NPIX; p++) dMar[p] = etiqueta[p] ? INF : 0;
    chamfer(dMar);
    const dNucleo = new Float32Array(NPIX);   // distancia al núcleo (tierra a más de r del mar)
    for (let p = 0; p < NPIX; p++) dNucleo[p] = dMar[p] > r ? 0 : INF;
    chamfer(dNucleo);
    for (let p = 0; p < NPIX; p++) if (etiqueta[p] && dNucleo[p] > r) chicos[p] = 1;
  }
  const pasos = Math.round(D_ISLA * K);
  for (let it = 0; it < pasos; it++) {
    const prev = Uint8Array.from(etiqueta), pc = Uint8Array.from(chicos), diag = it % 2 === 0;
    for (let y = 1; y < HK - 1; y++) for (let x = 1; x < WK - 1; x++) {
      const p = y * WK + x;
      if (prev[p]) continue;
      let q = -1;
      for (const o of [-1, 1, -WK, WK]) if (pc[p + o]) { q = p + o; break; }
      if (q < 0 && diag) for (const o of [-WK - 1, -WK + 1, WK - 1, WK + 1]) if (pc[p + o]) { q = p + o; break; }
      if (q >= 0) { etiqueta[p] = prev[q]; chicos[p] = 1; }
    }
  }
}
separarEstrechos();
// 7a) filtro de moda (R_MODA): redondea escalones y puntas de pocos píxeles; un píxel cambia solo si otra etiqueta tiene
// mayoría absoluta en la ventana. Opera sobre la rejilla, así que ambos lados de una frontera cambian a la vez.
for (let pasada = 0; pasada < PASADAS_MODA; pasada++) {
  const base = Uint8Array.from(etiqueta), cnt = new Uint16Array(256), vistos = [];
  const R2 = R_MODA, tot = (2 * R2 + 1) ** 2, mayoria = Math.floor(tot / 2) + 1;
  for (let y = R2; y < HK - R2; y++) for (let x = R2; x < WK - R2; x++) {
    const p = y * WK + x, l = base[p];
    vistos.length = 0;
    for (let dy = -R2; dy <= R2; dy++) for (let dx = -R2; dx <= R2; dx++) { const v = base[p + dy * WK + dx]; if (!cnt[v]++) vistos.push(v); }
    if (cnt[l] < mayoria) { let mejor = l, nm = cnt[l]; for (const v of vistos) if (cnt[v] > nm) { nm = cnt[v]; mejor = v; } if (nm >= mayoria) etiqueta[p] = mejor; }
    for (const v of vistos) cnt[v] = 0;
  }
}
separarEstrechos();
// 7b) sin pellizcos: en un bloque 2×2 con las diagonales iguales (a b / b a) las regiones solo se tocarían en una esquina
// (contorno que pasa dos veces por el mismo vértice): se une la diagonal de mayor etiqueta cediendo un píxel.
for (let pasada = 0; pasada < 6; pasada++) {
  let cambios = 0;
  for (let y = 0; y < HK - 1; y++) for (let x = 0; x < WK - 1; x++) {
    const p = y * WK + x, a = etiqueta[p], b = etiqueta[p + 1], c = etiqueta[p + WK], d = etiqueta[p + WK + 1];
    if (a === d && b !== a && c !== a && (a || (b && b === c))) { if (a) { etiqueta[p + 1] = a; } else { etiqueta[p] = b; } cambios++; }
    else if (b === c && a !== b && d !== b && b) { etiqueta[p] = b; cambios++; }
  }
  if (!cambios) break;
}
// 6b) canales que el engrosado cerró (estrecho de Ormuz, canales árticos...): un mar que antes de engrosar daba al océano y
// ahora queda encerrado se vuelve a conectar con un canal de ~3,5 px por el camino más corto sobre el agua original.
{
  const extAntes = marExterior(antes), extAhora = marExterior(etiqueta);
  const visto = new Uint8Array(NPIX);
  let padre = null;
  const C = Math.round(1.75 * K);
  for (let p0 = 0; p0 < NPIX; p0++) {
    if (etiqueta[p0] || extAhora[p0] || visto[p0]) continue;
    // componente de mar encerrado
    const comp = [p0]; visto[p0] = 1;
    let abierto = false;
    for (let i = 0; i < comp.length; i++) {
      const p = comp[i], x = p % WK;
      if (extAntes[p]) abierto = true;
      for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) if (q >= 0 && !etiqueta[q] && !visto[q]) { visto[q] = 1; comp.push(q); }
    }
    if (!abierto || comp.length / (K * K) > 5000 || comp.length / (K * K) < 120) continue; // los charcos pequeños se rellenan en el paso 7
    padre ??= new Int32Array(NPIX).fill(-1);
    // BFS multifuente desde el componente por el agua original hasta el mar exterior actual
    let h = 0, t = 0, fin = -1;
    for (const p of comp) { cola[t++] = p; padre[p] = p; }
    const tocados = [...comp];
    while (h < t && fin < 0) {
      const p = cola[h++], x = p % WK;
      for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) {
        if (q < 0 || padre[q] >= 0 || (!extAntes[q] && etiqueta[q])) continue;
        padre[q] = p; tocados.push(q); cola[t++] = q;
        if (extAhora[q]) { fin = q; break; }
      }
    }
    if (fin >= 0) {
      const camino = [];
      for (let p = fin; padre[p] !== p; p = padre[p]) camino.push(p);
      abrirCanal(camino, C);
    }
    for (const p of tocados) padre[p] = -1;
  }
}
// 6d) pasos estrechos: un mar grande (≥ 100 px² a más de CANAL_MIN de la costa) que solo comunica con el océano por un paso
// más fino que 2·CANAL_MIN se abre con un canal de ~3,5 px por el camino de mayor anchura (Estrecho de Hudson, Ormuz...).
{
  const dd = new Float32Array(NPIX);
  for (let p = 0; p < NPIX; p++) dd[p] = etiqueta[p] ? 0 : INF;
  chamfer(dd);
  const T = CANAL_MIN * K, C = Math.round(1.75 * K);
  const ancho = new Uint8Array(NPIX), visto = new Uint8Array(NPIX);
  let h = 0, t = 0;
  const sem = (p) => { if (dd[p] >= T && !ancho[p]) { ancho[p] = 1; cola[t++] = p; } };
  for (let x = 0; x < WK; x++) { sem(x); sem((HK - 1) * WK + x); }
  for (let y = 0; y < HK; y++) { sem(y * WK); sem(y * WK + WK - 1); }
  while (h < t) { const p = cola[h++], x = p % WK; if (x > 0) sem(p - 1); if (x < WK - 1) sem(p + 1); if (p >= WK) sem(p - WK); if (p < NPIX - WK) sem(p + WK); }
  // montículo de máximos (clave = anchura mínima del camino)
  let hp = [], hk = [];
  const push = (p, k) => { let i = hp.length; hp.push(p); hk.push(k); while (i > 0) { const j = (i - 1) >> 1; if (hk[j] >= hk[i]) break; [hp[i], hp[j]] = [hp[j], hp[i]]; [hk[i], hk[j]] = [hk[j], hk[i]]; i = j; } };
  const pop = () => { const p = hp[0], k = hk[0], lp = hp.pop(), lk = hk.pop(); if (hp.length) { hp[0] = lp; hk[0] = lk; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r2 = l + 1; if (l < hp.length && hk[l] > hk[m]) m = l; if (r2 < hp.length && hk[r2] > hk[m]) m = r2; if (m === i) break; [hp[i], hp[m]] = [hp[m], hp[i]]; [hk[i], hk[m]] = [hk[m], hk[i]]; i = m; } } return [p, k]; };
  for (let p0 = 0; p0 < NPIX; p0++) {
    if (dd[p0] < T || ancho[p0] || visto[p0]) continue;
    // cuerpo de agua ancho (píxeles a ≥ T de la costa) no conectado con el borde
    const comp = [p0]; visto[p0] = 1; let semilla = p0;
    for (let i = 0; i < comp.length; i++) {
      const p = comp[i], x = p % WK;
      if (dd[p] > dd[semilla]) semilla = p;
      for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) if (q >= 0 && dd[q] >= T && !visto[q]) { visto[q] = 1; comp.push(q); }
    }
    if (comp.length < 100 * K * K) continue;
    // camino de mayor anchura hasta el mar ancho exterior
    const mejor = new Map(), padre = new Map();
    hp = []; hk = [];
    push(semilla, dd[semilla]); mejor.set(semilla, dd[semilla]); padre.set(semilla, -1);
    let fin = -1;
    while (hp.length) {
      const [p, k] = pop();
      if (k < mejor.get(p)) continue;
      if (ancho[p]) { fin = p; break; }
      const x = p % WK;
      for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) {
        if (q < 0 || dd[q] < 1) continue;
        const nk = Math.min(k, dd[q]);
        if (nk > (mejor.get(q) ?? 0)) { mejor.set(q, nk); padre.set(q, p); push(q, nk); }
      }
    }
    if (fin < 0 || mejor.get(fin) < 0.25 * K) { for (const p of comp) ancho[p] = 2; continue; } // mar cerrado de verdad (Caspio, Negro...)
    if (mejor.get(fin) < T) {
      const camino = [];
      for (let p = fin; p >= 0; p = padre.get(p)) camino.push(p);
      abrirCanal(camino, C);
    }
    for (const p of comp) ancho[p] = 1;
  }
}
// 7) mar encerrado pequeño: se rellena con la etiqueta vecina más frecuente
{
  const vis = new Uint8Array(NPIX);
  // mar exterior: desde los bordes del lienzo
  let h = 0, t = 0;
  const empuja = (p) => { if (!etiqueta[p] && !vis[p]) { vis[p] = 1; cola[t++] = p; } };
  for (let x = 0; x < WK; x++) { empuja(x); empuja((HK - 1) * WK + x); }
  for (let y = 0; y < HK; y++) { empuja(y * WK); empuja(y * WK + WK - 1); }
  while (h < t) {
    const p = cola[h++], x = p % WK;
    if (x > 0) empuja(p - 1); if (x < WK - 1) empuja(p + 1); if (p >= WK) empuja(p - WK); if (p < NPIX - WK) empuja(p + WK);
  }
  for (let p0 = 0; p0 < NPIX; p0++) {
    if (etiqueta[p0] || vis[p0]) continue;
    const lista = []; const cuenta = new Map();
    let hh = 0; lista.push(p0); vis[p0] = 1;
    while (hh < lista.length) {
      const p = lista[hh++], x = p % WK;
      for (const q of [x > 0 ? p - 1 : -1, x < WK - 1 ? p + 1 : -1, p >= WK ? p - WK : -1, p < NPIX - WK ? p + WK : -1]) {
        if (q < 0) continue;
        const l = etiqueta[q];
        if (l) cuenta.set(l, (cuenta.get(l) ?? 0) + 1); else if (!vis[q]) { vis[q] = 1; lista.push(q); }
      }
    }
    if (lista.length / (K * K) < AGUA_MAX && cuenta.size) {
      const mejor = [...cuenta].sort((a, b) => b[1] - a[1])[0][0];
      for (const p of lista) etiqueta[p] = mejor;
    }
  }
}
// 8) abrir picos de un píxel: apertura morfológica 3×3 (4 vecinos) por etiqueta; lo que se pierde en una frontera lo toma el vecino
{
  const base = Uint8Array.from(etiqueta);
  const mismo = (p, l) => base[p] === l;
  for (let y = 1; y < HK - 1; y++) for (let x = 1; x < WK - 1; x++) {
    const p = y * WK + x, l = base[p];
    if (!l) continue;
    // píxel que solo se apoya en un vecino de su etiqueta (punta de 1 px de ancho)
    const n = (mismo(p - 1, l) ? 1 : 0) + (mismo(p + 1, l) ? 1 : 0) + (mismo(p - WK, l) ? 1 : 0) + (mismo(p + WK, l) ? 1 : 0);
    if (n <= 1) {
      let m = 0;
      for (const q of [p - 1, p + 1, p - WK, p + WK]) if (base[q] && base[q] !== l && !separar[l * (nT + 1) + base[q]]) m = base[q];
      etiqueta[p] = m;
    }
  }
}

quitarIslas(); // la separación y las cuñas pueden haber dejado islotes sueltos
// 9) vectorizar: contornos sobre las aristas entre píxeles (región a la derecha; 4-conectividad, sin pellizcos)
const vistoArista = new Uint8Array(NPIX); // bit d = arista de rumbo d (0 E, 1 S, 2 O, 3 N) del píxel ya recorrida
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
const lab = (x, y) => (x < 0 || y < 0 || x >= WK || y >= HK ? -1 : etiqueta[y * WK + x]);
// píxel a la derecha / a la izquierda de la arista que sale del vértice (vx,vy) con rumbo d
const derecha = (vx, vy, d) => (d === 0 ? [vx, vy] : d === 1 ? [vx - 1, vy] : d === 2 ? [vx - 1, vy - 1] : [vx, vy - 1]);
const izquierda = (vx, vy, d) => (d === 0 ? [vx, vy - 1] : d === 1 ? [vx, vy] : d === 2 ? [vx - 1, vy] : [vx - 1, vy - 1]);
const otroLado = (vx, vy, d) => { const [x, y] = izquierda(vx, vy, d); return lab(x, y); };
// Se emite un vértice en cada giro y en cada punto donde cambia el vecino del otro lado, así dos territorios que comparten
// frontera tienen exactamente los mismos vértices en ella (topojson la detecta como arco compartido).
function trazar(x0, y0, d0, a) {
  const pts = [];
  // vértice de partida de la arista inicial
  let vx = d0 === 0 ? x0 : d0 === 1 ? x0 + 1 : d0 === 2 ? x0 + 1 : x0;
  let vy = d0 === 0 ? y0 : d0 === 1 ? y0 : d0 === 2 ? y0 + 1 : y0 + 1;
  const ix = vx, iy = vy, id0 = d0;
  let d = d0, otro = otroLado(vx, vy, d);
  for (let guard = 0; guard < 4 * NPIX; guard++) {
    const [rx, ry] = derecha(vx, vy, d);
    vistoArista[ry * WK + rx] |= 1 << d;
    vx += DX[d]; vy += DY[d];
    let dr, iz;
    if (d === 0) { dr = lab(vx, vy); iz = lab(vx, vy - 1); }
    else if (d === 1) { dr = lab(vx - 1, vy); iz = lab(vx, vy); }
    else if (d === 2) { dr = lab(vx - 1, vy - 1); iz = lab(vx - 1, vy); }
    else { dr = lab(vx, vy - 1); iz = lab(vx - 1, vy - 1); }
    const nd = dr === a ? (iz === a ? (d + 3) % 4 : d) : (d + 1) % 4;
    const otro2 = otroLado(vx, vy, nd);
    if (nd !== d || otro2 !== otro) pts.push([vx / K, vy / K]);
    d = nd; otro = otro2;
    if (vx === ix && vy === iy && d === id0) break;
  }
  return pts;
}
const anillosPorEtiqueta = Array.from({ length: nT + 1 }, () => []);
for (let y = 0; y < HK; y++) for (let x = 0; x < WK; x++) {
  const a = etiqueta[y * WK + x];
  if (!a) continue;
  for (let d = 0; d < 4; d++) {
    if (vistoArista[y * WK + x] & (1 << d)) continue;
    // la arista de rumbo d tiene la región a su derecha; hay contorno si el píxel al otro lado es de otra etiqueta
    const vecino = d === 0 ? lab(x, y - 1) : d === 1 ? lab(x + 1, y) : d === 2 ? lab(x, y + 1) : lab(x - 1, y);
    if (vecino === a) continue;
    const pts = trazar(x, y, d, a);
    if (pts.length >= 3) anillosPorEtiqueta[a].push([...pts, pts[0]]);
  }
}
const entrada = { type: "FeatureCollection", features: [] };
const originales = {};
{
  const enPoligono = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  for (const id of idsT) {
    const rs = anillosPorEtiqueta[etiquetaDe[id]].map((r) => ({ r, a: ringArea(r) }));
    if (!rs.length) throw new Error(`Territorio sin píxeles tras el raster: ${id}`);
    const signo = Math.sign(rs.reduce((m, q) => (Math.abs(q.a) > Math.abs(m.a) ? q : m)).a);
    const ext = rs.filter((q) => Math.sign(q.a) === signo).map((q) => ({ rings: [q.r], area: Math.abs(q.a) }));
    for (const hq of rs.filter((q) => Math.sign(q.a) !== signo)) {
      const dueno = ext.filter((o) => enPoligono(hq.r[0], o.rings[0])).sort((p, q) => p.area - q.area)[0];
      if (dueno) dueno.rings.push(hq.r);
    }
    ext.sort((p, q) => q.area - p.area);
    originales[id] = ext[0].rings[0];
    entrada.features.push({ type: "Feature", id, properties: {}, geometry: { type: "MultiPolygon", coordinates: ext.map((o) => o.rings) } });
  }
}
console.log(`raster ${WK}x${HK} listo en ${((Date.now() - tiempo0) / 1000).toFixed(1)} s`);

// ---------- Topología, simplificación y suavizado ----------
const topoSimp = simplify(presimplify(topology({ territorios: entrada })), MIN_WEIGHT);
if (topoSimp.transform) throw new Error('La topología tiene transform: el suavizado espera coordenadas absolutas');
// Contracción de uniones: dos uniones de tres territorios unidas por un tramo diminuto (escalón de un píxel del raster) se funden
// en un punto. Se aplica a todos los arcos a la vez, así las fronteras compartidas siguen idénticas.
{
  const llave = (p) => p[0] + ',' + p[1];
  const padreU = new Map();
  const raiz = (k) => { while (padreU.get(k) !== k) { padreU.set(k, padreU.get(padreU.get(k))); k = padreU.get(k); } return k; };
  const punto = new Map();
  const largo = (a) => { let l = 0; for (let i = 1; i < a.length; i++) l += Math.hypot(a[i][0] - a[i - 1][0], a[i][1] - a[i - 1][1]); return l; };
  for (const a of topoSimp.arcs) {
    if (a.length < 2 || llave(a[0]) === llave(a[a.length - 1]) || largo(a) >= CONTRAER) continue;
    for (const p of [a[0], a[a.length - 1]]) { const k = llave(p); if (!padreU.has(k)) { padreU.set(k, k); punto.set(k, p); } }
    padreU.set(raiz(llave(a[0])), raiz(llave(a[a.length - 1])));
  }
  const grupos = new Map();
  for (const k of padreU.keys()) { const r = raiz(k); if (!grupos.has(r)) grupos.set(r, []); grupos.get(r).push(punto.get(k)); }
  const centro = new Map();
  for (const [r, ps] of grupos) centro.set(r, [ps.reduce((m, p) => m + p[0], 0) / ps.length, ps.reduce((m, p) => m + p[1], 0) / ps.length]);
  const destino = (p) => { const k = llave(p); return padreU.has(k) ? centro.get(raiz(k)) : null; };
  topoSimp.arcs = topoSimp.arcs.map((a) => {
    if (!a.length) return a;
    const d0 = destino(a[0]), d1 = destino(a[a.length - 1]);
    if (d0 && d1 && llave(d0) === llave(d1)) return [d0, d0]; // el propio tramo diminuto
    const out = a.map((p) => [p[0], p[1]]);
    if (d0) out[0] = d0;
    if (d1) out[out.length - 1] = d1;
    return out;
  });
}
// Fronteras internas más limpias (ADR-0029): los tramos entre dos territorios (no la costa) se simplifican más, con
// Douglas-Peucker y los extremos (uniones) fijos, para quitar los picos de las fronteras políticas (Andes, África…).
// Cada arco es compartido por los dos vecinos: la frontera sigue idéntica en ambos.
const TOL_FRONTERA = estilo.tolFrontera ?? 3.2; // px
const ANCHO_TIERRA = 6; // px: margen frente al ancho mínimo de tierra (4,5 px) de las pruebas
{
  const duenos = new Map();
  for (const g of topoSimp.objects.territorios.geometries) {
    const recorrer = (x) => (Array.isArray(x) ? x.forEach(recorrer) : duenos.set(x < 0 ? ~x : x, (duenos.get(x < 0 ? ~x : x) ?? 0) + 1));
    recorrer(g.arcs ?? []);
  }
  const dp = (pts, tol) => {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    let imax = 0, dmax = -1;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i];
      const d = L === 0 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L;
      if (d > dmax) { dmax = d; imax = i; }
    }
    if (dmax <= tol) return [a, b];
    return [...dp(pts.slice(0, imax + 1), tol).slice(0, -1), ...dp(pts.slice(imax), tol)];
  };
  // Un tramo simplificado no puede cruzar otra frontera ni dejar un ángulo agudo en una unión: si pasa, se deja como estaba.
  const cruza = (p1, p2, p3, p4) => {
    const o = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    return o(p1, p2, p3) * o(p1, p2, p4) < 0 && o(p3, p4, p1) * o(p3, p4, p2) < 0;
  };
  const original = topoSimp.arcs.map((a) => a.map((q) => [q[0], q[1]]));
  const angulo = (v, a, b) => { // en v, entre las direcciones v→a y v→b (grados)
    const u = [a[0] - v[0], a[1] - v[1]], w = [b[0] - v[0], b[1] - v[1]];
    return (Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w) || 1)))) * 180) / Math.PI;
  };
  const llaveP = (q) => q[0] + ',' + q[1];
  // Direcciones que salen de cada unión por los arcos originales (para no dejar ángulos agudos).
  const salidas = new Map();
  original.forEach((a) => {
    if (a.length < 2) return;
    for (const [v, sig] of [[a[0], a[1]], [a[a.length - 1], a[a.length - 2]]]) {
      const k = llaveP(v); if (!salidas.has(k)) salidas.set(k, []); salidas.get(k).push(sig);
    }
  });
  topoSimp.arcs = topoSimp.arcs.map((arc, i) => {
    if (duenos.get(i) !== 2 || arc.length < 3) return arc;
    const cerrado = arc[0][0] === arc[arc.length - 1][0] && arc[0][1] === arc[arc.length - 1][1];
    if (cerrado) return arc; // un anillo entero dentro de otro territorio: se deja
    let r = dp(arc, TOL_FRONTERA);
    // Un tramo recto de lado a lado quedaría sin curva: se conserva el punto medio para que Chaikin lo redondee.
    if (r.length === 2 && arc.length > 4) r = [r[0], arc[Math.floor(arc.length / 2)], r[1]];
    for (const [v, sig, viejo] of [[r[0], r[1], arc[1]], [r[r.length - 1], r[r.length - 2], arc[arc.length - 2]]]) {
      for (const otra of salidas.get(llaveP(v)) ?? []) {
        if (otra[0] === viejo[0] && otra[1] === viejo[1]) continue;
        if (angulo(v, sig, otra) < 25) return arc;
      }
    }
    const dSeg = (q, a, b) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
      const t = L2 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / L2)) : 0;
      return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
    };
    const dLinea = (q, l) => { let m = Infinity; for (let k = 1; k < l.length; k++) m = Math.min(m, dSeg(q, l[k - 1], l[k])); return m; };
    const lejosDeUniones = (q) => Math.hypot(q[0] - r[0][0], q[1] - r[0][1]) > 2 && Math.hypot(q[0] - r[r.length - 1][0], q[1] - r[r.length - 1][1]) > 2;
    // Ni contra sí mismo: una punta hecha por la propia frontera no puede quedar más fina que ANCHO_TIERRA.
    {
      const acum = [0];
      for (let k = 1; k < r.length; k++) acum.push(acum[k - 1] + Math.hypot(r[k][0] - r[k - 1][0], r[k][1] - r[k - 1][1]));
      for (let k = 0; k < r.length; k++) for (let m = 1; m < r.length; m++) {
        if (Math.min(Math.abs(acum[m - 1] - acum[k]), Math.abs(acum[m] - acum[k])) < 15 || (m - 1 <= k && k <= m)) continue;
        if (dSeg(r[k], r[m - 1], r[m]) < ANCHO_TIERRA) return arc;
      }
    }
    for (let j = 0; j < original.length; j++) {
      if (j === i) continue;
      const o = original[j];
      for (let a = 1; a < r.length; a++) for (let b = 1; b < o.length; b++) if (cruza(r[a - 1], r[a], o[b - 1], o[b])) return arc;
      // Sin estrechar la tierra: ningún punto de otra frontera (o de la costa) puede quedar más cerca que ANCHO_TIERRA si antes no lo estaba.
      for (const q of o) {
        if (!lejosDeUniones(q)) continue;
        const ahora = dLinea(q, r);
        if (ahora < ANCHO_TIERRA && ahora < dLinea(q, arc) - 0.05) return arc;
      }
    }
    return r;
  });
}
const conteoExtremos = new Map();
for (const a of topoSimp.arcs) if (a.length) for (const p of [a[0], a[a.length - 1]]) { const c = p[0] + ',' + p[1]; conteoExtremos.set(c, (conteoExtremos.get(c) ?? 0) + 1); }
// Una iteración de Chaikin (corte 0,25); los extremos de cada arco (uniones entre territorios) quedan fijos y los arcos
// cerrados sin unión (islas) se suavizan enteros. Los arcos son compartidos: las fronteras vecinas siguen idénticas.
function chaikin(arc) {
  const pts = arc.map((p) => [p[0], p[1]]);
  const n = pts.length;
  if (n < 3) return pts;
  const q = (a, b) => [0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]]; // cerca de a
  const r = (a, b) => [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]; // cerca de b
  const cerrado = pts[0][0] === pts[n - 1][0] && pts[0][1] === pts[n - 1][1];
  const libre = cerrado && conteoExtremos.get(pts[0][0] + ',' + pts[0][1]) <= 2;
  const m = libre ? n - 1 : n;
  const out = [];
  for (let i = 0; i < m; i++) {
    const prev = i > 0 ? pts[i - 1] : pts[m - 1], sig = pts[i + 1 < n ? i + 1 : 1];
    if (!libre && (i === 0 || i === n - 1)) out.push(pts[i]);
    else out.push(r(prev, pts[i]), q(pts[i], sig));
  }
  if (libre) out.push(out[0]);
  return out;
}
if (estilo.chaikin !== false) topoSimp.arcs = topoSimp.arcs.map(chaikin);

const sinRepetidos = (r) => { const o = []; for (const p of r) { const u = o[o.length - 1]; if (!u || u[0] !== p[0] || u[1] !== p[1]) o.push(p); } return o; };
const limpiarPoly = (rings) => rings.map(sinRepetidos).filter((r, i) => r.length >= 4 && (i === 0 || Math.abs(ringArea(r)) >= AREA_MIN));
const shapes = {};
for (const f of feature(topoSimp, topoSimp.objects.territorios).features) {
  const polys = asMulti(f.geometry).map((poly) => limpiarPoly(poly)).filter((rings) => rings.length && rings[0].length >= 4 && ringArea(rings[0]) !== 0)
    .map((rings) => ({ rings, area: Math.abs(ringArea(rings[0])) })).sort((x, y) => y.area - x.area);
  shapes[f.id] = polys.length ? polys : [{ rings: [originales[f.id]], area: Math.abs(ringArea(originales[f.id])) }];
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
  const polys = [];
  for (const poly of merge(topoSimp, geoms).coordinates) {
    const rings = limpiarPoly(poly);
    if (rings.length && ringArea(rings[0]) !== 0) polys.push({ rings, area: Math.abs(ringArea(rings[0])) });
  }
  polys.sort((x, y) => y.area - x.area);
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
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"${estilo.suavidad !== undefined ? ` data-suavidad="${estilo.suavidad}"` : ""} font-family="'Trebuchet MS', 'Segoe UI', sans-serif">`);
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
console.log(`OK ${out}  ${W}x${H}  ${(fs.statSync(out).size / 1024).toFixed(0)} KB  · vértices: ${vertices} · olas: ${waves.length} · polígonos descartados por pequeños: ${dropped}`);

// Océanos en el agua y relieve (ADR-0041).
await (await import("./decorar.mjs")).decorar(mapId);
