// Cada modo de juego, de «Preparar» a la pantalla final, en un navegador real (SPEC-REG-003).
// La persona juega su primer turno con toques; después pasa a «Auto (desarrollo)» y sigue la partida.
// Uso: `corepack pnpm e2e:modos`.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { build, preview } from "vite";
import {
  cerrarNavegador,
  hayBoton,
  jugarUnPaso,
  pasoEnPantalla,
  pulsar,
  type EstadoJugador,
} from "./ayudas";

const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const MAX_FIN_MS = 5 * 60_000;
const MODOS = [
  { modo: "secret-missions", motivo: /cumplió su misión secreta|conquistó el mundo/ },
  { modo: "headquarters", motivo: /capturó los cuarteles|conquistó el mundo/ },
  { modo: "turn-limit", motivo: /más territorios al terminar|conquistó el mundo/ },
] as const;

await build({
  root: RAIZ,
  logLevel: "warn",
  define: { "import.meta.env.VITE_PERMITIR_AUTO": JSON.stringify("1") },
  build: { outDir: "dist-e2e", emptyOutDir: true },
});
const servidor = await preview({
  root: RAIZ,
  build: { outDir: "dist-e2e" },
  preview: { port: 4173, strictPort: true, host: "127.0.0.1" },
});
const navegador = await chromium.launch({ channel: "chrome" });
let fallo: unknown = null;
try {
  mkdirSync(CAPTURAS, { recursive: true });
  for (const { modo, motivo } of MODOS) {
    const t0 = Date.now();
    const ctx = await navegador.newContext({
      viewport: { width: 844, height: 390 },
      hasTouch: true,
    });
    await ctx.addInitScript(
      "window.__name = (f) => f; try { localStorage.setItem('territorios:tutorial', JSON.stringify({ sabeJugar: true })); } catch {}",
    );
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const errores: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errores.push(m.text());
    });
    page.on("pageerror", (e) => errores.push(e.message));
    const captura = (que: string) =>
      page.screenshot({ path: `${CAPTURAS}modo-${modo}-${que}.png` });
    await page.goto("http://127.0.0.1:4173/?auto=1&semilla=3");
    await pulsar(page, "Partida local");
    await page.locator(`input[name="modo"][value="${modo}"]`).check();
    if (modo === "turn-limit") {
      const rondas = page.getByRole("spinbutton", { name: "Número de rondas" });
      await rondas.fill("3");
      await rondas.blur();
    }
    await pulsar(page, /^Siguiente$/);
    await page.locator('input[name="mapa"][value="clasico"]').check();
    await pulsar(page, /^Siguiente$/);
    // Misiones y cuartel ya añadieron el tercer jugador; con límite de rondas se añade aquí.
    if (modo === "turn-limit") await pulsar(page, "Añadir bot");
    await pulsar(page, /^Siguiente$/);
    await captura("preparar");
    await pulsar(page, "Empezar");
    await page.locator(".panel-acciones").waitFor({ state: "attached" });

    const est: EstadoJugador = { ataques: 0, movio: false, terminados: 0, pasos: [] };
    let visto = false;
    let cartaVista = false;
    for (let i = 0; est.terminados < 1 && i < 600; i++) {
      if ((await page.getByRole("heading", { name: "Fin de la partida" }).count()) > 0) break;
      // La carta de la misión sale sola; desde ella se ve en el mapa.
      if (modo === "secret-missions" && !cartaVista) {
        // Sale al empezar el primer turno y el cálculo de refuerzos espera a que se cierre.
        if ((await pasoEnPantalla(page)) === "inicio-turno")
          await page.getByRole("button", { name: "Ver en el mapa" }).waitFor();
      }
      if (await hayBoton(page, "Ver en el mapa")) {
        await pulsar(page, "Ver en el mapa");
        const texto = await page.getByRole("region", { name: "Misión" }).innerText();
        assert.match(texto, /Conquista|Ocupa|Elimina/, "la misión se lee en la franja");
        await page.waitForTimeout(900);
        await captura("mision");
        await page.getByRole("button", { name: "Cerrar", exact: true }).click();
        cartaVista = true;
      }
      if (!visto && (await pasoEnPantalla(page)) === "refuerzo") {
        visto = true;
        if (modo === "headquarters") {
          // Los tres cuarteles, a la vista de todos.
          assert.equal(await page.locator(".insignia-cuartel").count(), 3, "cuarteles en el mapa");
        }
        await captura("turno");
      }
      await jugarUnPaso(page, est, 1);
    }
    const limite = Date.now() + MAX_FIN_MS;
    while ((await page.getByRole("heading", { name: "Fin de la partida" }).count()) === 0) {
      assert.ok(Date.now() < limite, `${modo}: la partida no terminó a tiempo`);
      if (await hayBoton(page, "Auto (desarrollo)")) await pulsar(page, "Auto (desarrollo)");
      else await page.waitForTimeout(250);
    }
    if (modo === "secret-missions") assert.ok(cartaVista, "salió la carta de la misión");
    const ganador = await page.locator(".ganador").innerText();
    assert.match(ganador, motivo, `${modo}: motivo de la victoria`);
    if (modo === "secret-missions")
      assert.equal(
        await page.locator(".ranking-mision").count(),
        3,
        "las tres misiones, reveladas",
      );
    await captura("fin");
    assert.deepEqual(errores, [], `${modo}: errores de consola`);
    console.log(`OK ${modo} (${Math.round((Date.now() - t0) / 1000)} s): ${ganador}`);
    await ctx.close();
  }
} catch (e) {
  fallo = e;
} finally {
  if (fallo) console.error(fallo);
  await cerrarNavegador(navegador);
  await servidor.close();
}
if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("e2e de modos: todo bien");
process.exit(0);
