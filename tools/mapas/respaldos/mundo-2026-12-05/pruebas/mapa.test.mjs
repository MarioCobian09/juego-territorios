// Pruebas estáticas del mapa generado (no necesitan navegador).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { leerSvg, leerDatos, rutaSvg, extraerGrupo, atributos, pathsDeGrupo, parsearD, puntoDentro, distanciaMinima, areaAnillo, anguloEnVertice, extremosRuta, autoproximidades, cercanoEnSegmento, rejillaDeSegmentos, segmentosCerca, segmentosDeAnillo, aguaEncerrada } from "./svg.mjs";
import { territories as defTerritorios } from "../mundo.def.mjs";

const svg = leerSvg();
const datos = leerDatos();
const { width: W, height: H } = datos;
const terrs = pathsDeGrupo(svg, "territorios");
const anillosDe = Object.fromEntries(terrs.map((p) => [p.attrs.id, parsearD(p.d)]));
const ids = datos.territories.map((t) => t.id);

test("el viewBox del SVG es 0 0 W H con las medidas de datos.json", () => {
  const vb = /<svg\b[^>]*viewBox="([^"]*)"/.exec(svg)?.[1];
  assert.equal(vb, `0 0 ${W} ${H}`);
});

test("hay un path.territorio por territorio, con ids de la definición y continente correcto", () => {
  const clases = terrs.filter((p) => /(^|\s)territorio(\s|$)/.test(p.attrs.class ?? ""));
  assert.equal(clases.length, datos.territories.length, "cantidad de path.territorio");
  assert.equal(datos.territories.length, 45);
  const idsSvg = clases.map((p) => p.attrs.id);
  assert.equal(new Set(idsSvg).size, idsSvg.length, "ids duplicados en el SVG");
  assert.deepEqual([...idsSvg].sort(), defTerritorios.map((t) => t.id).sort(), "ids del SVG vs mundo.def.mjs");
  assert.deepEqual([...ids].sort(), defTerritorios.map((t) => t.id).sort(), "ids de datos.json vs mundo.def.mjs");
  const mal = datos.territories.filter((t) => clases.find((p) => p.attrs.id === t.id)?.attrs["data-continente"] !== t.continent).map((t) => t.id);
  assert.deepEqual(mal, [], `territorios con data-continente incorrecto: ${mal.join(", ")}`);
});

test("los enlaces son válidos, sin duplicados, conexos y los de mar tienen ruta dibujada", () => {
  const set = new Set(ids);
  const huerfanos = datos.links.flatMap(([a, b]) => [a, b]).filter((x) => !set.has(x));
  assert.deepEqual(huerfanos, [], `extremos inexistentes: ${huerfanos.join(", ")}`);
  const vistos = new Set(), dup = [];
  for (const [a, b] of datos.links) {
    const k = [a, b].sort().join("|");
    if (vistos.has(k)) dup.push(k);
    vistos.add(k);
  }
  assert.deepEqual(dup, [], `enlaces duplicados: ${dup.join(", ")}`);
  const ady = Object.fromEntries(ids.map((i) => [i, []]));
  for (const [a, b] of datos.links) { ady[a]?.push(b); ady[b]?.push(a); }
  const vis = new Set([ids[0]]), cola = [ids[0]];
  while (cola.length) for (const v of ady[cola.shift()] ?? []) if (!vis.has(v)) { vis.add(v); cola.push(v); }
  assert.deepEqual(ids.filter((i) => !vis.has(i)), [], "territorios inalcanzables (grafo no conexo)");
  const rutas = new Set(pathsDeGrupo(svg, "rutas").map((p) => p.attrs["data-ruta"]));
  const sinRuta = datos.links.filter(([a, b, t]) => t === "mar" && !rutas.has(`${a}|${b}`) && !rutas.has(`${b}|${a}`)).map(([a, b]) => `${a}|${b}`);
  assert.deepEqual(sinRuta, [], `enlaces de mar sin path[data-ruta]: ${sinRuta.join(", ")}`);
});

