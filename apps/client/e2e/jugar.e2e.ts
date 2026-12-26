// Prueba de punta a punta (SPEC-UX-001 CA-3/4/7, SPEC-ARQ-005 CA-3/4/5/6): arranca `vite preview`,
// abre Chrome (playwright-core, sin descargar nada) y juega partidas completas solo con toques.
// Uso: `corepack pnpm e2e` (compila antes). `?auto=1` es una ayuda de desarrollo documentada en el
// README: los bots juegan sin pausa y aparece «Auto (desarrollo)», que pasa al humano a bot.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Browser } from "playwright-core";
import { build, preview } from "vite";
import {
  cerrarNavegador,
  desbordes,
  guardado,
  hayBoton,
  jugarUnPaso,
  medidasPanelAtaque,
  pasoEnPantalla,
  pildorasRecortadas,
  pulsar,
  saltarDados,
  textoBarra,
  type EstadoJugador,
} from "./ayudas";

const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
const PANTALLAS = [
  { nombre: "movil", width: 844, height: 390 }, // en horizontal: en vertical se pide girar el teléfono
  { nombre: "escritorio", width: 1280, height: 800 },
] as const;
const MAPAS = ["mundo", "clasico", "europa", "mexico", "archipielago", "japon"] as const;
/** Tiempo máximo (ms) para que una partida llegue a GAME_OVER una vez en «auto». */
const MAX_FIN_MS = 5 * 60_000;

// La ayuda `?auto=1` solo existe en esta compilación (VITE_PERMITIR_AUTO=1), que va a `dist-e2e/`:
// la compilación normal (`dist/`) la ignora.
const RAIZ = fileURLToPath(new URL("..", import.meta.url));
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
const URL_BASE = "http://127.0.0.1:4173/";
let navegador: Browser | null = null;
let fallo: unknown = null;
const resumen: string[] = [];

