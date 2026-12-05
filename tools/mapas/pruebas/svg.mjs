// Utilidades puras para las pruebas del mapa (sin dependencias).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
// Mapa bajo prueba: variable de entorno MAPA (por defecto "mundo"; también "clasico").
export const MAPA = process.env.MAPA || "mundo";
export const rutaSvg = path.resolve(aqui, `../../../assets/mapas/${MAPA}.svg`);
export const rutaDatos = path.resolve(aqui, `../../../assets/mapas/${MAPA}.datos.json`);

export const leerSvg = () => fs.readFileSync(rutaSvg, "utf8");
export const leerDatos = () => JSON.parse(fs.readFileSync(rutaDatos, "utf8"));

/** Devuelve { abrir, cuerpo } del grupo `<g id="...">` (respeta grupos anidados), o null. */
export function extraerGrupo(svg, id) {
  const ini = svg.indexOf(`<g id="${id}"`);
  if (ini < 0) return null;
  const finAbrir = svg.indexOf(">", ini) + 1;
  const re = /<g[\s>]|<\/g>/g;
  re.lastIndex = finAbrir;
  let prof = 1, m;
  while ((m = re.exec(svg))) {
    prof += m[0] === "</g>" ? -1 : 1;
    if (prof === 0) return { abrir: svg.slice(ini, finAbrir), cuerpo: svg.slice(finAbrir, m.index) };
  }
  return null;
}