test("las fronteras terrestres siguen intactas (vértices a ≤ 3 px)", () => {
  const rotas = [];
  for (const [a, b, t] of datos.links) {
    if (t === "mar") continue;
    const d = distanciaMinima(anillosDe[a] ?? [], anillosDe[b] ?? []);
    if (!(d <= 3)) rotas.push(`${a}|${b} (${d.toFixed(1)} px)`);
  }
  assert.deepEqual(rotas, [], `fronteras terrestres separadas: ${rotas.join(", ")}`);
});

test("no hay segmentos espurios (los largos solo si son frontera compartida) ni coordenadas fuera del lienzo", () => {
  const largos = [], fuera = [];
  for (const [id, anillos] of Object.entries(anillosDe)) {
    for (const a of anillos) {
      for (let i = 0; i < a.length; i++) {
        const p = a[i], q = a[(i + 1) % a.length];
        if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 160) largos.push({ id, p, q });
        if (p[0] < -2 || p[0] > W + 2 || p[1] < -2 || p[1] > H + 2) fuera.push(id);
      }
    }
  }
  // Un segmento largo es válido si otro territorio tiene el mismo segmento (mismos extremos, en cualquier sentido, a ≤ 1 px: el corte de lat 60 difiere hasta 0,9 px entre vecinos).
  const cerca = (u, v) => Math.abs(u[0] - v[0]) <= 1 && Math.abs(u[1] - v[1]) <= 1;
  const espurios = largos.filter((s) => !largos.some((o) => o.id !== s.id && ((cerca(s.p, o.p) && cerca(s.q, o.q)) || (cerca(s.p, o.q) && cerca(s.q, o.p)))))
    .map((s) => `${s.id} (${Math.hypot(s.q[0] - s.p[0], s.q[1] - s.p[1]).toFixed(0)} px, de ${s.p} a ${s.q})`);
  assert.deepEqual(espurios, [], `segmentos de más de 160 px no compartidos: ${espurios.join("; ")}`);
  assert.deepEqual([...new Set(fuera)], [], `coordenadas fuera de [-2, W+2]×[-2, H+2] en: ${[...new Set(fuera)].join(", ")}`);
});

test("cada anchor cae dentro de su propio territorio", () => {
  const mal = datos.territories.filter((t) => !puntoDentro(t.anchor, anillosDe[t.id] ?? [])).map((t) => t.id);
  assert.deepEqual(mal, [], `anchors fuera de su territorio: ${mal.join(", ")}`);
});

test("presupuesto minimalista: SVG ≤ 350 KB y #territorios ≤ 9000 vértices", () => {
  const kb = fs.statSync(rutaSvg).size / 1024;
  assert.ok(kb <= 350, `mundo.svg pesa ${kb.toFixed(0)} KB (máximo 350 KB)`);
  const vertices = Object.values(anillosDe).flat().reduce((s, a) => s + a.length, 0);
  assert.ok(vertices <= 9000, `#territorios tiene ${vertices} vértices (máximo 9000)`);
});

test("estilo minimalista: sin textura ni filtros de relieve", () => {
  const prohibidos = ['id="textura"', 'filter="url(#relieve)"', "<feTurbulence", "<feSpecularLighting"];
  const presentes = prohibidos.filter((p) => svg.includes(p));
  assert.deepEqual(presentes, [], `el SVG aún contiene: ${presentes.join(", ")}`);
});

test("bordes: #territorios entre 1.6 y 2.2 px y #continentes entre 2.6 y 3.4 px", () => {
  const ancho = (id) => Number(atributos(extraerGrupo(svg, id)?.abrir ?? "")["stroke-width"]);
  const t = ancho("territorios"), c = ancho("continentes");
  assert.ok(t >= 1.6 && t <= 2.2, `#territorios stroke-width = ${t} (debe estar entre 1.6 y 2.2)`);
  assert.ok(c >= 2.6 && c <= 3.4, `#continentes stroke-width = ${c} (debe estar entre 2.6 y 3.4)`);
});

