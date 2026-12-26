// Tutorial en el turno (SPEC-UX-003 §7): juega varios turnos con el tutorial activo, solo con toques, y
// comprueba que cada lección ilumina algo y que no impide jugar. Uso: `npx tsx e2e/tutorial.e2e.ts`.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import {
  cerrarNavegador,
  jugarUnPaso,
  pulsar,
  saltarDados,
  resaltados,
  tocarTerritorio,
  type EstadoJugador,
} from "./ayudas";

const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
const RAIZ = fileURLToPath(new URL("..", import.meta.url));
mkdirSync(CAPTURAS, { recursive: true });
await build({
  root: RAIZ,
  logLevel: "warn",
  build: { outDir: "dist-e2e", emptyOutDir: true },
});
const servidor = await preview({
  root: RAIZ,
  build: { outDir: "dist-e2e" },
  preview: { port: 4174, strictPort: true, host: "127.0.0.1" },
});
const nav = await chromium.launch({ channel: "chrome" });
let fallo: unknown = null;
try {
  const ctx = await nav.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  await ctx.addInitScript("window.__name = (f) => f;");
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await saltarDados(page);
  await page.goto("http://127.0.0.1:4174/?semilla=1");
  await pulsar(page, "Partida local");
  await pulsar(page, /^Siguiente$/);
  await page.locator('input[name="mapa"][value="pangea"]').check();
  await pulsar(page, /^Siguiente$/);
  await pulsar(page, "Añadir bot");
  await pulsar(page, /^Siguiente$/);
  await pulsar(page, "Empezar");
  const globo = page.locator(".tutorial-globo");
  const vistas = new Map<string, number>();
  const est: EstadoJugador = { ataques: 0, movio: false, terminados: 0, pasos: [] };
  const fin = Date.now() + 150_000;
  while (Date.now() < fin && est.terminados < 3) {
    if (await globo.count()) {
      const titulo = await globo
        .locator("strong")
        .innerText({ timeout: 500 })
        .catch(() => "");
      if (titulo && !vistas.has(titulo)) {
        // No aparece hasta que la cámara se detiene; luego, la animación del globo.
        await page
          .locator(".tutorial:not(.espera)")
          .waitFor({ timeout: 5000 })
          .catch(() => undefined);
        await page.waitForTimeout(450);
        if (
          (await globo
            .locator("strong")
            .innerText({ timeout: 500 })
            .catch(() => "")) === titulo
        ) {
          vistas.set(
            titulo,
            await page
              .locator(
                ".tutorial-halo, path.territorio:is(.res-elegible, .res-destino, .res-seleccionado, .res-objetivo)",
              )
              .count(),
          );
          await page.screenshot({
            path: `${CAPTURAS}tutorial-${String(vistas.size).padStart(2, "0")}.png`,
          });
        }
      }
      const sigue = globo.getByRole("button", { name: "Siguiente" });
      if (await sigue.count()) {
        await sigue.click({ timeout: 800 }).catch(() => undefined);
        continue;
      }
    }
    // Se toca un territorio a través de lo oscuro y se deja ver la lección de sumar.
    if (vistas.has("Coloca tus ejércitos") && !vistas.has("Suma con +")) {
      const [id] = await resaltados(page, "elegible");
      if (id) await tocarTerritorio(page, id);
      await page.waitForTimeout(400);
      if (await globo.count()) continue;
    }
    await jugarUnPaso(page, est, 2);
    await page.waitForTimeout(120);
  }
  for (const [t, n] of vistas) console.log(`${n} iluminados · ${t}`);
  const sinFoco = [...vistas].filter(([t, n]) => n === 0 && t !== "Conquista el mapa");
  assert.deepEqual(sinFoco, [], "lecciones que no iluminan nada");
  for (const t of [
    "Conquista el mapa",
    "Las zonas dan ejércitos extra",
    "Coloca tus ejércitos",
    "Suma con +",
    "Tira los dados",
  ])
    assert.ok(vistas.has(t), `falta la lección «${t}»`);
  console.log("tutorial OK");
} catch (e) {
  fallo = e;
} finally {
  await cerrarNavegador(nav);
  await servidor.close();
}
if (fallo) {
  console.error(fallo);
  process.exit(1);
}
process.exit(0);
