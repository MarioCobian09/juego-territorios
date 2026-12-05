// Pruebas de navegador de la vista previa (Chrome headless + servidor propio en el puerto 5199).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { MAPA, leerDatos } from "./svg.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const dirMapas = path.resolve(aqui, "..");
const dirCapturas = path.resolve(aqui, "capturas");
const PORT = 5199;
const URL_BASE = `http://localhost:${PORT}/`;
const URL_MAPA = `${URL_BASE}?mapa=${MAPA}`;
// Datos del mapa bajo prueba (variable de entorno MAPA, por defecto "mundo").
const datosMapa = leerDatos();
const N = datosMapa.territories.length;
const ids = datosMapa.territories.map((t) => t.id);
// Territorios concretos para hover/clic: los de siempre si existen; si no, el primero de sudamérica / el último de África.
const primero = (c) => datosMapa.territories.find((t) => t.continent === c)?.id;
const ultimo = (c) => datosMapa.territories.filter((t) => t.continent === c).at(-1)?.id;
const TA = ids.includes("brasil") ? "brasil" : (primero("sudamerica") ?? ids[0]);
const TB = ids.includes("africa-austral") ? "africa-austral" : (ultimo("africa") ?? ids.at(-1));

let servidor, navegador;
const paginas = [];

async function esperarServidor() {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(URL_BASE)).ok) return; } catch { /* aún no responde */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`el servidor no respondió en ${URL_BASE}`);
}

/** Falla con un mensaje claro si el puerto ya está ocupado (un servidor viejo falsearía las pruebas). */
const verificarPuertoLibre = () => new Promise((ok, mal) => {
  const t = net.createServer();
  t.once("error", () => mal(new Error(`el puerto ${PORT} ya está en uso: detén el proceso que lo ocupa antes de correr las pruebas`)));
  t.listen(PORT, () => t.close(() => ok()));
});

before(async () => {
  fs.mkdirSync(dirCapturas, { recursive: true });
  await verificarPuertoLibre();
  servidor = spawn(process.execPath, ["servir.mjs"], { cwd: dirMapas, env: { ...process.env, PORT: String(PORT) }, stdio: "ignore" });
  const murio = new Promise((_, mal) => servidor.once("exit", (c) => mal(new Error(`servir.mjs terminó antes de responder (código ${c})`))));
  try {
    await Promise.race([esperarServidor(), murio]);
    navegador = await chromium.launch({ channel: "chrome" });
  } catch (e) {
    servidor.kill();
    throw e;
  }
});

after(async () => {
  for (const p of paginas) await p.close().catch(() => {});
  await navegador?.close().catch(() => {});
  servidor?.kill();
});

/** Abre una página nueva (estado limpio), espera la entrada y devuelve { page, errores }. */
async function abrir() {
  const page = await navegador.newPage({ viewport: { width: 1280, height: 760 } });
  paginas.push(page);
  const errores = [];
  // El 404 automático de /favicon.ico lo pide el navegador, no la página: no cuenta como error.
  page.on("console", (m) => {
    if (m.type() === "error" && !m.location().url.endsWith("/favicon.ico")) errores.push(`consola: ${m.text()} (${m.location().url})`);
  });
  page.on("pageerror", (e) => errores.push(`página: ${e.message}`));
  await page.goto(URL_MAPA);
  await page.waitForFunction((n) => document.querySelectorAll(".ficha").length === n, N, { timeout: 10000 });
  await page.waitForTimeout(1000);
  return { page, errores };
}

/** Centro de pantalla del ancla de un territorio (SVG → pantalla con getScreenCTM). */
const pantallaDe = (page, id) => page.evaluate(async (id) => {
  const datos = await fetch((new URLSearchParams(location.search).get("mapa") || "mundo") + ".datos.json").then((r) => r.json());
  const [px, py] = datos.territories.find((t) => t.id === id).anchor;
  const svg = document.querySelector("#camara svg");
  const m = svg.getScreenCTM();
  return { x: m.a * px + m.c * py + m.e, y: m.b * px + m.d * py + m.f };
}, id);

