// Ayudantes de la prueba de punta a punta: leen la INTERFAZ (DOM) y la manejan con clics/toques.
// Nunca miran el estado interno de la aplicación (solo, para CA-6 de ARQ-005, el guardado en
// localStorage, que es lo que persiste el navegador).
import assert from "node:assert/strict";
import type { Browser, Page } from "playwright-core";

export const CLAVE_GUARDADO = "territorios:partida";

/** Cierra el navegador sin quedarse colgado: Chrome a veces no contesta al cierre. */
export const cerrarNavegador = async (n: Browser | null | undefined): Promise<void> => {
  if (!n) return;
  await Promise.race([n.close().catch(() => undefined), new Promise((r) => setTimeout(r, 5000))]);
};

/** Paso que muestra el panel de acciones (`data-paso`), o null si no hay panel (relevo, aviso…). */
export const pasoEnPantalla = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.querySelector(".panel-acciones")?.getAttribute("data-paso") ?? null);

/** Territorios resaltados en el mapa (`elegible` o `destino`), leídos de los contornos dibujados. */
export const resaltados = (page: Page, como: "elegible" | "destino"): Promise<string[]> =>
  page.evaluate(
    (c) =>
      Array.from(document.querySelectorAll(`.resalte-${c}[data-territorio]`)).map(
        (e) => e.getAttribute("data-territorio") ?? "",
      ),
    como,
  );

/** Objetivos de ataque posibles (más claros, sin contorno) mientras se elige a quién atacar. */
/** Territorios marcados como objetivo (ataque o mover); primero los que se ven en pantalla. */
export const objetivos = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const visible = (e: Element) => {
      const r = e.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return x > 0 && y > 0 && x < innerWidth && y < innerHeight ? 0 : 1;
    };
    return Array.from(document.querySelectorAll("path.territorio.res-objetivo"))
      .sort((a, b) => visible(a) - visible(b))
      .map((e) => e.id);
  });

export const hayBoton = async (page: Page, nombre: string | RegExp): Promise<boolean> =>
  (await page.getByRole("button", { name: nombre }).count()) > 0;

export async function pulsar(page: Page, nombre: string | RegExp): Promise<void> {
  await page.getByRole("button", { name: nombre }).first().click();
}

/** Con un territorio elegido, pulsa el ✓ que sale junto a él (ignora toques recién abierto). */
export async function confirmarEnMapa(page: Page): Promise<void> {
  await page.waitForTimeout(450);
  await page.locator(".circulo-confirmar").click({ timeout: 8000 });
}

/** Con un territorio elegido, coloca todo lo que queda con el selector que sale junto a él. */
async function colocarTodos(page: Page): Promise<void> {
  // Con un solo ejército por colocar el selector no ofrece «Todos»: basta «+».
  await page.waitForTimeout(450); // el selector ignora toques recién abierto (toque fantasma)
  // El selector va con aria-hidden (no es para lectores de pantalla): se busca por clase. «Todos»
  // queda bajo la tarjeta inferior en pantallas bajas, así que se activa sin clic de ratón.
  const rueda = page.locator(".botones-circulo");
  await rueda.first().waitFor({ timeout: 8000 });
  const todos = rueda.locator(".rueda-todos:not([disabled])");
  await (
    (await todos.count())
      ? todos.first()
      : rueda.locator(".circulo-boton:not(.circulo-confirmar)").nth(1)
  ).dispatchEvent("click");
}

