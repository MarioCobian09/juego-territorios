// Prueba de punta a punta multijugador (Fase 2, Tarea 10): servidor REAL como proceso (SQLite en
// una carpeta temporal, puerto efímero), tres humanos + 1 bot en navegadores independientes, un
// espectador, recarga, reinicio del servidor, acciones basura y privacidad en la red.
// Uso: `corepack pnpm e2e:multi` (compila el cliente en `dist-e2e/` antes de arrancar).
//
// Cubre: SPEC-PRD-001 CA-1 (partida completa con 3 humanos + bot), CA-2 (espectador), CA-3 (recarga),
// CA-4 (acciones inválidas a mano); SPEC-ARQ-001 CA-3 (reinicio con partida en curso);
// SPEC-ARQ-004 CA-1 (un solo proceso y un solo puerto); SPEC-UX-001 CA-8 (enlace de invitación).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@colyseus/sdk";
import { getMap } from "@territorios/shared";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { build } from "vite";
import { cerrarNavegador, desbordes, pasoEnPantalla, type EstadoJugador } from "./ayudas";
import {
  abrirApartado,
  arrancarServidor,
  avisoDeRed,
  defenderTodos,
  agotadosEnRegistro,
  esperar,
  insignias,
  insigniasQuietas,
  jugarPasoRemoto,
  MonitorRed,
  plazoSegundos,
  quienJuega,
  type ServidorProceso,
} from "./ayudasRed";

const CAPTURAS = fileURLToPath(new URL("./capturas/", import.meta.url));
const RAIZ_CLIENTE = fileURLToPath(new URL("..", import.meta.url));
/** Segundos del plazo de turno que elige el anfitrión (con 30 las animaciones se comen el turno). */
const PLAZO_TURNO = 60;
const RECONNECT_SECONDS = 30;
/** Plazo mínimo (s) restante para abrir una «ventana» en la que nadie juega (basura, reinicio). */
const VENTANA_MIN = 35;

interface Jugador {
  nombre: string;
  etiqueta: string;
  ctx: BrowserContext;
  page: Page;
  monitor: MonitorRed;
  est: EstadoJugador;
  ancho: number;
  pasosVistos: Set<string>;
  n: number;
}

const errores: string[] = [];
/** Mientras el servidor está caído, el navegador registra errores de red normales: no cuentan. */
let ventanaDeRed = false;
let navegador = null as Browser | null;
let servidor = null as ServidorProceso | null;
const carpeta = mkdtempSync(join(tmpdir(), "territorios-e2e-multi-"));
const resumen: string[] = [];
const log = (t: string) =>
  console.log(`[${((Date.now() - T0) / 1000).toFixed(0).padStart(3)} s] ${t}`);
const T0 = Date.now();
/** Todos los que entraron, para la captura de un fallo. */
const jugadores: Jugador[] = [];

async function nuevoJugador(
  nombre: string,
  etiqueta: string,
  ancho: number,
  alto: number,
  tactil: boolean,
): Promise<Jugador> {
  const ctx = await navegador!.newContext({
    viewport: { width: ancho, height: alto },
    hasTouch: tactil,
  });
  await ctx.addInitScript(
    "window.__name = (f) => f; try { localStorage.setItem('territorios:tutorial', JSON.stringify({ sabeJugar: true })); } catch {}",
  ); // tsx compila con keepNames
  const page = await ctx.newPage();
  page.setDefaultTimeout(10_000);
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (ventanaDeRed && /WebSocket|ERR_|Failed to load resource|fetch/i.test(m.text())) return;
    const url = m.location().url;
    // La música se descarga por partes: el reinicio del servidor corta la descarga en curso.
    if (/\/audio\/[\w-]+\.ogg/.test(url) && /ERR_/.test(m.text()))
      return log(`descarga de la música cortada en ${etiqueta}`);
    errores.push(`${etiqueta} console: ${m.text()} (${url})`);
  });
  page.on("pageerror", (e) => errores.push(`${etiqueta} pageerror: ${e.message}`));
  const monitor = new MonitorRed(etiqueta);
  monitor.adjuntar(page);
  const jugador: Jugador = {
    nombre,
    etiqueta,
    ctx,
    page,
    monitor,
    est: { ataques: 1, movio: false, terminados: 0, pasos: [] },
    ancho,
    pasosVistos: new Set(),
    n: 0,
  };
  jugadores.push(jugador);
  return jugador;
}