/** Busca en pantalla un punto de mar: dentro del SVG pero fuera de todo .territorio (verificado con elementFromPoint). */
const puntoDeMar = (page) => page.evaluate(() => {
  const dentroDelMapa = (x, y) => {
    const el = document.elementFromPoint(x, y);
    return el && el.closest("#camara svg") && !el.closest(".territorio") ? el : null;
  };
  // Candidato preferido: Pacífico central; si no sirve (cámara movida), se rastrea la pantalla.
  const svg = document.querySelector("#camara svg"), m = svg.getScreenCTM();
  const prefer = [[60, 500], [800, 900], [1500, 600]].map(([px, py]) => [m.a * px + m.c * py + m.e, m.b * px + m.d * py + m.f]);
  const rejilla = [];
  for (let y = 140; y < innerHeight - 140; y += 20) for (let x = 20; x < innerWidth - 20; x += 20) rejilla.push([x, y]);
  for (const [x, y] of [...prefer, ...rejilla]) {
    if (x < 5 || y < 5 || x > innerWidth - 5 || y > innerHeight - 5) continue;
    if (dentroDelMapa(x, y)) return { x, y };
  }
  return null;
});

const hovers = (page) => page.evaluate(() => [...document.querySelectorAll(".territorio.hover")].map((e) => e.id));
const trazosSeleccion = (page) => page.evaluate(() =>
  [...document.querySelectorAll("#capa-seleccion path")].map((p) => {
    const c = getComputedStyle(p);
    return { stroke: c.stroke, ancho: parseFloat(c.strokeWidth), id: p.id || p.dataset.id || p.getAttribute("data-territorio") || "" };
  }));
const seleccionado = (page) => page.evaluate(() => window.vistaPrevia?.seleccionado);
const esBlanco = (s) => s === "#ffffff" || s === "rgb(255, 255, 255)";

const infinitas = (page) => page.evaluate(() => [...document.querySelectorAll(".territorio")]
  .filter((el) => el.getAnimations().some((a) => a.effect.getComputedTiming().iterations === Infinity)).map((e) => e.id));

test("carga limpia: todos los territorios, todas las fichas y ningún error de consola o página", async () => {
  const { page, errores } = await abrir();
  assert.equal(await page.locator(".territorio").count(), N, "cantidad de .territorio");
  assert.equal(await page.locator(".ficha").count(), N, "cantidad de .ficha");
  assert.deepEqual(errores, []);
});

test("reposo: sin animaciones infinitas y todos los territorios con el mismo trazo", async () => {
  const { page } = await abrir();
  const inf = await infinitas(page);
  assert.deepEqual(inf, [], `territorios con animación infinita: ${inf.join(", ")}`);
  const trazos = await page.evaluate(() => {
    const cuenta = {};
    for (const el of document.querySelectorAll(".territorio")) {
      const c = getComputedStyle(el);
      const k = `${c.stroke} | ${c.strokeWidth}`;
      (cuenta[k] ??= []).push(el.id);
    }
    return cuenta;
  });
  const claves = Object.keys(trazos);
  assert.equal(claves.length, 1, `hay ${claves.length} estilos de trazo distintos en reposo: ${claves.map((k) => `[${k}] x${trazos[k].length}`).join("; ")}`);
});

test("hover discreto: solo el territorio bajo el cursor, sin transformación, y se apaga en el mar", async () => {
  const { page } = await abrir();
  const p = await pantallaDe(page, TA);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(dirCapturas, "hover.png") });
  const h = await hovers(page);
  assert.deepEqual(h, [TA], `.territorio.hover tras pasar sobre ${TA}: [${h.join(", ")}]`);
  const tr = await page.evaluate((id) => getComputedStyle(document.getElementById(id)).transform, TA);
  assert.equal(tr, "none", "el hover no debe transformar el territorio");
  const mar = await puntoDeMar(page);
  assert.ok(mar, "no se encontró un punto de mar en pantalla");
  await page.mouse.move(mar.x, mar.y);
  await page.waitForTimeout(300);
  const despues = await hovers(page);
  assert.deepEqual(despues, [], `.hover tras mover al mar: [${despues.join(", ")}]`);
});

