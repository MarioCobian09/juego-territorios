// Modo Reinos de punta a punta (SPEC-REG-004): una partida contra bots solo con toques, con las animaciones
// puestas, en teléfono y en computadora. Uso: `npx tsx e2e/reinos.e2e.ts [rondas]`; sin número, hasta que acabe.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "playwright-core";
import { build, preview } from "vite";
import { cerrarNavegador, desbordes, pulsar, tocarTerritorio } from "./ayudas";

const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const RONDAS = Number(process.argv[2] ?? 99);
const PANTALLAS = [
  { nombre: "movil", width: 844, height: 390, bots: 2 },
  // Con 3 jugadores hay mercenarios y se puja por mandarlos.
  { nombre: "escritorio", width: 1280, height: 800, bots: 1 },
].filter((p) => process.argv[3] === undefined || p.nombre === process.argv[3]);
mkdirSync(CAPTURAS, { recursive: true });
await build({ root: RAIZ, logLevel: "warn", build: { outDir: "dist-e2e", emptyOutDir: true } });
const servidor = await preview({
  root: RAIZ,
  build: { outDir: "dist-e2e" },
  preview: { port: 4176, strictPort: true, host: "127.0.0.1" },
});
const nav = await chromium.launch({ channel: "chrome" });

/** Lo que hay en pantalla ahora mismo. */
const mirar = (page: Page) =>
  page.evaluate(() => {
    const hay = (s: string) => document.querySelector(s) !== null;
    const ids = (s: string) =>
      [...document.querySelectorAll(`path.territorio${s}`)].map((x) => x.id);
    const jugada = ["ronda", "pujas", "jugada", "caida"].find((x) => hay(`.rn-escena.rn-${x}`));
    return {
      fase: document.querySelector("main")?.getAttribute("data-fase") ?? "",
      resultados: hay("main.resultados"),
      coronacion: hay(".rn-coronacion"),
      batalla: hay(".rn-batalla"),
      dados: document.querySelectorAll(".rn-tirada .rn-dado").length,
      escena: jugada ?? null,
      puja: hay(".rn-puja"),
      mano: document.querySelectorAll(".rn-mano .rn-carta").length,
      mercado: hay(".rn-mercado"),
      rueda: hay(".rn-rueda"),
      sello: hay(".rn-rueda .rn-sello:not(:disabled)"),
      lista: hay(".rn-pasar.lista"),
      // En 3D, en el lienzo que hay sobre el mapa; sin 3D, el dibujo plano que viaja.
      vuela: hay(".rn-vuela") || hay(".viaje") || hay('.mapa-teatro:not([style*="display: none"])'),
      destinos: ids(".res-destino"),
      elegidos: ids(".res-seleccionado"),
      primero: document.querySelector(".rn-casa.activa")?.getAttribute("data-jugador") ?? null,
    };
  });

