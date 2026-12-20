// Ayudantes de la prueba multijugador: proceso del servidor real, esperas por estado visible,
// lectura de la interfaz de una partida en línea y registro de los fotogramas WebSocket (privacidad).
// Como `ayudas.ts`, solo leen la INTERFAZ (DOM) y la red; nunca el estado interno de la aplicación.
import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { Page } from "playwright-core";
import { hayBoton, jugarUnPaso, pasoEnPantalla, pulsar, type EstadoJugador } from "./ayudas";

const CARPETA_SERVIDOR = fileURLToPath(new URL("../../server/", import.meta.url));

/** Espera hasta que `fn` devuelva algo verdadero (por estado visible, nunca con pausas fijas largas). */
export async function esperar<T>(
  fn: () => Promise<T | false | null | undefined> | T | false | null | undefined,
  {
    ms = 10_000,
    cada = 80,
    mensaje = "condición",
  }: { ms?: number; cada?: number; mensaje?: string } = {},
): Promise<T> {
  const limite = Date.now() + ms;
  let ultimoError: unknown = null;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      ultimoError = e; // la página puede estar cambiando de contexto: se reintenta
    }
    if (Date.now() > limite) {
      throw new Error(
        `se agotó la espera (${ms} ms): ${mensaje}${ultimoError instanceof Error ? ` (último error: ${ultimoError.message})` : ""}`,
      );
    }
    await new Promise((r) => setTimeout(r, cada));
  }
}

// --- Servidor real como proceso ---

export interface ServidorProceso {
  puerto: number;
  /** Origen para los navegadores. */
  url: string;
  /** Últimas líneas que escribió el servidor (para el diagnóstico de un fallo). */
  registro(): string;
  /** Lo detiene de golpe (como una caída) y espera a que el proceso termine. */
  detener(): Promise<void>;
}

/**
 * Arranca `apps/server/src/index.ts` (lo mismo que hace `corepack pnpm start`) como un proceso
 * propio, con SQLite en `base`. `puerto` 0 pide uno libre; para reiniciar se repite el puerto real.
 * Se lanza `node --import tsx` directamente (sin `pnpm` de por medio) para poder matar el proceso
 * del servidor y no un envoltorio.
 */
export async function arrancarServidor(o: {
  puerto: number;
  base: string;
  reconnectSeconds: number;
}): Promise<ServidorProceso> {
  const lineas: string[] = [];
  const hijo: ChildProcess = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: CARPETA_SERVIDOR,
    env: {
      ...process.env,
      PORT: String(o.puerto),
      DATABASE_URL: o.base,
      RECONNECT_SECONDS: String(o.reconnectSeconds),
      HOST: "127.0.0.1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const recoger = (d: Buffer) => {
    for (const l of d.toString("utf8").split(/\r?\n/)) if (l.trim()) lineas.push(l);
    if (lineas.length > 200) lineas.splice(0, lineas.length - 200);
  };
  hijo.stdout?.on("data", recoger);
  hijo.stderr?.on("data", recoger);
  let salido = false;
  const termino = new Promise<void>((r) =>
    hijo.once("exit", () => {
      salido = true;
      r();
    }),
  );
  const registro = () => lineas.join("\n");
  const puerto = await esperar(
    () => {
      if (salido) throw new Error(`el servidor terminó al arrancar:\n${registro()}`);
      const m = /escuchando en http:\/\/localhost:(\d+)/.exec(registro());
      return m ? Number(m[1]) : false;
    },
    { ms: 60_000, cada: 100, mensaje: "el servidor no llegó a escuchar" },
  ).catch((e: unknown) => {
    hijo.kill();
    throw e;
  });
  return {
    puerto,
    url: `http://127.0.0.1:${puerto}`,
    registro,
    async detener() {
      if (!salido) hijo.kill();
      await Promise.race([termino, new Promise((r) => setTimeout(r, 10_000))]);
    },
  };
}

// --- Lectura de la interfaz en línea ---