test("selección: un solo contorno blanco grueso que sigue al clic, Escape y mar lo quitan", async () => {
  const { page } = await abrir();
  const unico = async (esperado, etapa) => {
    await page.waitForTimeout(1300); // la cámara vuela al hacer clic; se espera a que se asiente
    const t = await trazosSeleccion(page);
    assert.equal(t.length, 1, `${etapa}: #capa-seleccion debe tener exactamente 1 path (hay ${t.length})`);
    assert.ok(esBlanco(t[0].stroke), `${etapa}: el trazo debe ser blanco (es ${t[0].stroke})`);
    assert.ok(t[0].ancho >= 3, `${etapa}: stroke-width ${t[0].ancho} < 3`);
    assert.equal(await seleccionado(page), esperado, `${etapa}: window.vistaPrevia.seleccionado`);
  };
  const ninguno = async (etapa) => {
    await page.waitForTimeout(500);
    const t = await trazosSeleccion(page);
    assert.equal(t.length, 0, `${etapa}: #capa-seleccion debe estar vacía (hay ${t.length})`);
    assert.equal(await seleccionado(page), null, `${etapa}: window.vistaPrevia.seleccionado`);
  };
  let p = await pantallaDe(page, TA);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: path.join(dirCapturas, "seleccion.png") });
  await unico(TA, `clic en ${TA}`);
  p = await pantallaDe(page, TB);
  await page.mouse.click(p.x, p.y);
  await unico(TB, `clic en ${TB}`);
  await page.keyboard.press("Escape");
  await ninguno("tecla Escape");
  p = await pantallaDe(page, TA);
  await page.mouse.click(p.x, p.y);
  await unico(TA, `nuevo clic en ${TA}`);
  const mar = await puntoDeMar(page);
  assert.ok(mar, "no se encontró un punto de mar en pantalla");
  await page.mouse.click(mar.x, mar.y);
  await ninguno("clic en el mar");
});

test("batalla: termina sin errores, conserva fichas y el HUD coincide con el estado", async () => {
  const { page, errores } = await abrir();
  await page.click("#btn-batalla");
  await page.waitForFunction(() => document.querySelector("#btn-batalla").disabled, null, { timeout: 5000 });
  await page.waitForFunction(() => !document.querySelector("#btn-batalla").disabled, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  assert.deepEqual(errores, []);
  assert.equal(await page.locator(".ficha").count(), N, "cantidad de .ficha tras la batalla");
  const datos = await page.evaluate(() => ({
    vp: !!window.vistaPrevia,
    estado: window.vistaPrevia?.estado ?? null,
    jugadores: window.vistaPrevia?.jugadores ?? null,
    tarjetas: [...document.querySelectorAll("#jugadores .jugador")].map((c) => Number(/(\d+)\s*territorios/.exec(c.textContent)?.[1])),
  }));
  assert.ok(datos.vp, "window.vistaPrevia no existe");
  assert.ok(datos.estado && datos.jugadores, "window.vistaPrevia debe exponer estado y jugadores");
  const real = datos.jugadores.map((_, i) => Object.values(datos.estado).filter((e) => e.dueno === i).length);
  assert.deepEqual(datos.tarjetas, real, "territorios por jugador: HUD vs window.vistaPrevia.estado");
  const inf = await infinitas(page);
  assert.deepEqual(inf, [], `territorios con animación infinita tras la batalla: ${inf.join(", ")}`);
});

test("capturas de revisión: general.png y europa-zoom.png", async () => {
  fs.mkdirSync(dirCapturas, { recursive: true });
  const { page } = await abrir();
  await page.screenshot({ path: path.join(dirCapturas, "general.png") });
  // Centro de Europa: media de las anclas de los territorios del continente.
  const c = await page.evaluate(async () => {
    const d = await fetch((new URLSearchParams(location.search).get("mapa") || "mundo") + ".datos.json").then((r) => r.json());
    const eu = d.territories.filter((t) => t.continent === "europa").map((t) => t.anchor);
    const px = eu.reduce((s, a) => s + a[0], 0) / eu.length, py = eu.reduce((s, a) => s + a[1], 0) / eu.length;
    const m = document.querySelector("#camara svg").getScreenCTM();
    return { x: m.a * px + m.c * py + m.e, y: m.b * px + m.d * py + m.f };
  });
  await page.mouse.move(c.x, c.y);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(60); } // ≈ 2,9×
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dirCapturas, "europa-zoom.png") });
  for (const f of ["general.png", "europa-zoom.png"]) assert.ok(fs.statSync(path.join(dirCapturas, f)).size > 0, `${f} vacío`);
});