let fallo: unknown = null;
try {
  for (const pantalla of PANTALLAS) {
    const t0 = Date.now();
    const ctx = await nav.newContext({
      viewport: { width: pantalla.width, height: pantalla.height },
      hasTouch: pantalla.nombre === "movil",
    });
    await ctx.addInitScript(
      "window.__name = (f) => f; try { localStorage.setItem('territorios:tutorial', JSON.stringify({ sabeJugar: true, sabeReinos: true, aprendidas: [] })); } catch {}",
    );
    const page = await ctx.newPage();
    page.setDefaultTimeout(8000);
    const errores: string[] = [];
    page.on("console", (m) => m.type() === "error" && errores.push(m.text()));
    page.on("pageerror", (e) => errores.push(String(e)));
    const vistas = new Set<string>();
    const captura = async (que: string) => {
      if (vistas.has(que)) return;
      vistas.add(que);
      await page.screenshot({ path: `${CAPTURAS}reinos-${pantalla.nombre}-${que}.png` });
    };

    await page.goto("http://127.0.0.1:4176/");
    await pulsar(page, "Partida local");
    await page.locator('input[name="modo"][value="reinos"]').check();
    await captura("00-modo");
    await pulsar(page, /^Siguiente$/);
    await pulsar(page, /^Siguiente$/);
    for (let i = 0; i < pantalla.bots; i++) await pulsar(page, /Añadir bot/);
    await pulsar(page, /^Siguiente$/);
    await pulsar(page, /^Empezar$/);
    await page.locator("main.reinos .insignia").first().waitFor();
    await page.getByRole("button", { name: "Animaciones al doble de velocidad" }).click();

    let quieto = 0;
    let vueltas = 0;
    let ultima = "";
    let marchas = 0;
    let origenes = 0;
    for (;;) {
      const m = await mirar(page);
      if (m.resultados) break;
      assert.ok(Date.now() - t0 < 15 * 60_000, "la partida no acaba");
      const firma = JSON.stringify(m);
      quieto = firma === ultima ? quieto + 1 : 0;
      ultima = firma;
      if (process.env.DEPURA && ++vueltas % 40 === 0) console.log(firma);
      assert.ok(quieto < 200, `parada: ${firma}`);
      if (m.coronacion) {
        await page.waitForTimeout(900);
        await captura("90-coronacion");
      } else if (m.batalla) {
        if (m.dados > 0) {
          await page.waitForTimeout(350);
          await captura(`50-batalla-${[...vistas].filter((x) => x.startsWith("50")).length % 4}`);
        }
      } else if (m.escena) {
        await page.waitForTimeout(250);
        await captura(`10-${m.escena}`);
      } else if (m.puja) {
        await page.waitForTimeout(700);
        await captura(m.fase === "mando" ? "22-mando" : "01-puja");
        const monedas = page.locator(".rn-moneda");
        await monedas.nth(0).click();
        await monedas.nth(1).click();
        await page.locator(".rn-puja .rn-sello").click();
      } else if (m.mano > 0) {
        const ronda = Number(
          await page.evaluate(() => document.querySelectorAll(".rn-carta").length),
        );
        await page.waitForTimeout(900);
        await captura("20-mano");
        assert.deepEqual(await desbordes(page), [], "se sale de la pantalla");
        const cartas = page.locator(".rn-carta");
        await cartas.nth(marchas % m.mano).click();
        await cartas.nth((marchas + 3) % m.mano).click();
        await captura("21-dos-cartas");
        await page.locator(".rn-mano .rn-sello").click();
        marchas++;
        if (marchas > RONDAS) break;
        assert.ok(ronda >= 2);
      } else if (m.sello) {
        await page.waitForTimeout(380);
        await captura(m.fase === "ciudades" ? "03-ciudad" : "31-cuantos");
        const todos = page.locator(".rn-todos:not(:disabled)");
        if ((await todos.count()) > 0 && marchas % 2 === 0) await todos.click();
        await page
          .locator(".rn-rueda .rn-sello")
          .click({ timeout: 2000 })
          .catch(() => undefined);
      } else if (m.destinos.length > 0 && origenes < 4) {
        await page.waitForTimeout(150);
        await captura(
          m.mercado ? "32-mercado" : m.fase === "ciudades" ? "02-ciudades" : "30-elegir",
        );
        // Cobra una vez y compra la siguiente.
        if (m.mercado && marchas % 2 === 0) {
          const ficha = page.locator(".rn-puesto:not(:disabled):not(.tomada)").first();
          if (
            (await page.locator(".rn-puesto.tomada").count()) === 0 &&
            (await ficha.count()) > 0
          ) {
            await ficha.click();
            await page.waitForTimeout(300);
            const donde = (await mirar(page)).destinos[0];
            if (donde) {
              await tocarTerritorio(page, donde);
              await page.waitForTimeout(350);
              await captura("33-compra");
              await page.locator(".rn-mercado .rn-sello").click();
            }
            continue;
          }
        }
        origenes++;
        const cual = m.destinos[(marchas * 7 + origenes) % m.destinos.length] as string;
        await tocarTerritorio(page, cual);
      } else if (m.lista) {
        origenes = 0;
        await page.locator(".rn-pasar").click();
        await page.waitForTimeout(120);
        const otra = await mirar(page);
        if (otra.lista && !otra.rueda) await page.locator(".rn-pasar").click();
      } else if (m.vuela) await captura("40-marcha");
      if (!m.lista && m.fase === "ordenes") origenes = 0;
      await page.waitForTimeout(90);
    }
    if (RONDAS === 99) {
      await page.locator("main.resultados").waitFor();
      await captura("99-resultados");
    }
    assert.deepEqual(errores, [], "errores en la consola");
    console.log(
      `reinos ${pantalla.nombre}: ${marchas} rondas en ${Math.round((Date.now() - t0) / 1000)} s, ${vistas.size} capturas`,
    );
    await ctx.close();
  }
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