const captura = (j: Jugador, que: string) =>
  j.page.screenshot({
    path: `${CAPTURAS}multi-${j.etiqueta}-${String(++j.n).padStart(2, "0")}-${que}.png`,
  });

async function sinDesbordes(j: Jugador, donde: string): Promise<void> {
  // La franja del cambio de turno entra desde un lado (recortada por la página): se deja acabar.
  await esperar(async () => (await desbordes(j.page)).length === 0, { ms: 5000 }).catch(
    () => undefined,
  );
  assert.deepEqual(
    await desbordes(j.page),
    [],
    `${j.etiqueta} (${j.ancho} px): desbordes en ${donde}`,
  );
}

/** Marca un radio del lobby y espera a que el servidor lo confirme (la interfaz sigue al servidor). */
async function elegirRadio(page: Page, name: string, value: string): Promise<void> {
  const radio = page.locator(`input[name="${name}"][value="${value}"]`);
  await radio.click();
  await esperar(() => radio.isChecked(), { mensaje: `radio ${name}=${value} confirmado` });
}

const leerCodigo = (page: Page): Promise<string> =>
  page
    .locator(".codigo-grande")
    .first()
    .innerText()
    .then((t) => t.trim());

// --- Fase 1: lobby ---

async function crearSalaYConfigurar(anf: Jugador): Promise<{ codigo: string; enlace: string }> {
  const { page } = anf;
  await page.goto(`${servidor!.url}/`);
  await page.getByRole("button", { name: "Partida en línea" }).click();
  await page.getByLabel("Tu apodo").fill(anf.nombre);
  await page.getByRole("button", { name: "Crear sala" }).click();
  await page.locator(".codigo-grande").waitFor();
  const codigo = await leerCodigo(page);
  assert.match(codigo, /^[A-Z0-9]{6}$/, "código de sala de 6 caracteres");
  const enlace = `${servidor!.url}/?sala=${codigo}`;
  await sinDesbordes(anf, "lobby (anfitrión)");
  await captura(anf, "lobby-inicial");

  await abrirApartado(page, "Mapa");
  await elegirRadio(page, "mapa", "clasico");
  await captura(anf, "lobby-mapa");
  await abrirApartado(page, "Modo de victoria");
  // Variante `E2E_MODO=headquarters|secret-missions`: preparación en secreto hasta el primer turno.
  const modoSecreto = process.env["E2E_MODO"];
  await elegirRadio(page, "modo", modoSecreto ?? "turn-limit");
  if (!modoSecreto) {
    const rondas = page.getByRole("spinbutton", { name: "Número de rondas" });
    await rondas.fill("2");
    await rondas.blur();
    await esperar(
      async () =>
        (await page.getByRole("spinbutton", { name: "Número de rondas" }).inputValue()) === "2",
      { mensaje: "2 rondas" },
    );
  }
  await abrirApartado(page, "Turnos y sala");
  await page.getByLabel("Tiempo por turno").selectOption(String(PLAZO_TURNO));
  await esperar(
    async () => (await page.getByLabel("Tiempo por turno").inputValue()) === String(PLAZO_TURNO),
    { mensaje: "plazo de turno" },
  );
  await page.locator("#pestana-jugadores").click();
  await page.getByRole("button", { name: "Añadir bot" }).click();
  await esperar(async () => (await page.locator(".etiqueta", { hasText: "Bot" }).count()) === 1, {
    mensaje: "un bot en la sala",
  });
  return { codigo, enlace };
}

/** Entra abriendo el enlace de invitación (SPEC-UX-001 CA-8): solo escribe el apodo y pulsa Unirse. */
async function unirseConEnlace(j: Jugador, enlace: string, codigo: string): Promise<void> {
  const { page } = j;
  await page.goto(enlace);
  const campoCodigo = page.getByLabel("Código de la sala");
  await campoCodigo.waitFor();
  assert.equal(await campoCodigo.inputValue(), codigo, "el enlace rellena el código");
  await page.getByLabel("Tu apodo").fill(j.nombre);
  await page.getByRole("button", { name: "Unirse", exact: true }).click();
  await page.locator(".codigo-grande").waitFor();
  assert.equal(await leerCodigo(page), codigo);
  await sinDesbordes(j, "lobby");
  await page.getByRole("button", { name: "Listo", exact: true }).click();
  await esperar(() => page.getByRole("button", { name: "No estoy listo" }).count(), {
    mensaje: `${j.nombre} listo`,
  });
}