/** Quién juega ahora y el turno, según la tarjeta del jugador (`Nombre · Turno 7` o `Nombre · Preparación`). */
export const quienJuega = (page: Page): Promise<{ texto: string; turno: number | null } | null> =>
  page.evaluate(() => {
    const t = document.querySelector(".hud-superior .hud-jugador");
    const nombre = t?.querySelector(".hud-nombre")?.textContent?.trim();
    if (!t || !nombre) return null;
    // Con límite de rondas la tarjeta dice «Ronda 1 de 2» en vez de «Turno 7».
    const m = /(?:Turno|Ronda) (\d+)/.exec(t.textContent ?? "");
    return { texto: `${nombre} · ${m ? m[0] : "Preparación"}`, turno: m ? Number(m[1]) : null };
  });

/** Segundos que quedan del plazo vigente (`Plazo: 0:28`), o null si no se muestra. */
export const plazoSegundos = (page: Page): Promise<number | null> =>
  page.evaluate(() => {
    const t = document.querySelector('[role="timer"]')?.textContent ?? "";
    const m = /(\d+):(\d\d)(?::(\d\d))?/.exec(t);
    if (!m) return null;
    return m[3] !== undefined
      ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
      : Number(m[1]) * 60 + Number(m[2]);
  });

/** Ejércitos que muestra el mapa en cada territorio (insignias), como una cadena comparable. */
export const insignias = (page: Page): Promise<string> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll("g.insignia[data-territorio]"))
      .map((g) => `${g.getAttribute("data-territorio")}=${(g.textContent ?? "").trim()}`)
      .sort()
      .join(";"),
  );

/** Como `insignias`, cuando los números ya no corren (tras colocar cuentan hasta el nuevo valor). */
export async function insigniasQuietas(page: Page): Promise<string> {
  // 3 s sin cambios: entre dos ataques que aún se están viendo hay pausas de más de medio segundo.
  let antes = await insignias(page);
  let quietas = 0;
  for (let i = 0; i < 40 && quietas < 6; i++) {
    await page.waitForTimeout(500);
    const ahora = await insignias(page);
    quietas = ahora === antes ? quietas + 1 : 0;
    antes = ahora;
  }
  return antes;
}

/** ¿Hay una banda de aviso de red («Conectando…», «Reconectando…» o caída)? */
export const avisoDeRed = (page: Page): Promise<string | null> =>
  page.evaluate(() => document.querySelector(".aviso.banda")?.textContent?.trim() ?? null);

// --- Fotogramas WebSocket (privacidad en red) ---

/** Registra los fotogramas que recibe una página por cualquier WebSocket (también tras reconectar). */
export class MonitorRed {
  /** Fotogramas recibidos, en texto latin1 (los mensajes de Colyseus son binarios: msgpack). */
  readonly recibidos: string[] = [];

  constructor(readonly etiqueta: string) {}

  adjuntar(page: Page): void {
    page.on("websocket", (ws) => {
      ws.on("framereceived", ({ payload }) => {
        this.recibidos.push(
          typeof payload === "string" ? payload : Buffer.from(payload).toString("latin1"),
        );
      });
    });
  }

  /** Fotogramas del mensaje `private` (el tipo va como cadena en el encabezado del fotograma). */
  privados(): string[] {
    return this.recibidos.filter((f) => f.slice(0, 16).includes("private"));
  }
}

// --- Jugar con el ayudante de la Fase 1 sobre una sesión remota ---

/** Lo que cambia cuando el servidor responde a una jugada: el paso del panel y la línea de estado. */
const firmaDePantalla = (page: Page): Promise<string> =>
  page.evaluate(
    () =>
      `${document.querySelector(".panel-acciones")?.getAttribute("data-paso") ?? "-"}|` +
      `${document.querySelector(".barra-estado")?.textContent ?? ""}|` +
      `${document.querySelector(".hud-superior .hud-jugador")?.textContent ?? ""}`,
  );