test("montañas: grupo #montanas sin eventos, ≥ 20 <use> sobre territorios y en el orden de capas correcto", () => {
  const g = extraerGrupo(svg, "montanas");
  assert.ok(g, 'no existe <g id="montanas"');
  assert.equal(atributos(g.abrir)["pointer-events"], "none", "#montanas debe tener pointer-events=\"none\"");
  const usos = [...g.cuerpo.matchAll(/<use\b[^>]*>/g)].map((m) => atributos(m[0]));
  assert.ok(usos.length >= 20, `solo hay ${usos.length} <use> en #montanas (mínimo 20)`);
  const sinXY = usos.filter((u) => u.x === undefined || u.y === undefined || Number.isNaN(Number(u.x)) || Number.isNaN(Number(u.y)));
  assert.equal(sinXY.length, 0, `${sinXY.length} <use> sin atributos x/y numéricos`);
  const todos = Object.values(anillosDe);
  const fuera = usos.filter((u) => !todos.some((a) => puntoDentro([+u.x, +u.y], a))).map((u) => `(${u.x},${u.y})`);
  assert.deepEqual(fuera, [], `montañas fuera de todo territorio: ${fuera.join(" ")}`);
  const i = (s) => svg.indexOf(s);
  assert.ok(i('id="continentes"') >= 0 && i('id="montanas"') > i('id="continentes"') && i('id="montanas"') < i('id="nombres"'),
    'el orden debe ser id="continentes" < id="montanas" < id="nombres"');
});

test("islas: ningún anillo < 100 px² que no comparta frontera con otro territorio (salvo el mayor de su territorio) y ≤ 80 anillos en total", () => {
  const sobran = [];
  let total = 0;
  const cerca = (a, b) => Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1;
  // Un anillo comparte frontera si algún vértice suyo está a ≤ 1 px de un vértice de OTRO territorio (p. ej. Jutlandia, Tracia).
  const comparte = (id, anillo) => Object.entries(anillosDe).some(([otro, anillos]) => otro !== id && anillos.some((r) => r.some((q) => anillo.some((p) => cerca(p, q)))));
  for (const [id, anillos] of Object.entries(anillosDe)) {
    total += anillos.length;
    const areas = anillos.map(areaAnillo);
    const mayor = areas.indexOf(Math.max(...areas));
    areas.forEach((ar, i) => { if (i !== mayor && ar < 100 && !comparte(id, anillos[i])) sobran.push(`${id}: ${ar.toFixed(0)}`); });
  }
  const errores = [];
  if (sobran.length) errores.push(`${sobran.length} islas < 100 px² sin frontera compartida (id: área): ${sobran.join("; ")}`);
  if (total > 80) errores.push(`#territorios tiene ${total} anillos (máximo 80)`);
  assert.deepEqual(errores, [], errores.join(" | "));
});

test("esquinas suaves: como mucho 40 vértices de #territorios con ángulo < 45°", () => {
  const agudos = [];
  for (const [id, anillos] of Object.entries(anillosDe)) {
    for (const a of anillos) for (let i = 0; i < a.length; i++) {
      const ang = anguloEnVertice(a, i);
      if (ang !== null && ang < 45) agudos.push(`${id} (${a[i][0]},${a[i][1]}) ${ang.toFixed(1)}°`);
    }
  }
  assert.ok(agudos.length <= 40, `${agudos.length} vértices con ángulo < 45° (máximo 40). Ejemplos: ${agudos.slice(0, 5).join("; ")}`);
});

test("rutas de mar: sus extremos tocan tierra (≤ 25 px de un vértice de sus territorios)", () => {
  const lejos = [];
  for (const r of pathsDeGrupo(svg, "rutas")) {
    const clave = r.attrs["data-ruta"];
    const [a, b] = clave.split("|");
    const ex = extremosRuta(r.d);
    assert.ok(ex, `ruta ${clave}: no se pudo leer el trazo "${r.d}"`);
    const tierra = [...(anillosDe[a] ?? []), ...(anillosDe[b] ?? [])];
    for (const [nombre, p] of [["inicio", ex.inicio], ["fin", ex.fin]]) {
      if (p[0] === 0 || p[0] === W) continue; // extremo en el borde del mapa (ruta que da la vuelta)
      const dist = distanciaMinima([[p]], tierra);
      if (!(dist <= 25)) lejos.push(`${clave} ${nombre} (${p}) a ${dist.toFixed(1)} px`);
    }
  }
  assert.deepEqual(lejos, [], `extremos de ruta lejos de tierra (máx. 25 px): ${lejos.join("; ")}`);
});