// --- Lectura de la partida ---

/** ¿Hay un humano en turno con plazo suficiente? Se mira desde `desde` (cualquier página). */
async function ventanaHumano(
  desde: Jugador,
  humanos: Jugador[],
): Promise<{ jugador: Jugador; plazo: number } | null> {
  const q = await quienJuega(desde.page);
  if (!q || q.turno === null) return null; // preparación o sin barra
  const jugador = humanos.find((h) => q.texto.includes(h.nombre));
  if (!jugador) return null;
  const plazo = await plazoSegundos(desde.page);
  if (plazo === null) return null;
  return { jugador, plazo };
}

// --- Paso: acciones basura desde un cliente de Node (PRD CA-4) + recarga (PRD CA-3) ---

interface ResultadoBasura {
  enviados: number;
  errores: number;
  eventosRecibidos: number;
  codigosError: string[];
}

async function enviarBasura(codigo: string, invitado: Jugador): Promise<ResultadoBasura> {
  const token = await invitado.page.evaluate((c) => {
    const x = localStorage.getItem(`territorios:asiento:${c}`);
    return x ? (JSON.parse(x) as { token: string }).token : null;
  }, codigo);
  assert.ok(token, "el invitado tiene su token de asiento");
  const resumenSala = (await (await fetch(`${servidor!.url}/api/salas/${codigo}`)).json()) as {
    roomId: string;
  };
  const cliente = new Client(`ws://127.0.0.1:${servidor!.puerto}`);
  const room = await cliente.joinById(resumenSala.roomId, { nombre: invitado.nombre, token });
  const r: ResultadoBasura = { enviados: 0, errores: 0, eventosRecibidos: 0, codigosError: [] };
  interface EstadoVisto {
    territories: Record<string, { owner: string; armies: number }>;
    currentPlayer: string | null;
  }
  const visto: { yo: string | null; estado: EstadoVisto | null } = { yo: null, estado: null };
  room.onMessage("sync", (m: { you: { player: string | null }; state: EstadoVisto }) => {
    visto.yo = m.you.player;
    visto.estado = m.state;
  });
  let contando = false;
  room.onMessage("events", () => {
    if (contando) r.eventosRecibidos++;
  });
  room.onMessage("error", (m: { code?: string }) => {
    if (contando) {
      r.errores++;
      r.codigosError.push(String(m.code));
    }
  });
  room.onMessage("private", () => {});
  room.onMessage("token", () => {});
  await esperar(() => visto.estado !== null, { mensaje: "sync del cliente de Node" });
  const yo = visto.yo;
  assert.ok(yo, "el cliente de Node ocupa el asiento del invitado");
  const e = visto.estado as EstadoVisto;
  assert.notEqual(
    e.currentPlayer,
    yo,
    "la ventana es de otro jugador: todo lo mío es fuera de turno",
  );
  const propios = Object.entries(e.territories).filter(([, t]) => t.owner === yo);
  const ajenos = Object.entries(e.territories).filter(([, t]) => t.owner !== yo);
  const propio = propios.find(([, t]) => t.armies >= 2)?.[0] ?? (propios[0]?.[0] as string);
  const ajeno = ajenos[0]?.[0] as string;
  const otro = Object.keys(e.territories).find((id) => id !== propio && id !== ajeno) as string;
  const accion = (ref: number, action: unknown, extra: object = {}) => ({
    type: "action",
    ref,
    action,
    ...extra,
  });
  const mensajes: unknown[] = [
    // Jugadas válidas de forma, pero fuera de turno
    accion(1, { type: "ATTACK", from: propio, to: ajeno, dice: 1 }),
    accion(2, { type: "ATTACK", from: propio, to: ajeno, dice: 3 }),
    accion(3, { type: "AUTO_ATTACK", from: propio, to: ajeno, stopAt: 1 }),
    accion(4, { type: "END_PHASE" }),
    accion(5, { type: "PLACE", territory: propio, count: 1 }),
    accion(6, { type: "FORTIFY", from: propio, to: otro, count: 1 }),
    accion(7, { type: "MOVE_AFTER_CONQUEST", count: 1 }),
    accion(8, { type: "CONFIRM_PLACEMENT" }),
    // Acciones del anfitrión o del lobby, ya empezada la partida
    accion(9, { type: "START_GAME" }),
    accion(10, { type: "ADD_BOT" }),
    accion(11, { type: "REMOVE_PLAYER", player: "j1" }),
    accion(12, { type: "UPDATE_CONFIG", config: { mapId: "mundo" } }),
    accion(13, { type: "SET_READY", ready: false }),
    // Falsificaciones y datos absurdos
    accion(14, { type: "END_PHASE" }, { player: "j1" }),
    accion(15, { type: "END_PHASE", player: "j1" }),
    accion(16, { type: "PLACE", territory: propio, count: -1 }),
    accion(17, { type: "PLACE", territory: propio, count: 1e308 }),
    accion(18, { type: "PLACE", territory: propio, count: "uno" }),
    accion(19, { type: "ATTACK", from: "no-existe", to: ajeno, dice: 1 }),
    accion(20, { type: "TRADE_CARDS", cardIds: ["c-x", "c-y", "c-z"] }),
    accion(21, { type: "NO_EXISTE" }),
    accion(22, {}),
    accion(23, null),
    accion(24, [1, 2, 3]),
    { type: "action", ref: "x", action: { type: "END_PHASE" } },
    { type: "action" },
    {},
    "texto suelto",
    42,
    null,
    [],
  ];
  contando = true;
  for (const m of mensajes) {
    room.send("action", m);
    r.enviados++;
    await new Promise((res) => setTimeout(res, 70)); // por debajo del límite de tasa (20 mensajes y 20/s)
  }
  for (const tipo of ["chat", "resync-falso", "sync", "private", "token"]) {
    room.send(tipo, { type: tipo });
    r.enviados++;
    await new Promise((res) => setTimeout(res, 70));
  }
  // Dejar que lleguen las respuestas.
  await esperar(() => r.errores >= 20, { ms: 5000, mensaje: "los rechazos del servidor" }).catch(
    () => undefined,
  );
  contando = false;
  await room.leave().catch(() => undefined);
  return r;
}

