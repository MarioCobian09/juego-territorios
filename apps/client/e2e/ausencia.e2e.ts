// Prueba de punta a punta de ADR-0031: reparto por elección con el ✓ junto al territorio, un jugador
// se va, los demás votan, un bot juega por él y al volver recupera su lugar. Servidor REAL aparte.
// Uso: `corepack pnpm e2e:ausencia` (compila en `dist-e2e/`: no toca la partida que esté en marcha).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { build } from "vite";
import {
  cerrarNavegador,
  confirmarEnMapa,
  desbordes,
  pasoEnPantalla,
  resaltados,
  tocarTerritorio,
} from "./ayudas";
import { abrirApartado, arrancarServidor, esperar } from "./ayudasRed";

const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
const DIST = fileURLToPath(new URL("../dist-e2e/", import.meta.url));
const carpeta = mkdtempSync(join(tmpdir(), "territorios-e2e-ausencia-"));
const errores: string[] = [];
mkdirSync(CAPTURAS, { recursive: true });

await build({
  root: fileURLToPath(new URL("..", import.meta.url)),
  logLevel: "warn",
  build: { outDir: "dist-e2e", emptyOutDir: true },
});
process.env["CLIENTE_DIST"] = DIST;
const servidor = await arrancarServidor({
  puerto: 0,
  base: `file:${join(carpeta, "partidas.sqlite").replaceAll("\\", "/")}`,
  reconnectSeconds: 120,
});
const navegador = await chromium.launch({ channel: "chrome" });
const captura = (p: Page, que: string) =>
  p.screenshot({ path: `${CAPTURAS}ausencia-${p.viewportSize()?.width}-${que}.png` });

async function abrir(ancho: number, alto: number, url: string): Promise<Page> {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: alto },
    hasTouch: ancho < 1000,
  });
  await ctx.addInitScript(
    "window.__name = (f) => f; try { localStorage.setItem('territorios:tutorial', JSON.stringify({ sabeJugar: true })); } catch {}",
  ); // tsx compila con keepNames
  const page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => errores.push(e.message));
  await page.goto(url);
  return page;
}

/** El que tenga el turno de elegir reclama un territorio con el ✓. */
async function reclamarUno(paginas: Page[], foto?: string): Promise<void> {
  const page = await esperar(
    async () => {
      for (const p of paginas)
        if ((await pasoEnPantalla(p)) === "reclamar" && (await resaltados(p, "elegible")).length)
          return p;
      return null;
    },
    { ms: 25_000, mensaje: "a alguien le toca elegir territorio" },
  );
  const [id] = await resaltados(page, "elegible");
  await tocarTerritorio(page, id as string);
  await page.locator(".circulo-confirmar").waitFor();
  assert.equal(await page.locator(".boton-principal:visible").count(), 0, "sin botón amarillo");
  if (foto) await page.waitForTimeout(400).then(() => captura(page, foto));
  await confirmarEnMapa(page);
  await esperar(async () => !(await resaltados(page, "elegible")).includes(id as string), {
    mensaje: `territorio ${id} reclamado`,
  });
}

try {
  const ana = await abrir(1280, 800, servidor.url);
  await ana.getByRole("button", { name: "Partida en línea" }).click();
  await ana.getByLabel("Tu apodo").fill("Ana");
  await ana.getByRole("button", { name: "Crear sala" }).click();
  await ana.locator(".codigo-grande").waitFor();
  const codigo = (await ana.locator(".codigo-grande").innerText()).trim();
  const enlace = `${servidor.url}/?sala=${codigo}`;
  for (const [name, value, titulo] of [
    ["mapa", "clasico", "Mapa"],
    ["preset", "official-2016", "Preparación"],
  ] as const) {
    await abrirApartado(ana, titulo);
    const radio = ana.locator(`input[name="${name}"][value="${value}"]`);
    // El radio de «Rellenar como» va dentro de su botón: se toca el botón.
    await (name === "preset" ? radio.locator("..") : radio).click();
    await esperar(() => radio.isChecked(), { mensaje: `${name}=${value}` });
  }
  const invitados: Page[] = [];
  for (const [nombre, w, h] of [
    ["Beto", 844, 390],
    ["Carla", 740, 360],
  ] as const) {
    const p = await abrir(w, h, enlace);
    await p.getByLabel("Tu apodo").fill(nombre);
    await p.getByRole("button", { name: "Unirse", exact: true }).click();
    await p.locator(".vista-mapa path").first().waitFor({ state: "attached" });
    await p.getByRole("button", { name: "Listo", exact: true }).click();
    invitados.push(p);
  }
  const [beto, carla] = invitados as [Page, Page];
  await captura(ana, "lobby");
  await captura(beto, "lobby");
  const empezar = ana.getByRole("button", { name: "Empezar" });
  await esperar(() => empezar.isEnabled(), { mensaje: "todos listos" });
  await empezar.click();
  const todos = [ana, beto, carla];
  for (const p of todos) await p.locator(".hud-superior .hud-jugador").waitFor();
  for (let i = 0; i < 6; i++) await reclamarUno(todos, i < 3 ? "elegir" : undefined);
  console.log("reparto por elección con ✓: bien");

  await carla.close();
  for (const p of [ana, beto]) {
    await p.locator(".votacion-ausente").waitFor({ timeout: 40_000 });
    await captura(p, "votacion");
    assert.deepEqual(await desbordes(p), [], "la votación cabe en la pantalla");
  }
  for (const p of [ana, beto])
    await p.locator(".votacion-boton", { hasText: "Que juegue un bot" }).click();
  for (const p of [ana, beto]) await p.locator(".votacion-ausente").waitFor({ state: "detached" });
  await ana.waitForTimeout(400);
  await captura(ana, "con-bot");
  const t0 = Date.now();
  for (let i = 0; i < 4; i++) await reclamarUno([ana, beto]);
  console.log(
    `dos rondas con un bot en lugar de Carla: ${((Date.now() - t0) / 1000).toFixed(0)} s`,
  );

  const vuelta = await carla.context().newPage();
  await vuelta.goto(enlace);
  await esperar(
    async () => {
      if (await vuelta.locator(".hud-superior .hud-jugador").count()) return true;
      const b = vuelta.getByRole("button", { name: /^(Unirse|Volver|Reanudar|Continuar)/ }).first();
      if (await b.count()) await b.click().catch(() => undefined);
      return false;
    },
    { ms: 15_000, cada: 400, mensaje: "Carla vuelve a la partida" },
  );
  for (let i = 0; i < 3; i++) await reclamarUno([ana, beto, vuelta]);
  console.log("Carla volvió y juega otra vez");
  assert.deepEqual(errores, []);
  console.log("e2e de ausencias: todo bien");
} catch (e) {
  console.error(e);
  for (const c of navegador.contexts())
    for (const p of c.pages()) await captura(p, "fallo").catch(() => undefined);
  process.exitCode = 1;
} finally {
  await cerrarNavegador(navegador);
  await servidor.detener();
  rmSync(carpeta, { recursive: true, force: true });
}
process.exit();
