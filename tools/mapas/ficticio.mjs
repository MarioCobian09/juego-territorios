// Mapas inventados: a partir de unas manchas de tierra, unas zonas y una semilla produce una definición
// con el mismo formato que las escritas a mano (la consume generar.mjs). Mismo resultado con la misma semilla.
// 1) cada masa de tierra es una unión de elipses con costa irregular; 2) los territorios son celdas de Voronoi
// relajadas; 3) cada zona toma las celdas más cercanas a su centro; 4) las masas se unen con rutas de mar.
// Coordenadas en grados [lon, lat], cerca del ecuador para que la proyección casi no deforme.
import pc from "polygon-clipping";

/** Generador determinista (mulberry32). */
export function azar(semilla) {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const red = (p) => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function centroide(r) {
  let a = 0, x = 0, y = 0;
  r.forEach((p, i) => { const q = r[(i + 1) % r.length], f = p[0] * q[1] - q[0] * p[1]; a += f; x += (p[0] + q[0]) * f; y += (p[1] + q[1]) * f; });
  return [x / (3 * a), y / (3 * a)];
}
const enAnillo = ([x, y], r) => {
  let d = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) d = !d;
  return d;
};
const enTierra = (p, m) => m.some((poly) => enAnillo(p, poly[0]) && !poly.slice(1).some((h) => enAnillo(p, h)));

/** Elipse con costa irregular: suma de ondas de distinta frecuencia. */
function mancha([cx, cy, rx, ry], rnd, aspereza) {
  const ondas = [2, 3, 5, 8, 13].map((f) => [f, (rnd() - 0.5) * 2 * aspereza / Math.sqrt(f / 2), rnd() * 6.283]);
  const r = Array.from({ length: 120 }, (_, i) => {
    const t = (i / 120) * 2 * Math.PI;
    const k = ondas.reduce((s, [f, a, d]) => s + a * Math.sin(f * t + d), 1);
    return red([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]);
  });
  return [[[...r, r[0]]]];
}

/** Celdas de Voronoi por recorte con mediatrices; cada lado recuerda su vecino. */
function voronoi(sitios) {
  return sitios.map((s, i) => {
    let celda = [[-95, -60], [95, -60], [95, 60], [-95, 60]].map((p) => ({ p, v: -1 }));
    const orden = sitios.map((q, j) => [dist(s, q), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]);
    for (const [d, j] of orden) {
      if (d / 2 > Math.max(...celda.map((c) => dist(c.p, s)))) break;
      const q = sitios[j], m = [(s[0] + q[0]) / 2, (s[1] + q[1]) / 2], n = [q[0] - s[0], q[1] - s[1]];
      const lado = (p) => (p[0] - m[0]) * n[0] + (p[1] - m[1]) * n[1];
      const nueva = [];
      celda.forEach((a, k) => {
        const b = celda[(k + 1) % celda.length], la = lado(a.p), lb = lado(b.p);
        const corte = () => { const t = la / (la - lb); return [a.p[0] + t * (b.p[0] - a.p[0]), a.p[1] + t * (b.p[1] - a.p[1])]; };
        if (la <= 0) { nueva.push(a); if (lb > 0) nueva.push({ p: corte(), v: j }); }
        else if (lb <= 0) nueva.push({ p: corte(), v: a.v });
      });
      celda = nueva;
    }
    return celda;
  });
}

/** Frontera con forma natural: mismo trazo visto desde los dos lados. */
function quebrar(a, b) {
  const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a];
  const rnd = azar(Math.round(p[0] * 971 + p[1] * 7919 + q[0] * 104729 + q[1] * 1299709));
  let l = [p, q];
  for (let n = 0; n < 3; n++) l = l.flatMap((u, i) => {
    const v = l[i + 1];
    if (!v) return [u];
    const k = (rnd() - 0.5) * 0.26;
    return [u, red([(u[0] + v[0]) / 2 - (v[1] - u[1]) * k, (u[1] + v[1]) / 2 + (v[0] - u[0]) * k])];
  });
  return p === a ? l : l.reverse();
}

const largoEnTierra = (a, b, m) => { const N = 40; let n = 0; for (let i = 0; i <= N; i++) if (enTierra([a[0] + ((b[0] - a[0]) * i) / N, a[1] + ((b[1] - a[1]) * i) / N], m)) n++; return (n / (N + 1)) * dist(a, b); };