// --- Principal ---

async function principal(): Promise<void> {
  mkdirSync(CAPTURAS, { recursive: true });
  log("compilando el cliente (apps/client/dist-e2e)");
  // En `dist-e2e/`: así no se pisa el cliente de una partida que esté en marcha.
  await build({
    root: RAIZ_CLIENTE,
    logLevel: "warn",
    build: { outDir: "dist-e2e", emptyOutDir: true },
  });
  process.env["CLIENTE_DIST"] = join(RAIZ_CLIENTE, "dist-e2e");
  const base = `file:${join(carpeta, "partidas.sqlite").replaceAll("\\", "/")}`;
  servidor = await arrancarServidor({ puerto: 0, base, reconnectSeconds: RECONNECT_SECONDS });
  const puerto = servidor.puerto;
  log(`servidor real en ${servidor.url}`);

  navegador = await chromium.launch({ channel: "chrome" });
  const anf = await nuevoJugador("Ana", "anfitrion-844", 844, 390, true);
  const inv1 = await nuevoJugador("Beto", "invitado-1280", 1280, 800, false);
  const inv2 = await nuevoJugador("Carla", "invitado-740", 740, 360, true);
  const humanos = [anf, inv1, inv2];

  // (1)-(3) lobby
  const { codigo, enlace } = await crearSalaYConfigurar(anf);
  log(`sala ${codigo} creada y configurada`);
  await unirseConEnlace(inv1, enlace, codigo);
  await unirseConEnlace(inv2, enlace, codigo);
  for (const inv of [inv1, inv2]) {
    // El invitado ve la configuración del anfitrión, solo en lectura.
    const cfg = await inv.page.locator(".config-lectura").innerText();
    assert.match(cfg, /Clásico|clasico/i, "el invitado ve el mapa");
    if (!process.env["E2E_MODO"]) assert.match(cfg, /\(2 rondas\)/, "el invitado ve las 2 rondas");
    assert.match(cfg, /1 minuto/, "el invitado ve el plazo de 1 minuto");
    await captura(inv, "lobby");
  }
  await esperar(async () => await anf.page.getByRole("button", { name: "Empezar" }).isEnabled(), {
    mensaje: "«Empezar» se habilita cuando todos están listos",
  });
  await captura(anf, "lobby-listos");
  await anf.page.getByRole("button", { name: "Empezar" }).click();
  for (const j of humanos) await j.page.locator(".hud-superior .hud-jugador").waitFor();
  log("partida empezada");
  const modoSecreto = process.env["E2E_MODO"];
  if (modoSecreto) {
    const tope = Date.now() + 4 * 60_000;
    while (!(await quienJuega(anf.page))?.turno) {
      assert.ok(Date.now() < tope, `no se llegó al primer turno (${anf.est.pasos.slice(-6)})`);
      for (const j of humanos) {
        await jugarPasoRemoto(
          j.page,
          j.est,
          1,
          humanos.filter((h) => h !== j).map((h) => h.page),
        );
      }
    }
    for (const j of humanos) {
      if (modoSecreto === "headquarters")
        await esperar(async () => (await j.page.locator(".insignia-cuartel").count()) === 4, {
          mensaje: `${j.nombre} ve las cuatro capitales`,
        });
      else
        await esperar(
          async () => (await j.page.getByRole("button", { name: /misi[oó]n/i }).count()) > 0,
          { mensaje: `${j.nombre} tiene su misión` },
        );
      await captura(j, `secreto-${modoSecreto}`);
    }
    for (const j of humanos)
      for (const f of j.monitor.recibidos)
        for (const prohibido of ["rngState", "missions", "pendingHqChoices", "hands"])
          assert.ok(
            !f.replaceAll("secret-missions", "").includes(prohibido),
            `${j.etiqueta}: un fotograma contiene «${prohibido}»`,
          );
    log(`e2e secreto (${modoSecreto}): los tres humanos llegaron al primer turno`);
    return;
  }
  // El registro empieza plegado: se abre una vez para leer en él los plazos agotados.
  // (Mientras esperas turno va oculto con el resto del panel: el clic se hace en el DOM.)
  await inv1.page.evaluate(() => document.querySelector<HTMLElement>(".registro-boton")?.click());

  // (4)-(7) primer turno completo de cada humano solo con toques
  const agotadosA = new Set<string>();
  let basuraHecha = false;
  let espectadorHecho = false;
  let reinicioHecho = false;
  let espectador: Jugador | null = null;
  const limite = Date.now() + 8 * 60_000;
  const pendientes = () => humanos.filter((h) => h.est.terminados < 1);

  while (pendientes().length > 0) {
    assert.ok(
      Date.now() < limite,
      `el primer turno no terminó a tiempo (${anf.est.pasos.slice(-6)})`,
    );
    for (const n of await agotadosEnRegistro(inv1.page)) {
      if (!agotadosA.has(n)) {
        log(`plazo agotado de ${n}; en turno: ${(await quienJuega(anf.page))?.texto}`);
        for (const h of humanos) await captura(h, `agotado-${n}`);
      }
      agotadosA.add(n);
    }
    const v = await ventanaHumano(anf, humanos);
    if (v && v.plazo >= VENTANA_MIN && !basuraHecha && v.jugador !== inv2) {
      basuraHecha = true;
      await pasoBasuraYRecarga(codigo, anf, inv2, v.jugador);
      continue;
    }
    if (basuraHecha && !espectadorHecho) {
      espectadorHecho = true;
      espectador = await pasoEspectador(enlace, codigo, anf);
      continue;
    }
    if (
      espectadorHecho &&
      !reinicioHecho &&
      v &&
      v.plazo >= VENTANA_MIN - 3 &&
      v.jugador.est.terminados < 1 &&
      humanos.some((h) => h.est.terminados >= 1)
    ) {
      reinicioHecho = true;
      await pasoReinicio(base, humanos, anf, espectador as Jugador);
      continue;
    }
    for (const j of pendientes()) {
      await defenderTodos(humanos.map((h) => h.page));
      const paso = await pasoEnPantalla(j.page);
      if (paso && !j.pasosVistos.has(paso)) {
        j.pasosVistos.add(paso);
        await sinDesbordes(j, `paso ${paso}`);
        if (["refuerzo", "ataque-menu", "colocar-inicial"].includes(paso)) await captura(j, paso);
      }
      const t1 = Date.now();
      await jugarPasoRemoto(
        j.page,
        j.est,
        1,
        humanos.filter((h) => h !== j).map((h) => h.page),
      );
      if (process.env["E2E_TRAZA"] && Date.now() - t1 > 400)
        log(`  traza: ${j.nombre} paso ${paso} tardó ${Date.now() - t1} ms`);
    }
  }
  assert.ok(basuraHecha, "no hubo ventana para las acciones basura");
  assert.ok(espectadorHecho, "no entró el espectador");
  assert.ok(reinicioHecho, "no hubo ventana para reiniciar el servidor");
  log(
    `los tres humanos jugaron su primer turno completo (plazos agotados en la primera vuelta: ${[...agotadosA].join(", ") || "ninguno"})`,
  );
  // Estadísticas en vivo: la crónica de la partida en curso llega con el asiento (ADR-0040).
  const deAnf = humanos[0]!.page;
  await deAnf.getByRole("button", { name: "Estadísticas" }).click({ force: true });
  await deAnf.getByRole("columnheader", { name: "Conquistas" }).waitFor({ state: "attached" });
  await deAnf.getByRole("button", { name: "Cerrar" }).click();
  log("estadísticas en vivo con las batallas");
  for (const h of humanos) {
    const veces: Record<string, number> = {};
    for (const p of h.est.pasos) veces[p] = (veces[p] ?? 0) + 1;
    log(`  ${h.nombre}: ${h.est.pasos.length} pasos propios ${JSON.stringify(veces)}`);
  }
  assert.deepEqual(
    [...agotadosA],
    [],
    "nadie perdió su primer turno por el plazo: lo jugaron con toques",
  );

  // (8) la segunda ronda: nadie toca nada y el temporizador juega por los humanos hasta GAME_OVER
  const todosVen = [...humanos, espectador as Jugador];
  const finLimite = Date.now() + 8 * 60_000;
  const agotadosB = new Set<string>();
  await esperar(
    async () => {
      for (const n of await agotadosEnRegistro(inv1.page)) agotadosB.add(n);
      for (const j of todosVen) {
        if ((await j.page.getByRole("heading", { name: "Fin de la partida" }).count()) === 0)
          return false;
      }
      return true;
    },
    { ms: finLimite - Date.now(), cada: 500, mensaje: "GAME_OVER en todos los clientes" },
  );
  log(
    `GAME_OVER: la partida terminó sola por turno-límite (plazos agotados vistos: ${[...agotadosB].join(", ")})`,
  );
  // El último turno de la ronda acaba la partida en el mismo mensaje (GAME_OVER) y su aviso no llega a
  // verse en el registro: por eso se exige ver al menos a los otros dos humanos.
  assert.ok(
    agotadosB.size >= 2,
    `el temporizador jugó los turnos de los humanos en la segunda ronda (vistos: ${[...agotadosB].join(", ")})`,
  );
  for (const h of humanos)
    assert.equal(h.est.terminados, 1, `${h.nombre} no tocó nada en la segunda ronda`);
  for (const j of todosVen) {
    await sinDesbordes(j, "resultados");
    await captura(j, "resultados");
  }
  const textoFin = await anf.page.locator("main").innerText();
  assert.match(textoFin, /ronda|rondas|límite|territorios/i, "los resultados explican el final");

  // (10) privacidad en la red (SPEC-ARQ-001 CA-4)
  comprobarPrivacidad(humanos, espectador as Jugador, codigo);

  assert.deepEqual(errores, [], "errores de consola o de página");
  resumen.push(
    `OK partida completa de 3 humanos + 1 bot (${Math.round((Date.now() - T0) / 1000)} s, sala ${codigo}, puerto ${puerto})`,
  );
}