/** Lee los atributos de una etiqueta de apertura como objeto. */
export function atributos(etiqueta) {
  const out = {};
  for (const m of etiqueta.matchAll(/([\w:-]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

/** `<path>` de un grupo: [{ attrs, d }]. */
export function pathsDeGrupo(svg, idGrupo) {
  const g = extraerGrupo(svg, idGrupo);
  if (!g) return [];
  return [...g.cuerpo.matchAll(/<path\b[^>]*>/g)].map((m) => {
    const attrs = atributos(m[0]);
    return { attrs, d: attrs.d ?? "" };
  });
}

/** Parsea `d` con M/L/Z absolutos a anillos [[x,y],...] (sin repetir el primer punto al cerrar). */
export function parsearD(d) {
  const anillos = [];
  let actual = null;
  for (const m of d.matchAll(/([MLZ])([^MLZ]*)/g)) {
    const [, cmd, args] = m;
    if (cmd === "Z") { if (actual) anillos.push(actual); actual = null; continue; }
    const nums = args.split(/[\s,]+/).filter(Boolean).map(Number);
    for (let i = 0; i + 1 < nums.length; i += 2) {
      if (cmd === "M" && i === 0) { if (actual) anillos.push(actual); actual = []; }
      actual.push([nums[i], nums[i + 1]]);
    }
  }
  if (actual) anillos.push(actual);
  return anillos;
}

/** Regla par-impar sobre todos los anillos. */
export function puntoDentro([x, y], anillos) {
  let dentro = false;
  for (const a of anillos) {
    for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
      const [xi, yi] = a[i], [xj, yj] = a[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dentro = !dentro;
    }
  }
  return dentro;
}

/** Distancia mínima entre vértices de dos conjuntos de anillos (rejilla de 4 px). */
export function distanciaMinima(A, B, celda = 4) {
  const rejilla = new Map();
  for (const a of A) for (const [x, y] of a) {
    const k = `${Math.floor(x / celda)},${Math.floor(y / celda)}`;
    (rejilla.get(k) ?? rejilla.set(k, []).get(k)).push([x, y]);
  }
  let mejor = Infinity;
  for (const b of B) for (const [x, y] of b) {
    const cx = Math.floor(x / celda), cy = Math.floor(y / celda);
    // Se amplía el radio de celdas hasta que ya no puede haber nada más cerca que `mejor`.
    for (let r = 0; r <= 64 && (r - 1) * celda <= mejor; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const [px, py] of rejilla.get(`${cx + i},${cy + j}`) ?? []) {
          const dd = Math.hypot(px - x, py - y);
          if (dd < mejor) mejor = dd;
        }
      }
    }
  }
  return mejor;
}

/** Área absoluta de un anillo (fórmula del cordón). */
export function areaAnillo(a) {
  let s = 0;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += a[j][0] * a[i][1] - a[i][0] * a[j][1];
  return Math.abs(s) / 2;
}

/** Ángulo (grados, 0–180) en el vértice i entre los segmentos hacia el anterior y hacia el siguiente; null si hay un segmento nulo. */
export function anguloEnVertice(a, i) {
  const p = a[(i - 1 + a.length) % a.length], v = a[i], q = a[(i + 1) % a.length];
  const ux = p[0] - v[0], uy = p[1] - v[1], wx = q[0] - v[0], wy = q[1] - v[1];
  const lu = Math.hypot(ux, uy), lw = Math.hypot(wx, wy);
  if (lu < 1e-6 || lw < 1e-6) return null;
  const c = Math.max(-1, Math.min(1, (ux * wx + uy * wy) / (lu * lw)));
  return (Math.acos(c) * 180) / Math.PI;
}

/** Extremos de un `d` con M/L/Q absolutos: { inicio: [x,y], fin: [x,y] } (último punto de la ruta). */
export function extremosRuta(d) {
  const nums = (d.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) ?? []).map(Number);
  if (nums.length < 4) return null;
  return { inicio: [nums[0], nums[1]], fin: [nums[nums.length - 2], nums[nums.length - 1]] };
}

/** Distancia mínima entre dos segmentos (0 si se cruzan). */
export function distSegmentos([p1, p2], [p3, p4]) {
  const cruz = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = cruz(p3, p4, p1), d2 = cruz(p3, p4, p2), d3 = cruz(p1, p2, p3), d4 = cruz(p1, p2, p4);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  const dPS = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  return Math.min(dPS(p1, p3, p4), dPS(p2, p3, p4), dPS(p3, p1, p2), dPS(p4, p1, p2));
}

/** Pares de segmentos NO adyacentes de un anillo que se cruzan o están a < umbral px: [{ a, b, dist, punto }]. Usa rejilla de cubos. */
export function autoproximidades(anillo, umbral = 0.3, celda = 8) {
  const n = anillo.length, segs = [];
  for (let i = 0; i < n; i++) {
    const p = anillo[i], q = anillo[(i + 1) % n];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-9) segs.push({ i, p, q });
  }
  const rej = new Map();
  segs.forEach((s, k) => {
    const x0 = Math.floor((Math.min(s.p[0], s.q[0]) - umbral) / celda), x1 = Math.floor((Math.max(s.p[0], s.q[0]) + umbral) / celda);
    const y0 = Math.floor((Math.min(s.p[1], s.q[1]) - umbral) / celda), y1 = Math.floor((Math.max(s.p[1], s.q[1]) + umbral) / celda);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) (rej.get(`${x},${y}`) ?? rej.set(`${x},${y}`, []).get(`${x},${y}`)).push(k);
  });
  const vistos = new Set(), out = [];
  for (const lista of rej.values()) for (let u = 0; u < lista.length; u++) for (let v = u + 1; v < lista.length; v++) {
    const a = segs[lista[u]], b = segs[lista[v]];
    const dif = Math.abs(a.i - b.i);
    if (dif <= 1 || dif >= n - 1) continue; // adyacentes (comparten vértice)
    const clave = `${lista[u]}|${lista[v]}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const dist = distSegmentos([a.p, a.q], [b.p, b.q]);
    if (dist < umbral) out.push({ a: a.i, b: b.i, dist, punto: [Math.round(a.p[0] * 10) / 10, Math.round(a.p[1] * 10) / 10] });
  }
  return out;
}

/** Punto más cercano a `p` sobre el segmento a–b: { punto: [x,y], dist }. */
export function cercanoEnSegmento(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  const q = [a[0] + t * dx, a[1] + t * dy];
  return { punto: q, dist: Math.hypot(p[0] - q[0], p[1] - q[1]) };
}

/** Rejilla de cubetas de segmentos: cada segmento { a, b, ...extra } se registra en las celdas de su caja. */
export function rejillaDeSegmentos(segmentos, celda = 4) {
  const rej = new Map();
  for (const s of segmentos) {
    const x0 = Math.floor(Math.min(s.a[0], s.b[0]) / celda), x1 = Math.floor(Math.max(s.a[0], s.b[0]) / celda);
    const y0 = Math.floor(Math.min(s.a[1], s.b[1]) / celda), y1 = Math.floor(Math.max(s.a[1], s.b[1]) / celda);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
      const k = `${x},${y}`;
      (rej.get(k) ?? rej.set(k, []).get(k)).push(s);
    }
  }
  return { rej, celda };
}

/** Segmentos candidatos a ≤ radio de `p` (sin duplicados). */
export function segmentosCerca({ rej, celda }, p, radio) {
  const vistos = new Set();
  for (let x = Math.floor((p[0] - radio) / celda); x <= Math.floor((p[0] + radio) / celda); x++)
    for (let y = Math.floor((p[1] - radio) / celda); y <= Math.floor((p[1] + radio) / celda); y++)
      for (const s of rej.get(`${x},${y}`) ?? []) vistos.add(s);
  return vistos;
}

/** Segmentos de un anillo con la longitud de borde acumulada: [{ a, b, i, ini, len }] y el perímetro. */
export function segmentosDeAnillo(anillo) {
  const segs = [];
  let acum = 0;
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i], b = anillo[(i + 1) % anillo.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, i, ini: acum, len });
    acum += len;
  }
  return { segs, perimetro: acum };
}

/**
 * Rasteriza la unión de territorios a 1 px (par-impar por línea de barrido en el centro de cada píxel) y
 * devuelve las masas de agua encerradas por tierra: [{ area, cx, cy, vecinos: [ids] }].
 * `apertura` (px): los canales de mar más estrechos que ~2·apertura px no cuentan como salida al océano (cuñas casi cerradas); 0 = conectividad exacta.
 * `anillosPorId`: { id: [anillo,...] }. 4-conectividad; el mar abierto es el que toca el borde del lienzo.
 */
export function aguaEncerrada(anillosPorId, W, H, apertura = 0) {
  const w = Math.ceil(W), h = Math.ceil(H);
  const dueno = new Int16Array(w * h).fill(-1);
  const ids = Object.keys(anillosPorId);
  ids.forEach((id, k) => {
    const filas = Array.from({ length: h }, () => []);
    for (const a of anillosPorId[id]) for (let i = 0; i < a.length; i++) {
      const [x1, y1] = a[i], [x2, y2] = a[(i + 1) % a.length];
      if (y1 === y2) continue;
      const y0 = Math.max(0, Math.ceil(Math.min(y1, y2) - 0.5)), yf = Math.min(h - 1, Math.floor(Math.max(y1, y2) - 0.5));
      for (let y = y0; y <= yf; y++) {
        const yc = y + 0.5;
        if ((y1 > yc) === (y2 > yc)) continue;
        filas[y].push(x1 + ((yc - y1) * (x2 - x1)) / (y2 - y1));
      }
    }
    filas.forEach((xs, y) => {
      xs.sort((p, q) => p - q);
      for (let j = 0; j + 1 < xs.length; j += 2) {
        for (let x = Math.max(0, Math.ceil(xs[j] - 0.5)); x <= Math.min(w - 1, Math.floor(xs[j + 1] - 0.5)); x++) dueno[y * w + x] = k;
      }
    });
  });
  const estado = new Uint8Array(w * h); // 0 = sin visitar, 1 = visitado
  const cola = new Int32Array(w * h);
  const vecinos4 = (p) => {
    const x = p % w, r = [];
    if (x > 0) r.push(p - 1);
    if (x < w - 1) r.push(p + 1);
    if (p >= w) r.push(p - w);
    if (p < w * (h - 1)) r.push(p + w);
    return r;
  };
  // Mar "ancho": píxeles de mar con sus 4 vecinos también de mar (erosión de 1 px), repetida `apertura` veces.
  let ancho = Uint8Array.from(dueno, (d) => (d < 0 ? 1 : 0));
  for (let k = 0; k < apertura; k++) {
    const sig = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) if (ancho[p] && vecinos4(p).every((q) => ancho[q])) sig[p] = 1;
    ancho = sig;
  }
  const inundar = (semillas, alRecorrer, soloAncho = false) => {
    let ini = 0, fin = 0;
    const vale = (q) => dueno[q] < 0 && (!soloAncho || ancho[q]);
    for (const s of semillas) if (!estado[s] && vale(s)) { estado[s] = 1; cola[fin++] = s; }
    while (ini < fin) {
      const p = cola[ini++];
      alRecorrer?.(p);
      for (const q of vecinos4(p)) if (!estado[q] && vale(q)) { estado[q] = 1; cola[fin++] = q; }
    }
  };
  const borde = [];
  for (let x = 0; x < w; x++) borde.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) borde.push(y * w, y * w + w - 1);
  inundar(borde, null, apertura > 0);
  // Se recupera el mar estrecho pegado al océano abierto (dilatación geodésica de `apertura` px).
  for (let k = 0; k < apertura; k++) {
    const nuevos = [];
    for (let p = 0; p < w * h; p++) if (estado[p]) for (const q of vecinos4(p)) if (!estado[q] && dueno[q] < 0) nuevos.push(q);
    for (const q of nuevos) estado[q] = 1;
  }
  const out = [];
  for (let p = 0; p < w * h; p++) {
    if (estado[p] || dueno[p] >= 0) continue;
    let area = 0, sx = 0, sy = 0;
    const vec = new Set();
    inundar([p], (q) => {
      area++; sx += q % w + 0.5; sy += Math.floor(q / w) + 0.5;
      for (const r of vecinos4(q)) if (dueno[r] >= 0) vec.add(ids[dueno[r]]);
    });
    out.push({ area, cx: sx / area, cy: sy / area, vecinos: [...vec].sort() });
  }
  return out;
}