/** Frontera más corta que se acepta entre dos territorios (grados; 1° ≈ 13 px). */
const FRONTERA_MIN = 1.4;
/** Forma mínima de un territorio (4πA/P²; 1 = círculo): descarta franjas delgadas. */
const FORMA_MIN = 0.5;
/** Achata el mapa para que llene una pantalla apaisada. */
const ALTO = 0.8;
const achatar = (o) => ({
  ...o,
  masas: o.masas.map((m) => ({
    ...m,
    manchas: m.manchas.map(([x, y, rx, ry]) => [x, y * ALTO, rx, ry * ALTO]),
    lagos: (m.lagos ?? []).map(([x, y, rx, ry]) => [x, y * ALTO, rx, ry * ALTO]),
    zonas: m.zonas.map((z) => ({ ...z, centro: [z.centro[0], z.centro[1] * ALTO] })),
  })),
  mares: (o.mares ?? []).map((m) => ({ ...m, at: [m.at[0], m.at[1] * ALTO] })),
});
const perimetro = (r) => r.reduce((s, p, i) => s + dist(p, r[(i + 1) % r.length]), 0);

/** Un intento con una semilla; null si sale una frontera ambigua o una zona partida. */
function intentar(o, semilla) {
  const rnd = azar(semilla);
  const celdas = [];
  const tierraFija = azar(o.semilla);
  for (const masa of o.masas) {
    let tierra = pc.union(...masa.manchas.map((m) => mancha(m, tierraFija, o.aspereza ?? 0.11)));
    for (const l of masa.lagos ?? []) tierra = pc.difference(tierra, mancha(l, tierraFija, 0.08));
    const n = masa.zonas.reduce((s, z) => s + z.nombres.length, 0);
    const caja = tierra.flat(2).reduce((c, [x, y]) => [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)], [99, 99, -99, -99]);
    let sitios = [];
    while (sitios.length < n) { const p = [caja[0] + rnd() * (caja[2] - caja[0]), caja[1] + rnd() * (caja[3] - caja[1])]; if (enTierra(p, tierra)) sitios.push(p); }
    const recorte = (c) => pc.intersection([[[...c.map((v) => v.p), c[0].p]]], tierra).map((p) => p[0]).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
    for (let k = 0; k < 14; k++) sitios = voronoi(sitios).map((c, i) => { const r = recorte(c); return r ? centroide(r) : sitios[i]; });
    const vor = voronoi(sitios), base = celdas.length;
    // Zonas: pares (celda, centro de zona) del más cercano al más lejano, con cupo.
    const cupo = masa.zonas.map((z) => z.nombres.length), zona = Array(n).fill(-1);
    for (const [, i, z] of sitios.flatMap((s, i) => masa.zonas.map((q, z) => [dist(s, q.centro), i, z])).sort((a, b) => a[0] - b[0])) if (zona[i] < 0 && cupo[z] > 0) { zona[i] = z; cupo[z]--; }
    for (let i = 0; i < n; i++) {
      const vecinos = [];
      for (let k = 0; k < vor[i].length; k++) {
        const { p, v } = vor[i][k], q = vor[i][(k + 1) % vor[i].length].p;
        if (v < 0) continue;
        const l = largoEnTierra(p, q, tierra);
        if (l > 0 && l < (o.frontera ?? FRONTERA_MIN)) return null;
        if (l > 0) vecinos.push(base + v);
      }
      const anillo = vor[i].flatMap((c, k) => quebrar(red(c.p), red(vor[i][(k + 1) % vor[i].length].p)).slice(0, -1));
      const trozos = pc.intersection([[[...anillo, anillo[0]]]], tierra).map((p) => p[0]).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
      if (!trozos.length || Math.abs(area(trozos[0])) < (o.areaMin ?? 14) * ALTO) return null;
      if ((4 * Math.PI * Math.abs(area(trozos[0]))) / perimetro(trozos[0]) ** 2 < (o.forma ?? FORMA_MIN)) return null;
      celdas.push({ masa, zona: masa.zonas[zona[i]], sitio: centroide(trozos[0]), anillo: trozos[0], vecinos });
    }
  }
  // Cada zona, de una pieza.
  for (const masa of o.masas) for (const z of masa.zonas) {
    const suyas = celdas.flatMap((c, i) => (c.zona === z ? [i] : [])), vis = new Set([suyas[0]]), cola = [suyas[0]];
    while (cola.length) for (const v of celdas[cola.pop()].vecinos) if (celdas[v].zona === z && !vis.has(v)) { vis.add(v); cola.push(v); }
    if (vis.size !== suyas.length) return null;
  }
  return celdas;
}