test("montañas enteras en tierra: los 5 vértices de cada glifo caen dentro de algún territorio", () => {
  const d = /<path id="montana"[^>]*\bd="([^"]*)"/.exec(svg)?.[1];
  assert.ok(d, 'no existe <path id="montana"');
  const glifo = parsearD(d)[0];
  assert.equal(glifo.length, 5, `el glifo #montana debe tener 5 vértices (tiene ${glifo.length})`);
  const usos = [...(extraerGrupo(svg, "montanas")?.cuerpo ?? "").matchAll(/<use\b[^>]*>/g)].map((m) => atributos(m[0]));
  const todos = Object.values(anillosDe).flat();
  const mal = [];
  for (const u of usos) {
    const x = +u.x, y = +u.y;
    const fuera = glifo.filter(([gx, gy]) => !puntoDentro([x + gx, y + gy], todos)).length;
    if (fuera) mal.push(`(${u.x},${u.y}) ${fuera}/5 fuera`);
  }
  assert.deepEqual(mal, [], `${mal.length} de ${usos.length} montañas con vértices en el mar: ${mal.join("; ")}`);
});

test("sin astillas: anillos < 400 px² con q = 4πA/P² ≥ 0.15 y ningún vértice con ángulo < 15°", () => {
  const delgados = [], espinas = [];
  for (const [id, anillos] of Object.entries(anillosDe)) {
    for (const a of anillos) {
      const area = areaAnillo(a);
      let per = 0;
      for (let i = 0; i < a.length; i++) per += Math.hypot(a[(i + 1) % a.length][0] - a[i][0], a[(i + 1) % a.length][1] - a[i][1]);
      const q = (4 * Math.PI * area) / (per * per);
      if (area < 400 && q < 0.15) delgados.push(`${id} área ${area.toFixed(0)} q=${q.toFixed(3)} en (${a[0][0]},${a[0][1]})`);
      for (let i = 0; i < a.length; i++) {
        const ang = anguloEnVertice(a, i);
        if (ang !== null && ang < 15) espinas.push(`${id} (${a[i][0]},${a[i][1]}) ${ang.toFixed(1)}°`);
      }
    }
  }
  const errores = [];
  if (delgados.length) errores.push(`${delgados.length} anillos delgados: ${delgados.join("; ")}`);
  if (espinas.length) errores.push(`${espinas.length} vértices con ángulo < 15°: ${espinas.join("; ")}`);
  assert.deepEqual(errores, [], errores.join(" | "));
});

test("sin puentes ni autointersecciones: ningún anillo de #territorios ni #continentes se toca a < 0.3 px", () => {
  const malos = [];
  for (const [grupo, lista] of [["territorios", Object.entries(anillosDe)], ["continentes", pathsDeGrupo(svg, "continentes").map((p) => [p.attrs["data-continente"] ?? p.attrs.id, parsearD(p.d)])]]) {
    for (const [id, anillos] of lista) anillos.forEach((a, r) => {
      const hits = autoproximidades(a);
      if (hits.length) malos.push(`${grupo}/${id} anillo ${r} (${a.length} vért.): ${hits.length} pares, ej. cerca de (${hits[0].punto}) dist ${hits[0].dist.toFixed(2)}`);
    });
  }
  assert.deepEqual(malos, [], `${malos.length} anillos con puentes/autointersecciones: ${malos.join("; ")}`);
});

