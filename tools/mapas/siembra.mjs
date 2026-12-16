// Mapas sembrados: reparte tierra real (Natural Earth) entre territorios a partir de puntos semilla. Cada trozo
// de tierra es del territorio cuya semilla queda más cerca, con fronteras de aspecto natural; varias semillas
// dan formas alargadas. Las semillas solo reclaman la masa de tierra (isla) en la que están.
// Devuelve una definición con el mismo formato que las escritas a mano (la consume generar.mjs).
import fs from "node:fs";
import { feature } from "topojson-client";
import pc from "polygon-clipping";
import { area, azar, bonosYPlacas, centroide, dist, enTierra, largoEnTierra, quebrar, red, voronoi } from "./geometria.mjs";

const cerrar = (r) => [...r, r[0]];
const mayorAnillo = (m) => [...m].sort((a, b) => Math.abs(area(b[0])) - Math.abs(area(a[0])));

/** Tierra de unos países, recortada a una caja [lon0, lat0, lon1, lat1]. */
function tierraDe({ detalle = "50m", paises, caja, recorte, mas = [], sin = [] }) {
  const topo = JSON.parse(fs.readFileSync(new URL(`node_modules/world-atlas/countries-${detalle}.json`, import.meta.url), "utf8"));
  const todos = new Map(feature(topo, topo.objects.countries).features.map((f) => [f.properties.name, f.geometry]));
  const [x0, y0, x1, y1] = caja;
  const marco = [[[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]]];
  const trozos = paises.flatMap((n) => {
    const g = todos.get(n);
    if (!g) throw new Error(`País no encontrado: ${n}`);
    // Los anillos que cruzan el antimeridiano se llevan a un solo lado.
    const cruza = (r) => r.some((p, i) => i && Math.abs(p[0] - r[i - 1][0]) > 180);
    const m = (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((p) => (cruza(p[0]) ? p.map((r) => r.map(([x, y]) => [x < 0 && x0 > -100 ? x + 360 : x, y])) : p));
    return [pc.intersection(m.filter((p) => p[0].some(([x, y]) => x > x0 - 1 && x < x1 + 1 && y > y0 - 1 && y < y1 + 1)).map((p) => p.map((r) => r.map(([x, y]) => [x > 170 && x0 < -100 ? x - 360 : x, y]))), marco)];
  }).filter((m) => m.length);
  let tierra = pc.union(...trozos);
  // recorte: borde del mapa tierra adentro, con aspecto de costa en vez de un corte recto.
  if (recorte) tierra = pc.intersection(tierra, [[cerrar(recorte.flatMap((p, i) => quebrar(p, recorte[(i + 1) % recorte.length], 0.2, 4).slice(0, -1)))]]);
  // mas: entrantes de mar tan estrechos que a esta escala serían una grieta; se rellenan.
  for (const q of mas) tierra = pc.union(tierra, [[cerrar(q)]]);
  for (const q of sin) tierra = pc.difference(tierra, [[cerrar(q)]]);
  return tierra;
}

/** Largo de la frontera común: lados cuyos dos extremos están en los dos contornos. */
function fronteraComun(a, b) {
  const llave = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
  const en = new Set(b.flat(2).map(llave));
  let l = 0;
  for (const poly of a) for (const r of poly) for (let i = 1; i < r.length; i++) if (en.has(llave(r[i - 1])) && en.has(llave(r[i]))) l += dist(r[i - 1], r[i]);
  return l;
}

/** Fronteras cortas de un reparto, medidas sobre las celdas sin dibujarlas (rápido: sirve para buscar). */
function tantear(o, tierra, semillas) {
  const largo = new Map();
  for (const masa of tierra) {
    const suyas = semillas.filter((s) => s.masa === masa);
    if (new Set(suyas.map((s) => s.i)).size < 2) continue;
    voronoi(suyas.map((s) => s.p), [-400, -200, 400, 200]).forEach((c, n) => c.forEach((v, j) => {
      if (v.v < n || suyas[v.v].i === suyas[n].i) return;
      const [a, b] = [suyas[n].i, suyas[v.v].i].sort((x, y) => x - y), l = largoEnTierra(v.p, c[(j + 1) % c.length].p, [o.gruesa.get(masa)]);
      if (l > 0) largo.set(a * 1000 + b, (largo.get(a * 1000 + b) ?? 0) + l);
    }));
  }
  return [...largo].filter(([, l]) => l < o.frontera * (o.holgura ?? 1.1)).map(([k, l]) => ({ a: Math.floor(k / 1000), b: k % 1000, l }));
}

function intentar(o, tierra, semillas) {
  const tiene = o.territorios.map(() => []);
  const sueltas = [];
  const usadas = new Set();
  for (const masa of tierra) {
    const suyas = semillas.filter((s) => s.masa === masa);
    if (suyas.length === 0) { sueltas.push(masa); continue; }
    suyas.forEach((s) => usadas.add(s));
    if (new Set(suyas.map((s) => s.i)).size === 1) { tiene[suyas[0].i].push([masa]); continue; }
    const puntos = suyas.map((s) => s.p);
    const celdas = voronoi(puntos, [-400, -200, 400, 200]);
    const porDueño = new Map();
    celdas.forEach((c, n) => {
      if (c.length < 3) return;
      // Entre dos semillas del mismo territorio no hay frontera que dibujar.
      const anillo = c.flatMap((v, j) => { const q = c[(j + 1) % c.length]; return v.v >= 0 && suyas[v.v].i === suyas[n].i ? [red(v.p)] : quebrar(red(v.p), red(q.p), o.quiebre ?? 0.34, 4).slice(0, -1); });
      const d = suyas[n].i;
      if (!porDueño.has(d)) porDueño.set(d, []);
      porDueño.get(d).push([[cerrar(anillo)]]);
    });
    const trozos = [];
    for (const [d, cs] of porDueño) {
      const [principal, ...resto] = mayorAnillo(pc.intersection(pc.union(...cs), [masa]));
      tiene[d].push([principal]);
      for (const r of resto) trozos.push({ d, r });
    }
    // Un trozo al otro lado de una bahía es del vecino con el que comparte más frontera.
    for (const { d, r } of trozos) {
      const mejor = [...porDueño.keys()].map((e) => [fronteraComun([r], tiene[e].at(-1)), e]).sort((a, b) => b[0] - a[0])[0];
      const e = mejor[0] > 0 ? mejor[1] : d;
      tiene[e].push(...[pc.union(tiene[e].pop(), [r])]);
    }
  }
  const huerfanas = semillas.filter((s) => !usadas.has(s));
  if (huerfanas.length) throw new Error(`${o.id}: semillas en el mar: ${huerfanas.map((s) => `${o.territorios[s.i].id} (${(s.p[0] / o.cos).toFixed(2)}, ${s.p[1]})`).join(", ")}`);
  const suelo = tiene.map((ms) => ms.flat());
  const links = [], malas = [];
  for (let a = 0; a < suelo.length; a++) for (let b = a + 1; b < suelo.length; b++) {
    const l = fronteraComun(suelo[a], suelo[b]);
    if (l === 0) continue;
    if (l < o.frontera) malas.push({ a, b, l });
    links.push([o.territorios[a].id, o.territorios[b].id]);
  }
  // Islas sin semilla: del territorio de la semilla más cercana, o fuera del mapa si quedan lejos.
  for (const masa of sueltas) {
    const c = centroide(masa[0].slice(0, -1));
    const s = semillas.map((x) => [dist(x.p, c), x.i]).sort((x, y) => x[0] - y[0])[0];
    if (s[0] < (o.alcance ?? 2)) suelo[s[1]].push(masa);
  }
  return { suelo, links, malas };
}

export function sembrar(o) {
  const [, y0, , y1] = o.tierra.caja ?? [0, 0, 0, 0];
  o.cos = o.cos ?? Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
  // `hecha`: la tierra ya viene dibujada (mapas inventados).
  const real = o.tierra.hecha ?? tierraDe(o.tierra);
  // Se quitan los vértices y los islotes que a esta escala no se verían: todo va mucho más rápido.
  const fino = (r) => { const s = [r[0]]; for (const p of r) if (dist(p, s.at(-1)) > o.frontera / 9) s.push(p); return s.length > 3 ? cerrar(dist(s.at(-1), s[0]) > o.frontera / 9 ? s : s.slice(0, -1)) : []; };
  const tierra = pc.union(real.map((p) => p.map((r) => fino(r.map(([x, y]) => [x * o.cos, y]))).filter((r) => r.length > 3)).filter((p) => p.length && Math.abs(area(p[0])) > o.frontera ** 2 / 6));
  // Para buscar basta una costa aproximada.
  const tosco = (r) => r.filter((p, i) => i === 0 || i === r.length - 1 || i % Math.max(1, Math.ceil(r.length / 160)) === 0);
  o.gruesa = new Map(tierra.map((m) => [m, m.map(tosco)]));
  let semillas = o.territorios.flatMap((t, i) => t.en.map((q) => { const p = [q[0] * o.cos, q[1]]; return { i, p, masa: tierra.find((m) => enTierra(p, [m])) }; }));
  // Una frontera muy corta no se ve y no se sabe quién es vecino de quién: se mueven un poco las semillas de los
  // territorios afectados, quedándose con cada cambio que mejora, hasta que no quede ninguna.
  const nota = (malas) => malas.reduce((n, m) => n + 2 - m.l / o.frontera, 0);
  const rnd = azar(o.semilla ?? 1);
  const baile = o.baile ?? 0.25;
  let mejor = null;
  for (let vez = 0; vez < (o.rondas ?? 12); vez++) {
    let malas = mejor?.malas ?? tantear(o, tierra, semillas);
    for (let k = 0; k < 3000 && malas.length; k++) {
      const m = malas[Math.floor(rnd() * malas.length)], salto = baile * (0.3 + rnd());
      const cerca = semillas.filter((x) => x.i === m.a || x.i === m.b).map((x) => x.p);
      const otras = semillas.map((x) => {
        if (!x.masa || !cerca.some((p) => dist(p, x.p) < baile * 5) || rnd() < 0.4) return x;
        const p = [x.p[0] + (rnd() - 0.5) * salto, x.p[1] + (rnd() - 0.5) * salto];
        return enTierra(p, [x.masa]) ? { ...x, p } : x;
      });
      const r = tantear(o, tierra, otras);
      if (nota(r) > nota(malas)) continue;
      malas = r;
      semillas = otras;
    }
    mejor = intentar(o, tierra, semillas);
    if (process.env.DEPURA) console.log(vez, malas.length, mejor.malas.map((m) => `${o.territorios[m.a].id}–${o.territorios[m.b].id} ${m.l.toFixed(2)}`).join(", "));
    if (!mejor.malas.length) break;
  }
  if (mejor.malas.length) throw new Error(`${o.id}: fronteras demasiado cortas: ${mejor.malas.map((m) => `${o.territorios[m.a].id}–${o.territorios[m.b].id} ${m.l.toFixed(2)}`).join(", ")}`);
  const { suelo, links } = mejor;
  const volver = ([x, y]) => [x / o.cos, y];
  const celdas = o.territorios.map((t, i) => {
    const principal = mayorAnillo(suelo[i])[0][0].slice(0, -1);
    return { ...t, zona: o.zonas.find((z) => z.id === t.zona), sitio: centroide(principal), anillo: principal, suelo: suelo[i] };
  });
  const porId = new Map(celdas.map((c) => [c.id, c]));
  for (const c of celdas) if (!c.zona) throw new Error(`${o.id}: zona desconocida en ${c.id}`);
  // Rutas de mar: entre los dos puntos de costa más cercanos, o los que se pidan.
  const mar = typeof o.mar === "function" ? o.mar(celdas) : (o.mar ?? []);
  for (const [a, b, ptos] of mar) {
    const A = porId.get(a), B = porId.get(b);
    if (!A || !B) throw new Error(`${o.id}: ruta con un territorio que no existe: ${a}–${b}`);
    if (links.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) throw new Error(`${o.id}: ${a} y ${b} ya se tocan por tierra`);
    let m = [Infinity];
    if (!ptos) for (const p of A.suelo.flatMap((x) => x[0])) for (const q of B.suelo.flatMap((x) => x[0])) { const l = dist(p, q); if (l < m[0]) m = [l, volver(p), volver(q)]; }
    links.push([a, b, { sea: ptos ?? [m[1], m[2]] }]);
  }
  const { continents, bonusBadges } = bonosYPlacas(celdas, o.zonas, links, o.aire);
  for (const z of o.zonas) bonusBadges[z.id] = z.placa ?? volver(bonusBadges[z.id]);
  return {
    meta: { id: o.id, name: o.nombre, version: o.version ?? 1 },
    estilo: { chaikin: false, suavidad: 0, pesoMinimo: 22, tolFrontera: 3.5, segmentoMaximo: 420, ...o.estilo },
    continents,
    territories: celdas.map((c) => ({ id: c.id, name: c.nombre, continent: c.zona.id, src: [{ multi: c.suelo.map((p) => p.map((r) => r.map(volver))) }] })),
    links,
    labelOverrides: o.etiquetas ?? {},
    bonusBadges,
    oceans: o.mares ?? [],
  };
}