// ---------- Aislamiento de la luz del hover ----------

/** Compara dos capturas PNG (base64) en la página, en una rejilla de 4 px; devuelve los píxeles cambiados (canal > 12). */
const compararCapturas = (page, base64Base, base64Nueva, region = null, paso = 4, umbral = 12) => page.evaluate(async ([a, b, region, paso, umbral]) => {
  const leer = async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const cv = new OffscreenCanvas(bmp.width, bmp.height);
    const cx = cv.getContext("2d");
    cx.drawImage(bmp, 0, 0);
    return { w: bmp.width, h: bmp.height, datos: cx.getImageData(0, 0, bmp.width, bmp.height).data };
  };
  const A = await leer(a), B = await leer(b);
  if (A.w !== B.w || A.h !== B.h) return { error: `tamaños distintos ${A.w}x${A.h} vs ${B.w}x${B.h}` };
  const cambiados = [];
  const [x0, y0, x1, y1] = (region ?? [0, 0, A.w, A.h]).map((v, k) => (k < 2 ? Math.floor(v) : Math.ceil(v)));
  for (let y = Math.max(0, y0); y < Math.min(A.h, y1); y += paso) for (let x = Math.max(0, x0); x < Math.min(A.w, x1); x += paso) {
    const i = (y * A.w + x) * 4;
    if (Math.abs(A.datos[i] - B.datos[i]) > umbral || Math.abs(A.datos[i + 1] - B.datos[i + 1]) > umbral || Math.abs(A.datos[i + 2] - B.datos[i + 2]) > umbral) cambiados.push([x, y]);
  }
  return { cambiados };
}, [base64Base, base64Nueva, region, paso, umbral]);

/** Punto de pantalla dentro del territorio: el ancla o, si algo la tapa (ficha, HUD), el punto alcanzable más cercano donde elementFromPoint sea ese path. */
const puntoSobre = async (page, id) => {
  const a = await pantallaDe(page, id);
  const p = await page.evaluate(([id, a]) => {
    // Rejilla de 6 px sobre la caja del territorio; se elige el punto alcanzable más cercano al ancla (el HUD puede tapar el ancla).
    const bb = document.getElementById(id).getBoundingClientRect();
    let mejor = null, dm = Infinity;
    for (let y = Math.max(bb.top, 0); y <= Math.min(bb.bottom, innerHeight - 1); y += 6) for (let x = Math.max(bb.left, 0); x <= Math.min(bb.right, innerWidth - 1); x += 6) {
      if (document.elementFromPoint(x, y)?.id !== id) continue;
      const d = Math.hypot(x - a.x, y - a.y);
      if (d < dm) { dm = d; mejor = { x, y }; }
    }
    return mejor;
  }, [id, a]);
  assert.ok(p, `${id}: no se halló un punto del territorio cerca del ancla donde el cursor lo alcance`);
  return p;
};

