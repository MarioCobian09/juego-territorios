// Mapas inventados: a partir de unas manchas de tierra, unas zonas y una semilla produce una definición
// con el mismo formato que las escritas a mano (la consume generar.mjs). Mismo resultado con la misma semilla.
// 1) la costa de cada masa es la línea de nivel de un relieve: las manchas le dan la forma general y un ruido
//    fractal, las bahías, penínsulas e islotes; 2) se siembra un punto por territorio, sin llegar a igualarlos;
// 3) cada zona toma los puntos más cercanos a su centro; 4) siembra.mjs reparte la tierra entre los puntos, como en
//    los mapas reales; 5) las masas se unen con rutas de mar.
// Coordenadas en grados [lon, lat], cerca del ecuador para que la proyección casi no deforme.
import pc from "polygon-clipping";
import { area, azar, centroide, dist, enAnillo, enTierra, red, slug, voronoi } from "./geometria.mjs";
import { sembrar } from "./siembra.mjs";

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

/** Ruido suave en el plano, de −1 a 1, con detalle a varias escalas. */
function ruidoFractal(semilla) {
  const valor = (i, j, capa) => azar(semilla + i * 374761 + j * 668265 + capa * 14465)() * 2 - 1;
  const suave = (t) => t * t * (3 - 2 * t);
  const capa = (x, y, n) => {
    const i = Math.floor(x), j = Math.floor(y), u = suave(x - i), v = suave(y - j);
    const arriba = valor(i, j, n) * (1 - u) + valor(i + 1, j, n) * u, abajo = valor(i, j + 1, n) * (1 - u) + valor(i + 1, j + 1, n) * u;
    return arriba * (1 - v) + abajo * v;
  };
  return (x, y, escala, octavas = 4) => {
    let s = 0, a = 1, t = 0;
    for (let n = 0; n < octavas; n++) { s += a * capa((x / escala) * 2 ** n, (y / escala) * 2 ** n, n); t += a; a *= 0.55; }
    return s / t;
  };
}

/** Anillos cerrados donde el relieve pasa por cero (cuadrados marchantes sobre una rejilla). */
function nivelCero(f, [x0, y0, x1, y1], paso) {
  const nx = Math.ceil((x1 - x0) / paso), ny = Math.ceil((y1 - y0) / paso);
  const v = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => (i && j && i < nx && j < ny ? f(x0 + i * paso, y0 + j * paso) || 1e-9 : -1)));
  const sigue = new Map(), punto = new Map();
  const cruce = (i, j, k, l) => {
    const id = `${i},${j},${k},${l}`, t = v[j][i] / (v[j][i] - v[l][k]);
    punto.set(id, red([x0 + (i + (k - i) * t) * paso, y0 + (j + (l - j) * t) * paso]));
    return id;
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    // Se recorre la celda en sentido antihorario: la línea sale por donde se deja la tierra y entra por donde se vuelve a ella.
    const e = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], sale = [], entra = [];
    e.forEach(([a, b], k) => {
      const [c, d] = e[(k + 1) % 4], p = v[b][a] > 0, q = v[d][c] > 0;
      if (p === q) return;
      const id = a < c || b < d ? cruce(a, b, c, d) : cruce(c, d, a, b);
      (p ? sale : entra).push({ id, k });
    });
    for (const s of sale) { const t = entra.sort((a, b) => ((a.k - s.k + 4) % 4) - ((b.k - s.k + 4) % 4)).shift(); sigue.set(s.id, t.id); }
  }
  const anillos = [];
  while (sigue.size) {
    const r = [], primero = sigue.keys().next().value;
    for (let k = primero; sigue.has(k); ) { const n = sigue.get(k); sigue.delete(k); r.push(punto.get(k)); k = n; }
    if (r.length > 3) anillos.push(r);
  }
  return anillos;
}

/** Altura del terreno de una masa: hay tierra donde es positiva. */
function relieveDe(masa, ruido, aspereza) {
  const cerca = ([cx, cy, rx, ry], x, y) => (1 - Math.hypot((x - cx) / rx, (y - cy) / ry)) * Math.min(rx, ry);
  return (x, y) => {
    // El plano se tuerce un poco antes de mirar las manchas: así no se adivinan los óvalos.
    const u = x + ruido(x + 300, y, 16, 2) * 5 * aspereza, w = y + ruido(x, y + 300, 16, 2) * 4 * aspereza;
    const tierra = Math.max(...masa.manchas.map((m) => cerca(m, u, w))) + ruido(x, y, 9) * 6.5 * aspereza;
    const agua = Math.max(-99, ...masa.lagos.map((m) => cerca(m, u, w))) + ruido(x + 500, y, 6, 3) * 2.5 * aspereza;
    return Math.min(tierra, -agua);
  };
}