test("ancho mínimo de tierra: islas y penínsulas con ancho ≥ 4.5 px (las bahías no cuentan)", () => {
  const casos = [];
  for (const [id, anillos] of Object.entries(anillosDe)) {
    for (const anillo of anillos) {
      const { segs, perimetro } = segmentosDeAnillo(anillo);
      const rej = rejillaDeSegmentos(segs, 8);
      segs.forEach((sv) => {
        const v = sv.a;
        let mejor = null;
        for (const s of segmentosCerca(rej, v, 8)) {
          // Longitud de borde entre v y el segmento (en ambos sentidos): se descartan los cercanos para no medir la punta misma.
          const adelante = (((s.ini - sv.ini) % perimetro) + perimetro) % perimetro;
          const atras = (((sv.ini - (s.ini + s.len)) % perimetro) + perimetro) % perimetro;
          if (Math.min(adelante, atras) < 15) continue;
          const c = cercanoEnSegmento(v, s.a, s.b);
          if (!mejor || c.dist < mejor.dist) mejor = c;
        }
        if (!mejor || mejor.dist >= 4.5) return;
        const medio = [(v[0] + mejor.punto[0]) / 2, (v[1] + mejor.punto[1]) / 2];
        if (puntoDentro(medio, anillos)) casos.push({ id, v, ancho: mejor.dist });
      });
    }
  }
  casos.sort((p, q) => p.ancho - q.ancho);
  assert.deepEqual(casos, [], `${casos.length} anchos de tierra < 4.5 px; peores: ${casos.slice(0, 10).map((c) => `${c.id} (${c.v[0]},${c.v[1]}) ${c.ancho.toFixed(2)}`).join("; ")}`);
});

// Segmentos de todos los territorios, indexados en una rejilla para las pruebas de frontera.
const segsPorTerritorio = Object.entries(anillosDe).flatMap(([id, anillos]) => anillos.flatMap((a) => segmentosDeAnillo(a).segs.map((s) => ({ ...s, id }))));
const rejillaTerritorios = rejillaDeSegmentos(segsPorTerritorio, 4);

test("fronteras exactas: todo vértice a ≤ 1.5 px del borde de otro territorio está sobre él (≤ 0.05 px)", () => {
  const casos = new Map();
  for (const [id, anillos] of Object.entries(anillosDe)) for (const a of anillos) for (const v of a) {
    const mejorPor = {};
    for (const s of segmentosCerca(rejillaTerritorios, v, 1.5)) {
      if (s.id === id) continue;
      const d = cercanoEnSegmento(v, s.a, s.b).dist;
      if (d <= 1.5 && d < (mejorPor[s.id] ?? Infinity)) mejorPor[s.id] = d;
    }
    for (const [otro, d] of Object.entries(mejorPor)) if (d > 0.05) casos.set(`${id}/${otro} (${v[0]},${v[1]})`, d);
  }
  const lista = [...casos].sort((p, q) => q[1] - p[1]).map(([k, d]) => `${k} ${d.toFixed(2)}`);
  assert.deepEqual(lista, [], `${lista.length} vértices cerca pero no sobre el borde vecino; ejemplos: ${lista.slice(0, 10).join("; ")}`);
});

test("sin solapes entre territorios: ningún vértice cae dentro de otro (tolerancia 0.05 px del borde)", () => {
  const cajas = Object.fromEntries(Object.entries(anillosDe).map(([id, an]) => {
    const pts = an.flat();
    return [id, [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]];
  }));
  const casos = [];
  for (const [id, anillos] of Object.entries(anillosDe)) for (const a of anillos) for (const v of a) {
    for (const [otro, caja] of Object.entries(cajas)) {
      if (otro === id || v[0] < caja[0] || v[0] > caja[2] || v[1] < caja[1] || v[1] > caja[3]) continue;
      if (!puntoDentro(v, anillosDe[otro])) continue;
      let borde = Infinity;
      for (const s of segmentosCerca(rejillaTerritorios, v, 0.05)) if (s.id === otro) borde = Math.min(borde, cercanoEnSegmento(v, s.a, s.b).dist);
      if (borde > 0.05) casos.push(`${id} dentro de ${otro} (${v[0]},${v[1]})`);
    }
  }
  assert.deepEqual(casos, [], `${casos.length} vértices dentro de otro territorio: ${casos.slice(0, 10).join("; ")}`);
});