/** De una lista de píxeles cambiados, devuelve los que caen fuera del territorio `id` (±3 px) y de la caja del #cartel. */
const pixelesAjenos = (page, id, puntos) => page.evaluate(([id, puntos]) => {
  const rc = document.getElementById("cartel").getBoundingClientRect();
  const enCartel = (x, y) => x >= rc.left - 2 && x <= rc.right + 2 && y >= rc.top - 2 && y <= rc.bottom + 2;
  const propio = (x, y) => document.elementsFromPoint(x, y).some((e) => e.id === id);
  const ajenos = [];
  for (const [x, y] of puntos) {
    if (enCartel(x, y)) continue;
    let ok = false;
    for (let dx = -3; dx <= 3 && !ok; dx += 3) for (let dy = -3; dy <= 3 && !ok; dy += 3) ok = propio(x + dx, y + dy);
    if (!ok) {
      const el = document.elementsFromPoint(x, y).find((e) => e.id) ?? document.elementFromPoint(x, y);
      ajenos.push({ x, y, id: el?.id || el?.tagName || "(nada)" });
    }
  }
  return ajenos;
}, [id, puntos]);

test("luz aislada: al pasar el cursor por cada territorio solo cambia ese territorio (y el cartel)", async () => {
  const { page } = await abrir();
  // Sin ruido de animación: olas, rutas y transiciones quietas. El filtro del hover NO se desactiva.
  await page.addStyleTag({ content: "#olas use, #rutas path { animation: none !important; transition: none !important; } .territorio, #cartel { transition: none !important; }" });
  const mar = await puntoDeMar(page);
  assert.ok(mar, "no se encontró un punto de mar en pantalla");
  const captura = async () => { await page.mouse.move(mar.x, mar.y); await page.waitForTimeout(300); return (await page.screenshot()).toString("base64"); };
  const base = await captura();
  // La base debe ser reproducible: si dos capturas en el mar difieren, la prueba no sería fiable.
  const ruido = await compararCapturas(page, base, await captura());
  assert.deepEqual(ruido.cambiados ?? ruido, [], `la captura base no es determinista (ruido de animación): ${JSON.stringify(ruido).slice(0, 200)}`);
  const ids = await page.evaluate(() => [...document.querySelectorAll(".territorio")].map((e) => e.id));
  const informe = [];
  for (const id of ids) {
    const p = await puntoSobre(page, id);
    await page.mouse.move(p.x, p.y);
    await page.waitForTimeout(300);
    assert.ok((await hovers(page)).includes(id), `${id}: el hover no se activó en (${p.x.toFixed(0)},${p.y.toFixed(0)}); .hover = [${(await hovers(page)).join(", ")}]`);
    const nueva = (await page.screenshot()).toString("base64");
    const cmp = await compararCapturas(page, base, nueva);
    assert.ok(!cmp.error, cmp.error);
    // Que la luz se vea: algún píxel del propio territorio cambió (rejilla de 4 px; si es diminuto o de relleno translúcido, píxel a píxel en su caja con umbral 2; la base es determinista).
    const cuenta = (pts) => page.evaluate(([id, pts]) => pts.filter(([x, y]) => { for (let dx = -3; dx <= 3; dx += 3) for (let dy = -3; dy <= 3; dy += 3) if (document.elementsFromPoint(x + dx, y + dy).some((e) => e.id === id)) return true; return false; }).length, [id, pts]);
    let propios = await cuenta(cmp.cambiados);
    if (!propios) {
      const caja = await page.evaluate((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, id);
      propios = await cuenta((await compararCapturas(page, base, nueva, caja, 1, 2)).cambiados);
    }
    assert.ok(propios > 0, `${id}: el hover está activo pero ningún píxel del territorio cambió (la luz no se ve)`);
    const ajenos = await pixelesAjenos(page, id, cmp.cambiados);
    if (ajenos.length) {
      const ej = ajenos[0];
      const porId = {};
      for (const a of ajenos) porId[a.id] = (porId[a.id] ?? 0) + 1;
      informe.push(`${id}: ${ajenos.length} píxeles (rejilla 4 px) fuera; ej. (${ej.x},${ej.y}) sobre "${ej.id}"; por elemento: ${JSON.stringify(porId)}`);
    }
    await page.mouse.move(mar.x, mar.y);
  }
  assert.deepEqual(informe, [], `${informe.length} territorios iluminan otros lados:\n  ${informe.join("\n  ")}`);
});

test("hover tras arrastrar: al soltar tras un arrastre no queda iluminado ningún territorio ajeno ni cartel colgado", async () => {
  const { page } = await abrir();
  const p = await pantallaDe(page, TA);
  await page.mouse.move(p.x, p.y);
  await page.waitForTimeout(200);
  assert.deepEqual(await hovers(page), [TA], `antes de arrastrar debe iluminarse ${TA}`);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) { await page.mouse.move(p.x + 15 * i, p.y, { steps: 2 }); await page.waitForTimeout(16); }
  // Durante el arrastre (ya superado el umbral) no debe haber luz ni cartel.
  const durante = await hovers(page);
  const cartelDurante = await page.evaluate(() => document.getElementById("cartel").classList.contains("visible"));
  await page.mouse.up();
  await page.waitForTimeout(400);
  assert.deepEqual(durante, [], `durante el arrastre debe haber cero .hover (hay [${durante.join(", ")}])`);
  assert.equal(cartelDurante, false, "durante el arrastre #cartel no debe tener la clase visible");
  // Nota: soltar sobre el mar no es posible porque la cámara se mueve con el arrastre y el cursor sigue sobre el mismo contenido.
  // Lo que queda bajo el cursor tras soltar (la cámara se movió con el arrastre).
  const bajo = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest(".territorio")?.id ?? null, [p.x + 150, p.y]);
  const h = await hovers(page);
  const cartelVisible = await page.evaluate(() => document.getElementById("cartel").classList.contains("visible"));
  const esperado = bajo ? [bajo] : [];
  assert.ok(h.length <= 1 && h.every((x) => esperado.includes(x)),
    `tras soltar, .hover = [${h.join(", ")}] pero bajo el cursor hay ${bajo ?? "mar"} (durante el arrastre: [${durante.join(", ")}])`);
  assert.equal(cartelVisible, h.length > 0, `#cartel visible=${cartelVisible} con .hover=[${h.join(", ")}]`);
  // Al llevar el cursor al mar todo debe apagarse.
  const mar = await puntoDeMar(page);
  assert.ok(mar, "no se encontró un punto de mar en pantalla");
  await page.mouse.move(mar.x, mar.y);
  await page.waitForTimeout(300);
  assert.deepEqual(await hovers(page), [], "tras llevar el cursor al mar debe quedar cero .hover");
  assert.equal(await page.evaluate(() => document.getElementById("cartel").classList.contains("visible")), false, "#cartel debe ocultarse en el mar");
});