/** La tierra de una masa: una pieza principal con su costa irregular y los islotes que queden alrededor. */
function tierraNatural(masa, suyo, otros) {
  // Entre dos masas queda siempre un brazo de mar.
  const relieve = (x, y) => { const v = suyo(x, y); return v <= 0 ? v : Math.min(v, v - Math.max(-99, ...otros.map((g) => g(x, y))) - 1.4); };
  const c = masa.manchas.reduce((k, [x, y, rx, ry]) => [Math.min(k[0], x - rx - 8), Math.min(k[1], y - ry - 8), Math.max(k[2], x + rx + 8), Math.max(k[3], y + ry + 8)], [99, 99, -99, -99]);
  const anillos = nivelCero(relieve, c, 0.4).map((r) => ({ r, a: Math.abs(area(r)), fuera: area(r) > 0 }));
  const grandes = anillos.filter((x) => x.fuera).sort((a, b) => b.a - a.a);
  const principal = grandes[0].r;
  const huecos = anillos.filter((x) => !x.fuera && x.a > 7 && enAnillo(x.r[0], principal));
  const cerrado = (r) => [...r, r[0]];
  // Los islotes van con la costa de enfrente; los muy pequeños no se verían.
  return [[cerrado(principal), ...huecos.map((x) => cerrado(x.r))], ...grandes.slice(1, 6).filter((x) => x.a > 1.6).map((x) => [cerrado(x.r)])];
}

/** Un punto por territorio: se separan unas pocas vueltas, para que no queden ni amontonados ni todos iguales. */
function repartir(principal, n, rnd, vueltas) {
  const caja = principal[0].reduce((c, [x, y]) => [Math.min(c[0], x), Math.min(c[1], y), Math.max(c[2], x), Math.max(c[3], y)], [99, 99, -99, -99]);
  let sitios = [];
  while (sitios.length < n) { const p = [caja[0] + rnd() * (caja[2] - caja[0]), caja[1] + rnd() * (caja[3] - caja[1])]; if (enTierra(p, [principal])) sitios.push(p); }
  for (let k = 0; k < vueltas; k++) sitios = voronoi(sitios).map((c, i) => {
    const r = pc.intersection([[[...c.map((v) => v.p), c[0].p]]], [principal]).map((p) => p[0]).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
    const q = r ? centroide(r.slice(0, -1)) : sitios[i];
    return enTierra(q, [principal]) ? q : sitios[i];
  });
  return sitios;
}

/** Rutas de mar: los pares de territorios más cercanos entre dos masas, sin repetir ninguno. */
const rutasDe = (o, masaDe) => (celdas) => (o.rutas ?? []).flatMap(([a, b, n = 1]) => {
  const pares = [];
  for (const c of celdas.filter((x) => masaDe.get(x.id) === a)) for (const d of celdas.filter((x) => masaDe.get(x.id) === b)) {
    let mejor = [Infinity];
    for (const p of c.suelo.flatMap((x) => x[0])) for (const q of d.suelo.flatMap((x) => x[0])) { const l = dist(p, q); if (l < mejor[0]) mejor = [l, p, q]; }
    pares.push([...mejor, c.id, d.id]);
  }
  const usados = new Set(), salida = [];
  for (const [, p, q, c, d] of pares.sort((x, y) => x[0] - y[0])) {
    if (salida.length === n || usados.has(c) || usados.has(d)) continue;
    salida.push([c, d, [p, q]]);
    usados.add(c).add(d);
  }
  return salida;
});