async function pasoBasuraYRecarga(
  codigo: string,
  anf: Jugador,
  inv: Jugador,
  enTurno: Jugador,
): Promise<void> {
  log(
    `ventana: le toca a ${enTurno.nombre}; basura desde un cliente de Node con el asiento de ${inv.nombre}`,
  );
  const antes = { q: await quienJuega(anf.page) };
  const r = await enviarBasura(codigo, inv);
  log(
    `basura: ${r.enviados} mensajes, ${r.errores} rechazos (${[...new Set(r.codigosError)].join(", ")})`,
  );
  assert.equal(
    r.eventosRecibidos,
    0,
    "ninguna acción basura produjo eventos (el estado no cambió)",
  );
  assert.ok(r.errores >= 20, `el servidor rechazó la basura (${r.errores} rechazos)`);
  // El asiento fue ocupado por el cliente de Node: la página de `inv` se cerró con el aviso 4009.
  // Ahora se recarga y vuelve a su asiento sin pulsar nada (PRD CA-3).
  await esperar(async () => /otro dispositivo/.test((await avisoDeRed(inv.page)) ?? ""), {
    mensaje: "aviso de asiento reemplazado en la página",
  });
  await captura(inv, "asiento-reemplazado");
  await inv.page.reload();
  await esperar(
    async () => (await quienJuega(inv.page)) !== null && (await avisoDeRed(inv.page)) === null,
    { ms: 20_000, mensaje: "la página recargada vuelve a la partida sin pulsar nada" },
  );
  await captura(inv, "recargada");
  await sinDesbordes(inv, "tras recargar");
  // Ve el mismo mapa que los demás (que la basura no lo cambió ya lo dicen los eventos recibidos).
  await esperar(async () => (await insignias(inv.page)) === (await insignias(anf.page)), {
    mensaje: "el mapa tras la recarga coincide con el del anfitrión",
  });
  const despues = await quienJuega(anf.page);
  assert.equal(despues?.texto, antes.q?.texto, "no cambió el turno ni el jugador");
  log("el invitado recargó y volvió a su asiento sin pulsar nada");
}