test("hover entre vecinos rápido: nunca hay más de un .hover a la vez", async () => {
  const { page } = await abrir();
  const pares = await page.evaluate(async () => {
    const d = await fetch((new URLSearchParams(location.search).get("mapa") || "mundo") + ".datos.json").then((r) => r.json());
    return d.links.filter((l) => l.length === 2).filter((_, i) => i % 3 === 0).slice(0, 10);
  });
  assert.equal(pares.length, 10, "se necesitan 10 pares de vecinos terrestres");
  const fallos = [];
  for (const [a, b] of pares) {
    const pa = await pantallaDe(page, a), pb = await pantallaDe(page, b);
    await page.mouse.move(pa.x, pa.y);
    let conUno = false;
    for (let i = 1; i <= 5; i++) {
      await page.mouse.move(pa.x + ((pb.x - pa.x) * i) / 5, pa.y + ((pb.y - pa.y) * i) / 5);
      await page.waitForTimeout(20);
      const h = await hovers(page);
      if (h.length > 1) fallos.push(`${a}→${b} paso ${i}: [${h.join(", ")}]`);
      if (h.length === 1) conUno = true;
    }
    if (!conUno) fallos.push(`${a}→${b}: en ningún paso hubo exactamente un .hover`);
  }
  assert.deepEqual(fallos, [], `varios .hover a la vez: ${fallos.join("; ")}`);
});