const slug = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function crearFicticio(opciones) {
  const o = achatar(opciones);
  let celdas = null, semilla = o.semilla;
  for (let k = 0; k < 3000 && !celdas; k++) celdas = intentar(o, (semilla = (o.reparto ?? o.semilla) + k));
  if (!celdas) throw new Error(`${o.id}: ninguna semilla dio un mapa válido`);
  const zonas = o.masas.flatMap((m) => m.zonas);
  // Nombres de oeste a este dentro de su zona.
  for (const z of zonas) celdas.filter((c) => c.zona === z).sort((a, b) => a.sitio[0] - b.sitio[0]).forEach((c, i) => { c.nombre = z.nombres[i]; c.id = slug(z.nombres[i]); });
  const links = [];
  celdas.forEach((c, i) => c.vecinos.forEach((v) => { if (v > i) links.push([c.id, celdas[v].id]); }));
  // Rutas de mar: los pares de celdas más cercanos entre dos masas, sin repetir territorio.
  for (const [a, b, n = 1] of o.rutas ?? []) {
    const pares = [];
    for (const c of celdas.filter((x) => x.masa.id === a)) for (const d of celdas.filter((x) => x.masa.id === b)) {
      let mejor = [Infinity];
      for (const p of c.anillo) for (const q of d.anillo) { const l = dist(p, q); if (l < mejor[0]) mejor = [l, p, q]; }
      pares.push([...mejor, c, d]);
    }
    const usados = new Set();
    let van = 0;
    for (const [, p, q, c, d] of pares.sort((x, y) => x[0] - y[0])) {
      if (van === n || usados.has(c) || usados.has(d)) continue;
      links.push([c.id, d.id, { sea: [p, q] }]);
      usados.add(c).add(d); van++;
    }
  }
  const zonaDe = new Map(celdas.map((c) => [c.id, c.zona]));
  const continents = zonas.map((z) => {
    const dentro = celdas.filter((c) => c.zona === z);
    // Bono: crece con el tamaño y con los territorios por los que se puede entrar.
    const puertas = new Set(links.flatMap(([a, b]) => (zonaDe.get(a) === z) !== (zonaDe.get(b) === z) ? [zonaDe.get(a) === z ? a : b] : []));
    return { id: z.id, name: z.nombre, bonus: Math.max(2, Math.round(dentro.length * 0.35 + puertas.size * 0.45)), color: z.color };
  });
  // Placa «+N»: el hueco más cercano al centro de la zona, mejor en el mar y lejos de las insignias.
  const bonusBadges = {}, puestas = [];
  const todas = celdas.flatMap((c) => c.anillo.flatMap((p) => [p]));
  const [x0, y0, x1, y1] = [Math.min(...todas.map((p) => p[0])), Math.min(...todas.map((p) => p[1])), Math.max(...todas.map((p) => p[0])), Math.max(...todas.map((p) => p[1]))];
  for (const z of zonas) {
    const c = celdas.filter((k) => k.zona === z).reduce((s, k, _, l) => [s[0] + k.sitio[0] / l.length, s[1] + k.sitio[1] / l.length], [0, 0]);
    let mejor = [Infinity];
    for (let x = x0 + 2; x < x1 - 2; x += 0.8) for (let y = y0 - 1; y < y1 + 1; y += 0.8) {
      const p = [x, y];
      if (celdas.some((k) => dist(k.sitio, p) < 3.4) || puestas.some((q) => dist(q, p) < 5)) continue;
      const nota = dist(p, c) + (celdas.some((k) => enAnillo(p, k.anillo)) ? 7 : 0);
      if (nota < mejor[0]) mejor = [nota, p];
    }
    bonusBadges[z.id] = mejor[1]; puestas.push(mejor[1]);
  }
  return {
    meta: { id: o.id, name: o.nombre, version: 1 },
    estilo: { pesoMinimo: 10, segmentoMaximo: 220, ...(o.lagosPx ? { mares: o.lagosPx } : {}) },
    continents,
    territories: zonas.flatMap((z) => celdas.filter((c) => c.zona === z).map((c) => ({ id: c.id, name: c.nombre, continent: z.id, src: [{ tierra: c.anillo }] }))),
    links,
    labelOverrides: {},
    bonusBadges,
    oceans: o.mares ?? [],
    semilla,
  };
}