async function pasoEspectador(enlace: string, codigo: string, anf: Jugador): Promise<Jugador> {
  const esp = await nuevoJugador("Mirón", "espectador-1280", 1280, 800, false);
  const { page } = esp;
  await page.goto(enlace);
  await page.getByLabel("Tu apodo").fill(esp.nombre);
  await page.getByRole("button", { name: "Unirse", exact: true }).click();
  await page.getByRole("button", { name: "Mirar como espectador" }).click();
  await page.locator(".hud-superior .hud-jugador").waitFor();
  await esperar(
    async () => (await quienJuega(page))?.turno === (await quienJuega(anf.page))?.turno,
    { mensaje: "el espectador ve el mismo turno que los jugadores" },
  );
  await esperar(async () => (await insignias(page)) === (await insignias(anf.page)), {
    mensaje: "el espectador ve el mismo mapa que los jugadores",
  });
  // Su DOM no tiene cartas ni misión (SPEC-PRD-001 CA-2).
  const dom = await page.evaluate(() => ({
    botones: Array.from(document.querySelectorAll("button")).map(
      (b) => b.textContent?.trim() ?? "",
    ),
    texto: document.body.innerText,
  }));
  assert.ok(
    !dom.botones.some((b) => /cartas|misi[oó]n/i.test(b)),
    "sin botón de cartas ni de misión",
  );
  assert.ok(!/Mis cartas|Tus cartas|Misión/.test(dom.texto), "sin cartas ni misión en el texto");
  assert.match(dom.texto, /espectador/i, "se indica que mira como espectador");
  await sinDesbordes(esp, "espectador");
  await captura(esp, "mirando");
  log("el espectador entró a mitad de partida y ve el mismo estado");
  return esp;
}