test("sin contactos falsos: dos territorios sin enlace terrestre no se tocan (ningún vértice a ≤ 1.5 px del borde del otro)", () => {
  const terrestres = new Set(datos.links.filter(([, , t]) => t !== "mar").map(([a, b]) => [a, b].sort().join("|")));
  const casos = new Map();
  for (const [id, anillos] of Object.entries(anillosDe)) for (const a of anillos) for (const v of a) {
    for (const s of segmentosCerca(rejillaTerritorios, v, 1.5)) {
      if (s.id === id || terrestres.has([id, s.id].sort().join("|"))) continue;
      const d = cercanoEnSegmento(v, s.a, s.b).dist;
      const k = [id, s.id].sort().join("/");
      if (d <= 1.5 && d < (casos.get(k)?.d ?? Infinity)) casos.set(k, { d, v });
    }
  }
  const lista = [...casos].map(([k, o]) => `${k} (${o.v[0]},${o.v[1]}) ${o.d.toFixed(2)}`);
  assert.deepEqual(lista, [], `${lista.length} pares sin enlace terrestre que se tocan: ${lista.slice(0, 10).join("; ")}`);
});

test("sin líneas dobles ni cuñas: junto a cada borde solo hay mar, o el vecino exactamente pegado (sin solapes ni cuñas de mar entre vecinos terrestres)", () => {
  const cajas = Object.fromEntries(Object.entries(anillosDe).map(([id, an]) => {
    const pts = an.flat();
    return [id, [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]];
  }));
  const quien = (p) => Object.keys(cajas).filter((id) => p[0] >= cajas[id][0] && p[0] <= cajas[id][2] && p[1] >= cajas[id][1] && p[1] <= cajas[id][3] && puntoDentro(p, anillosDe[id]));
  const terrestres = new Set(datos.links.filter(([, , t]) => t !== "mar").map(([a, b]) => [a, b].sort().join("|")));
  const casos = new Map();
  const anotar = (id, otro, m, tipo) => { const k = `${id}→${otro} ${tipo}`; if (!casos.has(k)) casos.set(k, { m, n: 0 }); casos.get(k).n++; };
  for (const s of segsPorTerritorio) {
    const dx = s.b[0] - s.a[0], dy = s.b[1] - s.a[1], len = Math.hypot(dx, dy);
    if (len < 0.5) continue;
    const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
    const n = [-dy / len, dx / len];
    const en = (t, sg) => [m[0] + sg * t * n[0], m[1] + sg * t * n[1]];
    const propio = (p) => puntoDentro(p, anillosDe[s.id]);
    // Normal exterior: el lado cuyo punto a 0.75 px no está dentro del propio territorio (si ambos lados coinciden, el segmento es ambiguo y se omite).
    const fuera1 = !propio(en(0.75, 1)), fuera2 = !propio(en(0.75, -1));
    if (fuera1 === fuera2) continue;
    const sg = fuera1 ? 1 : -1;
    const cerca = quien(en(0.75, sg)).filter((o) => o !== s.id);
    if (cerca.length) {
      for (const otro of cerca) {
        let borde = Infinity;
        for (const t of segmentosCerca(rejillaTerritorios, m, 0.05)) if (t.id === otro) borde = Math.min(borde, cercanoEnSegmento(m, t.a, t.b).dist);
        if (borde > 0.05) anotar(s.id, otro, m, "solape");
      }
      continue;
    }
    for (const t of [1.5]) for (const otro of quien(en(t, sg))) {
      if (otro !== s.id && terrestres.has([s.id, otro].sort().join("|"))) anotar(s.id, otro, m, `cuña de mar a ${t} px`);
    }
  }
  const lista = [...casos].map(([k, o]) => `${k} (${o.m[0].toFixed(1)},${o.m[1].toFixed(1)}) x${o.n}`);
  assert.deepEqual(lista, [], `${lista.length} tipos de línea doble/cuña: ${lista.slice(0, 10).join("; ")}`);
});