/** Toca un territorio: busca un punto de su relleno que de verdad reciba el toque y hace clic ahí. */
export async function tocarTerritorio(page: Page, id: string): Promise<void> {
  // La cámara puede estar animándose (acercar/inclinar): se reintenta hasta que el territorio se vea.
  for (let intento = 0; ; intento++) {
    const punto = await page.evaluate((idT) => {
      const p = document.getElementById(idT) as SVGGeometryElement | null;
      const svg = p?.ownerSVGElement;
      const m = p?.getScreenCTM();
      if (!p || !svg || !m) return { diag: "sin trazado" };
      const b = p.getBBox();
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const candidatos: { x: number; y: number; d: number }[] = [];
      const N = 60;
      for (let i = 0; i <= N; i++) {
        for (let j = 0; j <= N; j++) {
          const x = b.x + (b.width * i) / N;
          const y = b.y + (b.height * j) / N;
          candidatos.push({ x, y, d: (x - cx) ** 2 + (y - cy) ** 2 });
        }
      }
      candidatos.sort((a, c) => a.d - c.d);
      for (const c of candidatos) {
        const pt = svg.createSVGPoint();
        pt.x = c.x;
        pt.y = c.y;
        if (!p.isPointInFill(pt)) continue;
        const s = pt.matrixTransform(m);
        const el = document.elementFromPoint(s.x, s.y);
        if (el === p) return { x: s.x, y: s.y };
      }
      const r = p.getBoundingClientRect();
      return {
        diag: `bbox en pantalla ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}; encima: ${((e) => `${e?.tagName}.${e?.getAttribute("class")}`)(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))}`,
      };
    }, id);
    if (!punto || punto.x === undefined || punto.y === undefined) {
      if (intento < 12) {
        await page.waitForTimeout(250);
        continue;
      }
      assert.fail(`no hay un punto tocable del territorio ${id}: ${punto?.diag}`);
    }
    await page.mouse.click(punto.x, punto.y);
    return;
  }
}

/** Desbordes horizontales (`scrollWidth > clientWidth`) de la página y de sus zonas principales. */
const medirDesbordes = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const malos: string[] = [];
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth) malos.push(`html ${de.scrollWidth}>${de.clientWidth}`);
    for (const sel of [
      "main",
      ".barra-fase",
      ".partida-nav",
      ".partida-lateral",
      ".partida-inferior",
      ".panel-acciones",
    ]) {
      for (const e of Array.from(document.querySelectorAll(sel))) {
        if (e.scrollWidth > e.clientWidth) malos.push(`${sel} ${e.scrollWidth}>${e.clientWidth}`);
      }
    }
    return malos;
  });

/** Píldoras de continente que se salen de la vista del mapa (con zoom 1 deben verse enteras). */
export const pildorasRecortadas = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const vista = document.querySelector(".mapa-vista")?.getBoundingClientRect();
    if (!vista) return ["sin mapa"];
    const malas: string[] = [];
    for (const g of Array.from(document.querySelectorAll("#bonos > g[data-continente]"))) {
      const r = g.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.left < vista.left - 0.5 || r.right > vista.right + 0.5)
        malas.push(
          `${g.getAttribute("data-continente")} ${Math.round(r.left)}..${Math.round(r.right)}`,
        );
    }
    return malas;
  });

/** Medidas del panel de ataque con opciones: alto relativo y si sus botones clave se ven sin desplazar. */
export const medidasPanelAtaque = (page: Page) =>
  page.evaluate(() => {
    const panel = document.querySelector<HTMLElement>(".partida-inferior");
    if (!panel) return null;
    const pr = panel.getBoundingClientRect();
    const visible = (nombre: RegExp): boolean => {
      const b = Array.from(document.querySelectorAll("button")).find((x) =>
        nombre.test(x.getAttribute("aria-label") ?? x.textContent ?? ""),
      );
      if (!b) return false;
      const r = b.getBoundingClientRect();
      return r.top >= pr.top - 0.5 && r.bottom <= pr.bottom + 0.5 && r.bottom <= innerHeight;
    };
    return {
      altoRelativo: pr.height / innerHeight,
      desplazable: panel.scrollHeight > panel.clientHeight + 1,
      // «Hasta quedarme» va solo para lectores de pantalla; en pantalla, el botón de tirar.
      hastaQuedarme: visible(/Tirar una vez/),
      cancelar: visible(/^Cancelar/),
    };
  });