async function partida(
  mapa: (typeof MAPAS)[number],
  pantalla: (typeof PANTALLAS)[number],
  humanos: 1 | 2,
  semilla = 1,
): Promise<void> {
  const etiqueta = `${mapa} ${pantalla.width}x${pantalla.height} ${humanos}H`;
  const t0 = Date.now();
  const ctx = await navegador!.newContext({
    viewport: { width: pantalla.width, height: pantalla.height },
    hasTouch: pantalla.nombre === "movil",
  });
  // tsx compila con keepNames: las funciones que se evalúan en la página necesitan `__name`.
  await ctx.addInitScript(
    "window.__name = (f) => f; try { localStorage.setItem('territorios:tutorial', JSON.stringify({ sabeJugar: true })); } catch {}",
  );
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  await saltarDados(page);
  const errores: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errores.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errores.push(`pageerror: ${e.message}`));
  let n = 0;
  let estGlobal: EstadoJugador | null = null;
  const captura = (que: string) =>
    page.screenshot({
      path: `${CAPTURAS}${mapa}-${pantalla.nombre}-${humanos}H-${String(++n).padStart(2, "0")}-${que}.png`,
    });
  const sinDesbordes = async (donde: string) => {
    const d = await desbordes(page);
    assert.deepEqual(d, [], `${etiqueta}: desbordes en ${donde}`);
  };

  try {
    // Inicio → Preparar
    await page.goto(`${URL_BASE}?auto=1&semilla=${semilla}`);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await sinDesbordes("inicio");
    await pulsar(page, "Partida local");
    await sinDesbordes("preparar-modo");
    await pulsar(page, /^Siguiente$/);
    await page.locator(`input[name="mapa"][value="${mapa}"]`).check();
    await sinDesbordes("preparar");
    await captura("preparar");
    await pulsar(page, /^Siguiente$/);
    // Hasta 3 jugadores: con 2 humanos se añade una persona; con 1, un bot.
    await pulsar(page, humanos === 2 ? "Añadir jugador" : "Añadir bot");
    await sinDesbordes("preparar-jugadores");
    await pulsar(page, /^Siguiente$/);
    await sinDesbordes("preparar-preparacion");
    await pulsar(page, "Empezar");
    await page
      .locator(".panel-acciones, button:has-text('Soy ')")
      .first()
      .waitFor({ state: "attached" });

    if (pantalla.nombre === "movil") {
      // Sin desbordes a 360 px de ancho (SPEC-UX-001 CA-4).
      await page.setViewportSize({ width: 360, height: 740 });
      await page.waitForTimeout(150);
      await sinDesbordes("360 px");
      await captura("360px");
      await page.setViewportSize({ width: pantalla.width, height: pantalla.height });
      await page.waitForTimeout(150);
    }

    // Con dos humanos, antes del mapa está la pantalla de relevo.
    if (await page.getByRole("button", { name: /^Soy / }).count()) {
      await page.waitForTimeout(350); // el relevo ignora toques durante 300 ms
      await pulsar(page, /^Soy /);
    }
    await page.locator(".mapa-vista svg").first().waitFor({ state: "attached" });

    // Zoom 1: las píldoras de continente se ven enteras (inquietud de la Tarea 7).
    assert.deepEqual(await pildorasRecortadas(page), [], `${etiqueta}: píldoras recortadas`);

    // Primer turno completo de cada humano, solo con toques.
    const est: EstadoJugador = { ataques: 0, movio: false, terminados: 0, pasos: [] };
    estGlobal = est;
    const vistos = new Set<string>();
    let medido = false;
    const comprobarPanelAtaque = async (cuando: string) => {
      const m = await medidasPanelAtaque(page);
      assert.ok(m, "sin panel");
      if (pantalla.nombre === "movil") {
        assert.ok(
          m.altoRelativo <= 0.4,
          `${etiqueta}: panel de ataque ${m.altoRelativo} (${cuando})`,
        );
      }
      assert.ok(
        m.hastaQuedarme && m.cancelar,
        `${etiqueta}: botones fuera de vista ${JSON.stringify(m)} (${cuando})`,
      );
    };
    const meta = humanos; // turnos que deben terminarse (uno por humano)
    for (let i = 0; est.terminados < meta && i < 600; i++) {
      const paso = await pasoEnPantalla(page);
      if (paso && !vistos.has(paso)) {
        vistos.add(paso);
        await sinDesbordes(`paso ${paso}`);
        if (["refuerzo", "ataque-opciones", "conquista", "ataque-menu"].includes(paso))
          await captura(paso);
      }
      if (paso === "ataque-opciones" && !medido) {
        medido = true;
        await comprobarPanelAtaque("sin resultado previo");
        // Una tirada suelta: si no conquista, el panel queda con el resultado (el caso más alto).
        await pulsar(page, "Tirar una vez");
        await page.waitForTimeout(400);
        if ((await pasoEnPantalla(page)) === "ataque-opciones") {
          await comprobarPanelAtaque("con resultado de la tirada");
          await captura("ataque-con-resultado");
        }
      }
      await jugarUnPaso(page, est, 1);
    }
    assert.ok(
      est.terminados >= meta,
      `${etiqueta}: el primer turno no terminó (${est.pasos.slice(-8)})`,
    );
    for (const p of ["refuerzo", "ataque-menu", "ataque-opciones"])
      assert.ok(vistos.has(p), `${etiqueta}: nunca apareció el paso ${p}`);

    // Segundo turno: hasta llegar al refuerzo; ahí se recarga y se continúa (UX-001 CA-7, ARQ-005 CA-6).
    for (let i = 0; i < 600; i++) {
      if ((await pasoEnPantalla(page)) === "refuerzo") break;
      await jugarUnPaso(page, est, 1);
    }
    assert.equal(await pasoEnPantalla(page), "refuerzo", `${etiqueta}: no llegó al 2.º refuerzo`);
    const antes = await guardado(page);
    const turnoDe = async () => /^.*?Turno d+/.exec(await textoBarra(page))?.[0];
    const turnoAntes = await turnoDe();
    await page.reload();
    await pulsar(page, "Continuar partida");
    await page
      .locator(".panel-acciones, button:has-text('Soy ')")
      .first()
      .waitFor({ state: "attached" });
    if (await page.getByRole("button", { name: /^Soy / }).count()) await jugarUnPaso(page, est, 1); // relevo (espera 350 ms antes)
    await page.locator(".panel-acciones").waitFor({ state: "attached" });
    assert.deepEqual(await guardado(page), antes, `${etiqueta}: el guardado cambió al recargar`);
    assert.equal(await turnoDe(), turnoAntes, `${etiqueta}: cambió el jugador o el turno`);
    // Lo pendiente de confirmar no se guarda: tras recargar el turno vuelve a su inicio.
    if ((await pasoEnPantalla(page)) === "inicio-turno") {
      await page.waitForFunction(
        () =>
          document.querySelector(".panel-acciones")?.getAttribute("data-paso") !== "inicio-turno",
        undefined,
        { timeout: 15000 },
      ); // arranca solo tras el cálculo
    }
    assert.equal(
      await pasoEnPantalla(page),
      "refuerzo",
      `${etiqueta}: la partida no sigue jugable`,
    );
    await captura("recargada");
    await sinDesbordes("tras recargar");

    // «Auto (desarrollo)»: los humanos pasan a bot y la partida llega sola a GAME_OVER.
    const limite = Date.now() + MAX_FIN_MS;
    for (;;) {
      if (await page.getByRole("heading", { name: "Fin de la partida" }).count()) break;
      assert.ok(Date.now() < limite, `${etiqueta}: la partida no terminó a tiempo`);
      if (await hayBoton(page, "Auto (desarrollo)")) await pulsar(page, "Auto (desarrollo)");
      else if (await page.getByRole("button", { name: /^Soy / }).count())
        await jugarUnPaso(page, est, 0);
      else await page.waitForTimeout(250);
    }
    await sinDesbordes("resultados");
    await captura("resultados");
    for (const pestana of ["Destacados", "Evolución"]) {
      const boton = page.getByRole("tab", { name: pestana });
      if ((await boton.count()) === 0) continue;
      await boton.click();
      await sinDesbordes(pestana);
      await captura(pestana);
    }
    // Tras recargar no hay crónica: sin pestañas, queda solo el ranking.
    const ranking = page.getByRole("tab", { name: "Ranking" });
    if (await ranking.count()) await ranking.click();
    await page.locator(".ranking-jugador").last().click();
    await captura("resaltado");
    await page.setViewportSize({ width: 667, height: 375 });
    await page.waitForTimeout(300);
    await sinDesbordes("resultados 667x375");
    await captura("resultados-667");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(300);
    await sinDesbordes("resultados en vertical");
    await captura("resultados-vertical");
    assert.deepEqual(errores, [], `${etiqueta}: errores de consola`);
    resumen.push(
      `OK ${etiqueta} (${Math.round((Date.now() - t0) / 1000)} s, ${est.pasos.length} pasos propios)`,
    );
  } catch (e) {
    await captura("fallo").catch(() => undefined);
    console.error(
      `pasos propios (últimos): ${estGlobal?.pasos.slice(-25).join(" > ")} | terminados ${estGlobal?.terminados}`,
    );
    if (errores.length) console.error(errores.join("\n"));
    throw e;
  } finally {
    await ctx.close();
  }
}

try {
  mkdirSync(CAPTURAS, { recursive: true });
  navegador = await chromium.launch({ channel: "chrome" });
  const filtro = process.env.E2E_FILTRO ?? "";
  const quiere = (c: string) => c.includes(filtro);
  for (const mapa of MAPAS)
    for (const p of PANTALLAS) if (quiere(`${mapa}-${p.nombre}-1`)) await partida(mapa, p, 1);
  if (quiere("mundo-escritorio-2")) await partida("mundo", PANTALLAS[1], 2); // 2 humanos + 1 bot (ARQ-005 CA-3), con relevo
} catch (e) {
  fallo = e;
} finally {
  if (fallo) console.error(fallo);
  await cerrarNavegador(navegador);
  await servidor.close();
}
for (const l of resumen) console.log(l);
if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("e2e: todo bien");
process.exit(0);