/** Elige dados en cada página a la que están atacando (también a quien ya terminó su turno). */
export async function defenderTodos(paginas: Page[]): Promise<void> {
  for (const p of paginas)
    if ((await pasoEnPantalla(p)) === "defensa") {
      const queda = await plazoSegundos(p);
      const ok = await pulsar(p, (await hayBoton(p, "2 dados")) ? "2 dados" : "1 dado").then(
        () => "respondió",
        (e: Error) => `NO pudo: ${e.message.slice(0, 300)}`,
      );
      if (process.env["E2E_TRAZA"])
        console.log(`  defensa en ${p.viewportSize()?.width}: quedaban ${queda} s; ${ok}`);
    }
}

/**
 * Un paso del ayudante de la Fase 1 (`jugarUnPaso`) contra el servidor real. En línea la respuesta
 * llega después del clic (la sesión local es síncrona), así que tras cada jugada se espera, por
 * estado visible, a que la pantalla cambie antes de volver a mirar; si no cambia en 2 s se sigue.
 */
export async function jugarPasoRemoto(
  page: Page,
  est: EstadoJugador,
  ataquesPorTurno: number,
  /** Las páginas de los demás humanos: eligen sus dados de defensa mientras este ataca. */
  demas: Page[] = [],
): Promise<void> {
  const antes = await firmaDePantalla(page);
  const paso = await pasoEnPantalla(page);
  if (paso === "ataque-opciones") {
    est.pasos.push(paso);
    await pulsar(page, (await hayBoton(page, "Hasta ganar")) ? "Hasta ganar" : "Tirar una vez");
    // «Hasta ganar» encadena tiradas: se miran unos segundos y, si sigue, se pulsa «Detener».
    const acabo = async () =>
      (await defenderTodos(demas), await page.locator(".batalla-lienzo").count()) === 0 &&
      !(await hayBoton(page, /Detener/)) &&
      (await page.waitForTimeout(600), (await page.locator(".batalla-lienzo").count()) === 0);
    await page.waitForTimeout(1000);
    const detener = page.locator(".boton-detener");
    if (process.env["E2E_TRAZA"] && (await detener.count()))
      await page.screenshot({
        path: `e2e/capturas/multi-detener-${page.viewportSize()?.width}.png`,
      });
    await esperar(acabo, { ms: 8000, mensaje: "fin del combate" }).catch(async () => {
      if (await hayBoton(page, /Detener/))
        await page
          .getByRole("button", { name: /Detener/ })
          .first()
          .dispatchEvent("click");
      await esperar(acabo, { ms: 12_000, mensaje: "el combate se detiene" });
    });
    if ((await pasoEnPantalla(page)) === "ataque-opciones" && (await hayBoton(page, "Cancelar")))
      await pulsar(page, "Cancelar").catch(() => undefined);
    return;
  }
  if (paso === null || paso === "espera")
    return void (await jugarUnPaso(page, est, ataquesPorTurno)); // nada que hacer: solo mirar
  const n0 = est.pasos.length;
  const t0 = est.terminados;
  await jugarUnPaso(page, est, ataquesPorTurno);
  if (est.pasos.length === n0 && est.terminados === t0) return; // no hizo nada: se vuelve a mirar
  await esperar(async () => (await firmaDePantalla(page)) !== antes, {
    ms: 2000,
    cada: 50,
    mensaje: "respuesta del servidor",
  }).catch(() => undefined);
}

/** Nombres de quienes aparecen con «Se acabó el tiempo de …» en el registro visible de la página. */
export const agotadosEnRegistro = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll(".registro-lista li"))
      .map((li) => /^Se acabó el tiempo de (.+)\.$/.exec(li.textContent?.trim() ?? "")?.[1])
      .filter((n): n is string => n !== undefined),
  );

/** Sala: abre la pestaña «Partida» y el apartado pedido de la configuración. */
export async function abrirApartado(page: Page, titulo: string): Promise<void> {
  const tab = page.locator("#pestana-partida");
  if ((await tab.getAttribute("aria-selected")) !== "true") await tab.click();
  const apartado = page.locator("details.apartado", {
    has: page.locator(".apartado-titulo", { hasText: titulo }),
  });
  if (!(await apartado.evaluate((d) => (d as HTMLDetailsElement).open)))
    await apartado.locator("summary").click();
}