async function pasoReinicio(
  base: string,
  humanos: Jugador[],
  anf: Jugador,
  esp: Jugador,
): Promise<void> {
  const puerto = servidor!.puerto;
  const q0 = await quienJuega(anf.page);
  const mapa0 = await insigniasQuietas(anf.page);
  log(`reinicio: se detiene el servidor con ${q0?.texto} en turno`);
  ventanaDeRed = true;
  await servidor!.detener();
  await esperar(async () => /Reconectando/.test((await avisoDeRed(anf.page)) ?? ""), {
    mensaje: "la interfaz avisa de la pérdida de conexión",
  });
  await captura(anf, "sin-servidor");
  servidor = await arrancarServidor({ puerto, base, reconnectSeconds: RECONNECT_SECONDS });
  assert.equal(servidor.puerto, puerto, "el servidor vuelve en el mismo puerto");
  log("servidor otra vez en pie; los clientes deben volver solos");
  for (const j of [...humanos, esp]) {
    await esperar(
      async () => (await quienJuega(j.page)) !== null && (await avisoDeRed(j.page)) === null,
      { ms: 60_000, cada: 200, mensaje: `${j.nombre} reconecta sola` },
    );
  }
  ventanaDeRed = false;
  const q1 = await quienJuega(anf.page);
  assert.equal(q1?.turno, q0?.turno, "tras el reinicio sigue el mismo turno");
  assert.equal(await insignias(anf.page), mapa0, "el mapa es el mismo tras el reinicio");
  for (const j of humanos) await sinDesbordes(j, "tras el reinicio");
  await captura(anf, "tras-reinicio");
  log("los tres clientes (y el espectador) reconectaron solos con la partida intacta");
}

