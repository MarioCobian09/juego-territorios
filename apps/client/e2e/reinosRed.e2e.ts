// Modo Reinos en línea: dos navegadores contra el servidor real juegan la primera ronda, solo con toques.
// El anfitrión (teléfono) lleva el tutorial puesto. Uso: `npx tsx e2e/reinosRed.e2e.ts`.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { build } from "vite";
import { cerrarNavegador, pulsar, tocarTerritorio } from "./ayudas";
import { abrirApartado, arrancarServidor, esperar } from "./ayudasRed";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
mkdirSync(CAPTURAS, { recursive: true });
await build({ root: RAIZ, logLevel: "warn", build: { outDir: "dist-e2e", emptyOutDir: true } });
process.env["CLIENTE_DIST"] = join(RAIZ, "dist-e2e");
const carpeta = mkdtempSync(join(tmpdir(), "reinos-red-"));
const servidor = await arrancarServidor({
  puerto: 0,
  base: `file:${join(carpeta, "prueba.sqlite").replaceAll("\\", "/")}`,
  reconnectSeconds: 60,
});
const nav = await chromium.launch({ channel: "chrome" });
const errores: string[] = [];
const lecciones = new Set<string>();

async function pagina(nombre: string, ancho: number, alto: number, tutorial: boolean) {
  const ctx = await nav.newContext({
    viewport: { width: ancho, height: alto },
    hasTouch: tutorial,
  });
  await ctx.addInitScript(
    `window.__name = (f) => f;${tutorial ? "" : "try { localStorage.setItem('territorios:tutorial', JSON.stringify({ sabeJugar: true, sabeReinos: true })); } catch {}"}`,
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  page.on("pageerror", (e) => errores.push(`${nombre}: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errores.push(`${nombre}: ${m.text()}`));
  return page;
}
const hay = async (p: Page, s: string) => (await p.locator(s).count()) > 0;
let capturas = 0;

/** Cierra o atiende la lección que haya delante. */
async function leccion(p: Page): Promise<void> {
  const presenta = p.locator(".rn-presentacion .sigue");
  if (await presenta.count()) {
    lecciones.add("presentación");
    await presenta.click({ timeout: 1500 }).catch(() => undefined);
    return;
  }
  const caja = p.locator(".tutorial-globo").first();
  if ((await caja.count()) === 0) return;
  const texto = ((await caja.textContent().catch(() => "")) ?? "").slice(0, 60);
  if (texto && !lecciones.has(texto)) {
    lecciones.add(texto);
    await p.waitForTimeout(500);
    await p.screenshot({ path: `${CAPTURAS}reinosred-leccion-${++capturas}.png` });
  }
  await p
    .locator(".tutorial-globo .sigue")
    .click({ timeout: 1500 })
    .catch(() => undefined);
}

/** Hace lo que toque en esta pantalla; devuelve la fase. */
async function paso(p: Page): Promise<string> {
  const fase = (await p.locator("main.reinos").getAttribute("data-fase")) ?? "";
  await leccion(p);
  if (await hay(p, ".rn-batalla, .rn-escena")) return fase;
  const clic = (s: string) =>
    p
      .locator(s)
      .first()
      .click({ timeout: 2500 })
      .catch(() => undefined);
  if (await hay(p, ".rn-puja .rn-sello:not(:disabled)")) {
    await clic(".rn-moneda");
    await clic(".rn-puja .rn-sello");
  } else if (await hay(p, ".rn-mano .rn-carta")) {
    if ((await p.locator(".rn-carta.elegida").count()) < 2) await clic(".rn-carta:not(.elegida)");
    else await clic(".rn-mano .rn-sello");
  } else if (await hay(p, ".rn-rueda .rn-sello:not(:disabled)")) await clic(".rn-rueda .rn-sello");
  else {
    const destino = await p.evaluate(
      () => document.querySelector("path.territorio.res-destino")?.id ?? null,
    );
    if (destino) await tocarTerritorio(p, destino).catch(() => undefined);
    else if (await hay(p, ".rn-pasar.lista")) await clic(".rn-pasar");
  }
  return fase;
}

let fallo: unknown = null;
try {
  const a = await pagina("Ana", 844, 390, true);
  const b = await pagina("Beto", 1280, 800, false);
  await a.goto(`${servidor.url}/`);
  await pulsar(a, "Partida en línea");
  await a.getByLabel("Tu apodo").fill("Ana");
  await pulsar(a, "Crear sala");
  const codigo = (await a.locator(".codigo-grande").first().innerText()).trim();
  await abrirApartado(a, "Modo de victoria");
  await a.locator('input[name="modo"][value="reinos"]').click();
  await esperar(() => a.locator('input[name="modo"][value="reinos"]').isChecked(), {
    mensaje: "reinos confirmado por el servidor",
  });
  await a.screenshot({ path: `${CAPTURAS}reinosred-lobby.png` });
  await b.goto(`${servidor.url}/?sala=${codigo}`);
  await b.getByLabel("Tu apodo").fill("Beto");
  await pulsar(b, /^Unirse$/);
  await pulsar(b, /listo/i);
  await a.locator("#pestana-jugadores, [role=tab]").first().click();
  await pulsar(a, /Añadir bot/);
  await esperar(() => a.getByRole("button", { name: /^Empezar/ }).isEnabled(), {
    mensaje: "se puede empezar",
  });
  await pulsar(a, /^Empezar/);
  await a.locator("main.reinos").waitFor();
  await b.locator("main.reinos").waitFor();
  const fases = new Set<string>();
  let rondas = 0;
  let previa = "";
  const tope = Date.now() + 6 * 60_000;
  let cambio = Date.now();
  while (rondas < 2) {
    if (Date.now() > tope || Date.now() - cambio > 90_000) {
      await a.screenshot({ path: `${CAPTURAS}reinosred-parada-a.png` });
      await b.screenshot({ path: `${CAPTURAS}reinosred-parada-b.png` });
      assert.fail(`no avanza (fase ${previa}) ${errores.join(" / ")}`);
    }
    const fase = await paso(a);
    await paso(b);
    fases.add(fase);
    if (previa === "ordenes" && fase === "cartas") rondas++;
    if (fase !== previa) cambio = Date.now();
    previa = fase;
    await a.waitForTimeout(120);
  }
  // Los dos ven el mismo tablero.
  const tablero = (p: Page) =>
    p.evaluate(() =>
      [...document.querySelectorAll("g.insignia[data-territorio]")]
        .map((g) => g.textContent)
        .join("|"),
    );
  await esperar(async () => (await tablero(a)) === (await tablero(b)), {
    ms: 20_000,
    mensaje: "los dos tableros coinciden",
  });
  await b.reload();
  await b.locator("main.reinos .insignia").first().waitFor();
  assert.deepEqual([...fases].sort(), ["cartas", "ciudades", "mando", "ordenes", "puja"]);
  assert.deepEqual(errores, []);
  console.log(`reinos en línea: 2 rondas; lecciones vistas: ${lecciones.size}`);
  for (const l of lecciones) console.log(` - ${l}`);
} catch (e) {
  fallo = e;
} finally {
  await cerrarNavegador(nav);
  await servidor.detener();
  rmSync(carpeta, { recursive: true, force: true });
}
if (fallo) {
  console.error(fallo);
  process.exit(1);
}
process.exit(0);