test("sin agua encerrada: todo mar rodeado de tierra (≥ 4 px²) es un mar interior permitido (Caspio, Negro, Báltico); Mediterráneo y Rojo deben quedar abiertos", () => {
  const encerradas = aguaEncerrada(anillosDe, W, H).filter((c) => c.area >= 4);
  // Aguas interiores reales permitidas: [x, y, radio] en coordenadas SVG.
  const permitidas = [
    // Mar Caspio (≈ 51° E, 41° N): centroide medido (995,277); radio generoso.
    [995, 277, 40],
    // Mar Negro (≈ 35° E, 43° N): cerrado en el mapa por el Bósforo (921,267).
    [921, 267, 30],
    // Báltico (≈ 20° E, 58° N): cerrado en el mapa por los estrechos daneses (877,178).
    [877, 178, 30],
  ];
  const sobran = encerradas.filter((c) => !permitidas.some(([x, y, r]) => Math.hypot(c.cx - x, c.cy - y) <= r));
  const lista = sobran.map((c) => `(${c.cx.toFixed(1)},${c.cy.toFixed(1)}) ${c.area} px² entre ${c.vecinos.join(", ")}`);
  assert.deepEqual(lista, [], `${lista.length} masas de agua encerradas por tierra (no son lagos permitidos): ${lista.slice(0, 15).join("; ")}`);
});

test("sin cuñas ni fronteras dobles abiertas: entre dos tramos pegados de una frontera, el borde de un territorio no puede ir separado ≤ 8 px del vecino", () => {
  // Un "bucle" es un tramo de vértices de un anillo A, entre dos vértices consecutivos sobre el borde de B (≤ 0.05 px),
  // cuyos vértices NO están sobre B pero todos quedan a ≤ 8 px de él: la frontera se abre en una cuña (línea doble) y se vuelve a cerrar.
  // Un golfo real se abre al mar, así que su costa no vuelve a pegarse a B a pocos píxeles, o se aleja más de 8 px.
  const casos = [];
  for (const [A, anillos] of Object.entries(anillosDe)) for (const anillo of anillos) {
    const n = anillo.length;
    const porB = {}; // B → [distancia de cada vértice al borde de B (Infinity si > 8)]
    anillo.forEach((v, i) => {
      const mejor = {};
      for (const t of segmentosCerca(rejillaTerritorios, v, 8)) {
        if (t.id === A) continue;
        const d = cercanoEnSegmento(v, t.a, t.b).dist;
        if (d <= 8 && d < (mejor[t.id] ?? Infinity)) mejor[t.id] = d;
      }
      for (const [B, d] of Object.entries(mejor)) (porB[B] ??= new Array(n).fill(Infinity))[i] = d;
    });
    for (const [B, dist] of Object.entries(porB)) {
      const comunes = dist.map((d, i) => (d <= 0.05 ? i : -1)).filter((i) => i >= 0);
      if (comunes.length < 2) continue;
      for (let k = 0; k < comunes.length; k++) {
        const i = comunes[k], j = comunes[(k + 1) % comunes.length];
        const tramo = [];
        for (let t = (i + 1) % n; t !== j; t = (t + 1) % n) tramo.push(t);
        if (!tramo.length || tramo.length >= n - 1) continue;
        if (tramo.every((t) => dist[t] <= 8)) {
          const peor = tramo.reduce((m, t) => (dist[t] > dist[m] ? t : m), tramo[0]);
          casos.push({ A, B, v: anillo[peor], sep: dist[peor], n: tramo.length });
        }
      }
    }
  }
  casos.sort((p, q) => q.sep - p.sep);
  const lista = casos.map((o) => `${o.A}/${o.B} (${o.v[0]},${o.v[1]}) separación ${o.sep.toFixed(2)} px (${o.n} vértices)`);
  assert.deepEqual(lista, [], `${lista.length} cuñas/fronteras dobles: ${lista.slice(0, 10).join("; ")}`);
});