/**
 * Privacidad (SPEC-ARQ-001 CA-4, ARQ-002): ningún fotograma recibido por un cliente contiene lo
 * privado de otro; el espectador no recibe ningún mensaje `private`; y nunca viajan campos internos.
 */
function comprobarPrivacidad(humanos: Jugador[], esp: Jugador, codigo: string): void {
  assert.equal(
    esp.monitor.privados().length,
    0,
    "el espectador no recibió ningún mensaje `private`",
  );
  let analizados = 0;
  for (const j of [...humanos, esp]) {
    assert.ok(j.monitor.recibidos.length > 0, `${j.etiqueta}: no se registró ningún fotograma`);
    for (const f of j.monitor.recibidos) {
      for (const prohibido of ["rngState", "seed", "deck", "hands", "missions", "token"]) {
        // `token` solo viaja en su mensaje propio, dirigido al dueño del asiento.
        if (prohibido === "token") continue;
        assert.ok(
          !f.replaceAll("secret-missions", "").includes(prohibido),
          `${j.etiqueta}: un fotograma contiene «${prohibido}»`,
        );
      }
    }
  }
  // Las cartas de cada humano (ids `c-<territorio>`, solo en sus fotogramas `private`) no aparecen
  // en los fotogramas de nadie más.
  const mapa = getMap("clasico");
  assert.ok(mapa, "mapa clasico");
  const ids = mapa.territories.map((t) => t.id);
  for (const dueño of humanos) {
    const privados = dueño.monitor.privados().join("\n");
    const suyas = ids.filter((id) => privados.includes(`c-${id}`));
    analizados += suyas.length;
    for (const otro of [...humanos, esp]) {
      if (otro === dueño) continue;
      const todo = otro.monitor.recibidos.join("\n");
      for (const id of suyas) {
        assert.ok(
          !todo.includes(`c-${id}`),
          `${otro.etiqueta} recibió la carta c-${id} de ${dueño.etiqueta} (sala ${codigo})`,
        );
      }
    }
  }
  for (const j of humanos) {
    assert.ok(
      j.monitor.privados().length > 0,
      `${j.etiqueta}: nunca recibió su mensaje \`private\``,
    );
  }
  log(
    `privacidad: ${humanos.map((h) => `${h.nombre} ${h.monitor.recibidos.length} fotogramas (${h.monitor.privados().length} private)`).join(", ")}; espectador ${esp.monitor.recibidos.length} sin private; ${analizados} cartas propias comprobadas contra los demás`,
  );
}

let fallo: unknown = null;
try {
  await principal();
} catch (e) {
  fallo = e;
  for (const j of jugadores) await captura(j, "fallo").catch(() => undefined);
} finally {
  await cerrarNavegador(navegador);
  if (fallo && servidor) console.error(`--- registro del servidor ---\n${servidor.registro()}`);
  await servidor?.detener().catch(() => undefined);
  try {
    rmSync(carpeta, { recursive: true, force: true });
  } catch {
    /* un archivo aún abierto en Windows: se queda en la carpeta temporal del sistema */
  }
}
for (const l of resumen) console.log(l);
if (errores.length) console.error(errores.join("\n"));
if (fallo) {
  console.error(fallo);
  process.exit(1);
}
console.log("e2e multijugador: todo bien");
process.exit(0);