/** Un intento con una semilla de reparto; lanza un error si el mapa no vale. */
function intentar(o, tierras, semilla) {
  const rnd = azar(semilla);
  const territorios = [], masaDe = new Map();
  o.masas.forEach((masa, i) => {
    const cupo = masa.zonas.map((z) => z.nombres.length), n = cupo.reduce((a, b) => a + b, 0);
    const sitios = repartir(tierras[i][0], n, rnd, o.vueltas ?? 5), zona = Array(n).fill(-1);
    // Tierra en anillo: las zonas van una tras otra dando la vuelta, desde el ángulo pedido.
    if (masa.vuelta !== undefined) {
      const giro = ([x, y]) => ((Math.atan2(y, x) * 180) / Math.PI - masa.vuelta + 720) % 360;
      let z = 0;
      for (const [, k] of sitios.map((s, k) => [giro(s), k]).sort((a, b) => a[0] - b[0])) { while (cupo[z] === 0) z++; zona[k] = z; cupo[z]--; }
    }
    // Zonas: pares (punto, centro de zona) del más cercano al más lejano, con cupo.
    for (const [, k, z] of sitios.flatMap((s, k) => masa.zonas.map((q, z) => [dist(s, q.centro), k, z])).sort((a, b) => a[0] - b[0])) if (zona[k] < 0 && cupo[z] > 0) { zona[k] = z; cupo[z]--; }
    // Nombres de oeste a este dentro de su zona.
    masa.zonas.forEach((z, q) => sitios.filter((_, k) => zona[k] === q).sort((a, b) => a[0] - b[0]).forEach((s, k) => { const id = slug(z.nombres[k]); masaDe.set(id, masa.id); territorios.push({ id, nombre: z.nombres[k], zona: z.id, en: [s] }); }));
  });
  const zonas = o.masas.flatMap((m) => m.zonas);
  const mapa = sembrar({
    id: o.id, nombre: o.nombre, version: 2, frontera: o.frontera ?? 1.5, aire: 3.4, alcance: 9, baile: 0.9, rondas: 4, holgura: 1.35, cos: 1, quiebre: 0.42, semilla,
    tierra: { hecha: tierras.flat() }, zonas, territorios, mar: rutasDe(o, masaDe),
    estilo: { pesoMinimo: 14, ...(o.lagosPx ? { mares: o.lagosPx } : {}), ...o.estilo }, mares: o.mares,
  });
  const tam = mapa.territories.map((t) => Math.max(...t.src[0].multi.map((p) => Math.abs(area(p[0].slice(0, -1))))));
  const chico = tam.findIndex((a) => a < (o.areaMin ?? 14) * ALTO);
  if (chico >= 0) throw new Error(`${mapa.territories[chico].id} es demasiado pequeño (${tam[chico].toFixed(1)})`);
  // Ni tiras: 4πA/P² (1 = círculo), con margen porque la costa quebrada alarga el perímetro.
  const forma = (r) => (4 * Math.PI * Math.abs(area(r))) / r.reduce((s, p, i) => s + dist(p, r[(i + 1) % r.length]), 0) ** 2;
  for (const t of mapa.territories) {
    const r = t.src[0].multi.map((p) => p[0].slice(0, -1)).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))[0];
    if (forma(r) < (o.forma ?? 0.3)) throw new Error(`${t.id} es demasiado estrecho (${forma(r).toFixed(2)})`);
  }
  // Cada zona, de una pieza.
  for (const z of zonas) {
    const suyas = new Set(territorios.filter((t) => t.zona === z.id).map((t) => t.id)), cola = [[...suyas][0]], vis = new Set(cola);
    while (cola.length) { const c = cola.pop(); for (const [a, b, m] of mapa.links) for (const v of a === c ? [b] : b === c ? [a] : []) if (!m && suyas.has(v) && !vis.has(v)) { vis.add(v); cola.push(v); } }
    if (vis.size !== suyas.size) throw new Error(`la zona ${z.id} sale partida`);
  }
  return { ...mapa, semilla };
}

export function crearFicticio(opciones) {
  const o = achatar(opciones);
  const ruido = ruidoFractal(o.semilla * 7919);
  const relieves = o.masas.map((m) => relieveDe(m, ruido, o.aspereza ?? 1));
  const tierras = o.masas.map((m, i) => tierraNatural(m, relieves[i], relieves.filter((_, j) => j !== i)));
  for (let k = 0; k < 60; k++) {
    try {
      return intentar(o, tierras, (o.reparto ?? o.semilla) + k);
    } catch (e) {
      if (process.env.DEPURA) console.log(`${o.id} ${(o.reparto ?? o.semilla) + k}: ${e.message}`);
    }
  }
  throw new Error(`${o.id}: ninguna semilla dio un mapa válido`);
}