export const textoBarra = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector(".barra-fase")?.textContent ?? "");

/** Guardado de la partida tal como lo deja el navegador (JSON ya leído). */
export const guardado = async (page: Page): Promise<unknown> => {
  const crudo = await page.evaluate((k) => localStorage.getItem(k), CLAVE_GUARDADO);
  assert.ok(crudo, "no hay partida guardada");
  return JSON.parse(crudo);
};

export interface EstadoJugador {
  ataques: number;
  movio: boolean;
  /** Turnos que el humano ya terminó. */
  terminados: number;
  pasos: string[];
}

/**
 * Hace UNA cosa con la interfaz (solo clics y toques). Port de `jugarUnPaso` de las pruebas de
 * componentes. `alVer(paso)` deja comprobar la pantalla justo cuando aparece cada paso.
 */
let esperasCalculo = 0;
const textoTarjeta = (page: Page): Promise<string> =>
  page.evaluate(() => document.querySelector(".tarjeta-inferior")?.textContent ?? "0");

/** Los dados tapan los botones hasta que acaban: si estorban a un toque, se saltan como haría cualquiera. */
export const saltarDados = (page: Page) =>
  page.addLocatorHandler(page.locator(".batalla-lienzo"), async () => {
    await page
      .locator(".batalla-saltar")
      .dispatchEvent("click", undefined, { timeout: 500 })
      .catch(() => undefined);
  });

export async function jugarUnPaso(
  page: Page,
  est: EstadoJugador,
  ataquesPorTurno: number,
): Promise<void> {
  const soy = page.getByRole("button", { name: /^Soy / });
  if (await soy.count()) {
    await page.waitForTimeout(350); // el relevo ignora toques durante 300 ms
    return void (await soy.first().click());
  }
  // La carta de la misión tarda un momento en guardarse: se espera a que se vaya.
  if (await page.locator(".mision-velo.guardando").count())
    return void (await page.waitForTimeout(60));
  if (await hayBoton(page, "Entendido")) return void (await pulsar(page, "Entendido"));
  const paso = await pasoEnPantalla(page);
  const [primero] = await resaltados(page, "elegible");
  // La interfaz aún se está repintando (p. ej. esperando a otro humano): se vuelve a mirar.
  const [destinoRes] =
    paso === "ataque-destino" || paso === "mover-destino"
      ? await objetivos(page)
      : await resaltados(page, "destino");
  const sinPrimero = ["reclamar", "elegir-cuartel", "colocar-inicial", "refuerzo", "mover-origen"];
  if (
    (paso && sinPrimero.includes(paso) && !primero) ||
    (/-destino$/.test(paso ?? "") && !destinoRes)
  ) {
    await page.waitForTimeout(60);
    return;
  }
  est.pasos.push(paso ?? "-");
  switch (paso) {
    case "reclamar":
      await tocarTerritorio(page, primero as string);
      await confirmarEnMapa(page);
      break;
    case "elegir-cuartel":
      await tocarTerritorio(page, primero as string);
      await confirmarEnMapa(page);
      break;
    case "colocar-inicial": {
      // Mientras se muestra el cálculo de ejércitos iniciales el contador marca 0 y aún no son elegibles
      // los propios: se vuelve a mirar unos segundos (si no cambia, se sigue como antes).
      if (esperasCalculo < 40 && /^0(?!.*eutral)/.test(await textoTarjeta(page))) {
        esperasCalculo++;
        return void (await page.waitForTimeout(150));
      }
      esperasCalculo = 0;
      await tocarTerritorio(page, primero as string);
      await colocarTodos(page);
      await pulsar(page, /^Finalizar/); // «Siguiente» de la barra de fases confirma lo colocado
      break;
    }
    case "inicio-turno":
      est.ataques = ataquesPorTurno;
      est.movio = false;
      await page.waitForFunction(
        () =>
          document.querySelector(".panel-acciones")?.getAttribute("data-paso") !== "inicio-turno",
        undefined,
        { timeout: 15000 },
      ); // arranca solo tras el cálculo
      break;
    case "canje":
      await pulsar(page, (await hayBoton(page, "Ahora no")) ? "Ahora no" : "Canjear");
      break;
    case "refuerzo":
      await tocarTerritorio(page, primero as string);
      await colocarTodos(page);
      await pulsar(page, /^Finalizar/);
      break;
    case "ataque-menu":
      // Sin menú: tocar un territorio propio ya es atacar; «Siguiente» (arriba) pasa a mover o termina.
      if (primero && est.ataques > 0) {
        est.ataques--;
        await tocarTerritorio(page, primero);
      } else {
        // «Finalizar» pasa a mover tropas o, si no hay nada que mover, termina el turno: se ve después.
        await pulsar(page, /^Finalizar/);
        await page
          .waitForFunction(
            () =>
              document.querySelector(".panel-acciones")?.getAttribute("data-paso") !==
              "ataque-menu",
            undefined,
            { timeout: 2500 },
          )
          .catch(() => undefined);
        if ((await pasoEnPantalla(page))?.startsWith("mover")) est.movio = true;
        else est.terminados++;
      }
      break;
    case "ataque-origen":
      if (primero) await tocarTerritorio(page, primero);
      else await pulsar(page, "Cancelar");
      break;
    case "ataque-destino": {
      const [destino] = await objetivos(page);
      await tocarTerritorio(page, destino as string);
      break;
    }
    case "ataque-opciones":
      await pulsar(page, (await hayBoton(page, "Hasta ganar")) ? "Hasta ganar" : "Tirar una vez");
      // La animación de dados tapa el panel: se espera a que acabe antes de decidir si hay que cancelar.
      // Con «Hasta ganar» pueden encadenarse varias animaciones: se espera a que no reaparezca.
      for (let i = 0; i < 4; i++) {
        await page
          .locator(".batalla-lienzo")
          .waitFor({ state: "detached", timeout: 20_000 })
          .catch(() => undefined);
        await page.waitForTimeout(700);
        if ((await page.locator(".batalla-lienzo").count()) === 0) break;
      }
      if ((await pasoEnPantalla(page)) === "ataque-opciones") {
        // El lienzo de dados puede reaparecer encima: se pulsa por evento, sin esperar a que quede libre.
        await page.getByRole("button", { name: "Cancelar" }).first().dispatchEvent("click");
      }
      break;
    case "conquista":
      // Se confirma con el ✓ junto al − / + del territorio conquistado (espera a que acaben los dados).
      await page.waitForTimeout(450);
      await page.locator(".circulo-confirmar").click({ timeout: 15_000 });
      break;
    case "defensa":
      await pulsar(page, (await hayBoton(page, "2 dados")) ? "2 dados" : "1 dado");
      break;
    case "mover-pregunta":
      est.terminados++;
      await pulsar(page, "Terminar turno");
      break;
    case "mover-origen":
      await tocarTerritorio(page, primero as string);
      break;
    case "mover-destino": {
      const [destino] = await objetivos(page);
      await tocarTerritorio(page, destino as string);
      break;
    }
    case "mover-cantidad":
      est.terminados++; // mover tropas cierra el turno
      // El ✓ junto al − / + del destino confirma el movimiento.
      await page.waitForTimeout(450); // el selector ignora toques recién abierto (toque fantasma)
      await page.locator(".circulo-confirmar").click({ timeout: 15_000 });
      break;
    default:
      await page.waitForTimeout(60);
  }
}

/** Los desbordes que siguen ahí al acabar las animaciones de entrada (una franja que entra no cuenta). */
export async function desbordes(page: Page): Promise<string[]> {
  if ((await medirDesbordes(page)).length === 0) return [];
  await page.waitForTimeout(900);
  return medirDesbordes(page);
}
