// Lobby del núcleo (Fase 2, Tarea 3): listo, color, configuración, anfitrión, bots, salida,
// arranque y eliminación del lobby vacío. Sin red ni temporizadores reales.
import { describe, expect, it, vi } from "vitest";
import type { Action, ErrorCode, GameConfig, PlayerId } from "@territorios/shared";
import { ESPERA_LOBBY_VACIO_MS, NucleoSala, plazoPreparacion } from "../src/rooms/NucleoSala";
import { CIERRE } from "../src/rooms/tipos";
import {
  RelojFalso,
  RepoEspia,
  SalidaEspia,
  accion,
  configDePrueba,
  entrar,
  type Montaje,
} from "./ayudas";

/** Sala de `mundo` con `n` humanos conectados (c1..cn = j1..jn). */
function sala(n: number, config: Partial<GameConfig> = {}, alEliminar?: () => void): Montaje {
  const reloj = new RelojFalso();
  const salida = new SalidaEspia();
  const repo = new RepoEspia();
  const nucleo = new NucleoSala({
    codigo: "ABC234",
    config: configDePrueba({ mapId: "mundo", ...config }),
    semilla: 7,
    reloj,
    salida,
    repo,
    ...(alEliminar ? { alEliminar } : {}),
  });
  const m: Montaje = { reloj, salida, repo, nucleo };
  const nombres = ["Ana", "Beto", "Cami", "Dani", "Eli", "Fer"];
  for (let i = 1; i <= n; i++) entrar(m, `c${i}`, nombres[i - 1] as string);
  return m;
}

let ref = 1;
function enviar(m: Montaje, conn: string, a: Action): void {
  m.nucleo.recibir(conn, accion(ref++, a));
}

function marcarListos(m: Montaje, ...conns: string[]): void {
  for (const c of conns) enviar(m, c, { type: "SET_READY", ready: true });
}

/** Código de error del último mensaje `error` que recibió `conn` (o undefined). */
function ultimoError(m: Montaje, conn: string): ErrorCode | undefined {
  return m.salida.ultimo(conn, "error")?.code;
}

/** Envía y devuelve el error recibido (undefined si se aceptó). */
function intentar(m: Montaje, conn: string, a: Action): ErrorCode | undefined {
  const antes = m.salida.de(conn).filter((x) => x.type === "error").length;
  enviar(m, conn, a);
  const errores = m.salida.de(conn).filter((x) => x.type === "error");
  return errores.length > antes ? ultimoError(m, conn) : undefined;
}

const jugadores = (m: Montaje) => m.nucleo.instantanea().estado.players;
const seq = (m: Montaje) => m.nucleo.instantanea().seq;
const estadoDe = (m: Montaje) => m.nucleo.instantanea().estado;

describe("Lobby: arranque", () => {
  it("(a) 3 humanos listos y el anfitrión empieza con `mundo`: pasa a preparación y los 3 reciben `events` con el mismo seq", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    m.salida.limpiar();
    const antes = seq(m);
    enviar(m, "c1", { type: "START_GAME" });

    expect(["SETUP_CLAIM", "SETUP_PLACE"]).toContain(estadoDe(m).status);
    expect(seq(m)).toBe(antes + 1);
    const recibidos = ["c1", "c2", "c3"].map((c) => m.salida.ultimo(c, "events"));
    for (const e of recibidos) {
      expect(e?.seq).toBe(antes + 1);
      expect(e?.events.some((x) => x.type === "GAME_STARTED")).toBe(true);
      expect(e?.state.status).toBe(estadoDe(m).status);
    }
    // El `events` es el mismo para los tres.
    expect(recibidos[1]).toEqual(recibidos[0]);
    expect(recibidos[2]).toEqual(recibidos[0]);
    const inicio = recibidos[0]?.events.find((x) => x.type === "GAME_STARTED");
    expect(inicio && "turnOrder" in inicio ? [...inicio.turnOrder].sort() : []).toEqual([
      "j1",
      "j2",
      "j3",
    ]);
  });

  it("el reparto `draft` da SETUP_CLAIM y el `random` da SETUP_PLACE", () => {
    const a = sala(3, { territoryDistribution: "draft" });
    marcarListos(a, "c2", "c3");
    enviar(a, "c1", { type: "START_GAME" });
    expect(estadoDe(a).status).toBe("SETUP_CLAIM");

    const b = sala(3, { territoryDistribution: "random" });
    marcarListos(b, "c2", "c3");
    enviar(b, "c1", { type: "START_GAME" });
    expect(estadoDe(b).status).toBe("SETUP_PLACE");
  });

  it("al empezar se guarda el estado antes de difundir y los jugadores reciben `private`", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    m.salida.limpiar();
    m.repo.guardados.length = 0;
    enviar(m, "c1", { type: "START_GAME" });
    expect(m.repo.ultimo?.seq).toBe(seq(m));
    expect(m.repo.ultimo?.estado.status).toBe(estadoDe(m).status);
    for (const c of ["c1", "c2", "c3"]) {
      expect(m.salida.ultimo(c, "private")?.seq).toBe(seq(m));
    }
  });

  it("el anfitrión no necesita marcarse listo", () => {
    const m = sala(2);
    marcarListos(m, "c2");
    expect(jugadores(m)["j1"]?.ready).toBe(false);
    expect(intentar(m, "c1", { type: "START_GAME" })).toBeUndefined();
    expect(estadoDe(m).status).not.toBe("LOBBY");
  });

  it("(b) START_GAME de un no anfitrión -> NOT_HOST y nada cambia", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    const antes = seq(m);
    expect(intentar(m, "c2", { type: "START_GAME" })).toBe("NOT_HOST");
    expect(seq(m)).toBe(antes);
    expect(estadoDe(m).status).toBe("LOBBY");
  });

  it("(b) con alguien sin marcar listo -> PLAYERS_NOT_READY (cualquiera de los dos huecos)", () => {
    const m = sala(3);
    marcarListos(m, "c2");
    const antes = seq(m);
    expect(intentar(m, "c1", { type: "START_GAME" })).toBe("PLAYERS_NOT_READY");
    expect(seq(m)).toBe(antes);
    marcarListos(m, "c3");
    enviar(m, "c3", { type: "SET_READY", ready: false });
    expect(intentar(m, "c1", { type: "START_GAME" })).toBe("PLAYERS_NOT_READY");
    expect(estadoDe(m).status).toBe("LOBBY");
  });

  it("(b) `secret-missions` con 2 jugadores -> INVALID_CONFIG; con 3 sí empieza", () => {
    const dos = sala(2, { mode: { type: "secret-missions" } });
    marcarListos(dos, "c2");
    const antes = seq(dos);
    expect(intentar(dos, "c1", { type: "START_GAME" })).toBe("INVALID_CONFIG");
    expect(seq(dos)).toBe(antes);
    expect(estadoDe(dos).status).toBe("LOBBY");

    const tres = sala(3, { mode: { type: "secret-missions" } });
    marcarListos(tres, "c2", "c3");
    expect(intentar(tres, "c1", { type: "START_GAME" })).toBeUndefined();
    expect(estadoDe(tres).status).not.toBe("LOBBY");
  });

  it("un solo jugador no puede empezar (INVALID_CONFIG)", () => {
    const m = sala(1);
    expect(intentar(m, "c1", { type: "START_GAME" })).toBe("INVALID_CONFIG");
  });

  it("un bot cuenta como jugador: Ana + 1 bot empieza sin que nadie más esté listo", () => {
    const m = sala(1);
    enviar(m, "c1", { type: "ADD_BOT" });
    expect(intentar(m, "c1", { type: "START_GAME" })).toBeUndefined();
    expect(estadoDe(m).status).not.toBe("LOBBY");
    expect(Object.values(jugadores(m)).filter((p) => p.isBot)).toHaveLength(1);
  });

  it("(g) una acción de lobby una vez empezada -> WRONG_PHASE y no cambia el seq", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    enviar(m, "c1", { type: "START_GAME" });
    const antes = seq(m);
    const acciones: [string, Action][] = [
      ["c1", { type: "START_GAME" }],
      ["c2", { type: "SET_READY", ready: false }],
      ["c2", { type: "PICK_COLOR", color: "red" }],
      ["c1", { type: "UPDATE_CONFIG", config: { showOdds: false } }],
      ["c1", { type: "ADD_BOT" }],
      ["c1", { type: "REMOVE_PLAYER", player: "j3" }],
    ];
    for (const [c, a] of acciones) expect(intentar(m, c, a), a.type).toBe("WRONG_PHASE");
    expect(seq(m)).toBe(antes);
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2", "j3"]);
  });

  it("después de empezar, un asiento nuevo no entra (solo como espectador) y salir no consentido no libera el asiento", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    enviar(m, "c1", { type: "START_GAME" });
    expect(m.nucleo.comprobarUnirse({ nombre: "Gus" })).toBeNull(); // espectador, no asiento
    expect(m.nucleo.unirse("cg", { nombre: "Gus" })).toMatchObject({
      rol: "spectator",
      player: null,
    });
    m.nucleo.salir("c3", true); // incluso consentido: ya no es el lobby
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2", "j3"]);
    expect(jugadores(m)["j3"]?.connection).toBe("reconnecting");
  });

  it("`plazoPreparacion` (D8): sin plazo en el lobby; al empezar, 3× el plazo en la colocación simultánea", () => {
    const m = sala(3, { turnTimerSeconds: 120 });
    expect(m.nucleo.plazoPreparacion).toBeNull();
    marcarListos(m, "c2", "c3");
    const t0 = m.reloj.ahora();
    enviar(m, "c1", { type: "START_GAME" });
    const e = estadoDe(m);
    const factor =
      e.status === "SETUP_PLACE" && e.config.initialPlacement === "simultaneous" ? 3 : 1;
    expect(plazoPreparacion(e)).toBe(e.config.turnTimerSeconds! * 1000 * factor);
    expect(m.nucleo.plazoPreparacion).toBe(t0 + (plazoPreparacion(e) as number));
    expect(e.turnDeadline).toBe(m.nucleo.plazoPreparacion);
  });
});

describe("Lobby: listo, color y configuración", () => {
  it("SET_READY marca y desmarca, y se difunde a todos", () => {
    const m = sala(2);
    m.salida.limpiar();
    enviar(m, "c2", { type: "SET_READY", ready: true });
    expect(jugadores(m)["j2"]?.ready).toBe(true);
    expect(m.salida.ultimo("c1", "events")?.state.players["j2"]?.ready).toBe(true);
    enviar(m, "c2", { type: "SET_READY", ready: false });
    expect(jugadores(m)["j2"]?.ready).toBe(false);
  });

  it("cada uno solo marca su propio asiento (el jugador sale de la conexión)", () => {
    const m = sala(2);
    enviar(m, "c2", { type: "SET_READY", ready: true });
    expect(jugadores(m)["j1"]?.ready).toBe(false);
  });

  it("PICK_COLOR cambia el color y se difunde", () => {
    const m = sala(2);
    const ocupados = new Set(Object.values(jugadores(m)).map((p) => p.color));
    const libre = (["red", "blue", "green", "yellow", "purple", "orange"] as const).find(
      (c) => !ocupados.has(c),
    );
    if (!libre) throw new Error("sin color libre");
    expect(intentar(m, "c2", { type: "PICK_COLOR", color: libre })).toBeUndefined();
    expect(jugadores(m)["j2"]?.color).toBe(libre);
    expect(m.salida.ultimo("c1", "events")?.state.players["j2"]?.color).toBe(libre);
  });

  it("(e) COLOR_TAKEN al pedir un color ocupado: solo responde al emisor y no cambia el seq", () => {
    const m = sala(3);
    const color = jugadores(m)["j1"]?.color;
    if (!color) throw new Error("sin color");
    const antes = seq(m);
    m.salida.limpiar();
    expect(intentar(m, "c2", { type: "PICK_COLOR", color })).toBe("COLOR_TAKEN");
    expect(seq(m)).toBe(antes);
    expect(jugadores(m)["j2"]?.color).not.toBe(color);
    expect(m.salida.de("c1")).toEqual([]);
    expect(m.salida.de("c3")).toEqual([]);
    // Pedir el color propio no es un conflicto.
    const propio = jugadores(m)["j2"]?.color;
    if (!propio) throw new Error("sin color");
    expect(intentar(m, "c2", { type: "PICK_COLOR", color: propio })).toBeUndefined();
  });

  it("el color de un bot también está ocupado", () => {
    const m = sala(1);
    enviar(m, "c1", { type: "ADD_BOT" });
    const colorBot = jugadores(m)["j2"]?.color;
    if (!colorBot) throw new Error("sin color");
    expect(intentar(m, "c1", { type: "PICK_COLOR", color: colorBot })).toBe("COLOR_TAKEN");
  });

  it("(c) UPDATE_CONFIG del anfitrión quita el «listo» a todos y sube seq en 1", () => {
    const m = sala(3);
    marcarListos(m, "c1", "c2", "c3");
    expect(Object.values(jugadores(m)).every((p) => p.ready)).toBe(true);
    const antes = seq(m);
    expect(
      intentar(m, "c1", { type: "UPDATE_CONFIG", config: { showOdds: false } }),
    ).toBeUndefined();
    expect(seq(m)).toBe(antes + 1);
    expect(estadoDe(m).config.showOdds).toBe(false);
    expect(Object.values(jugadores(m)).map((p) => p.ready)).toEqual([false, false, false]);
    // Tras el cambio ya no se puede empezar sin volver a marcar.
    expect(intentar(m, "c1", { type: "START_GAME" })).toBe("PLAYERS_NOT_READY");
  });

  it("UPDATE_CONFIG de un no anfitrión -> NOT_HOST y nadie pierde el «listo»", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    const antes = seq(m);
    expect(intentar(m, "c2", { type: "UPDATE_CONFIG", config: { showOdds: false } })).toBe(
      "NOT_HOST",
    );
    expect(seq(m)).toBe(antes);
    expect(jugadores(m)["j3"]?.ready).toBe(true);
    expect(estadoDe(m).config.showOdds).toBe(true);
  });

  it("UPDATE_CONFIG con `maxPlayers` menor que los jugadores -> INVALID_CONFIG sin cambios", () => {
    const m = sala(3);
    marcarListos(m, "c2");
    expect(intentar(m, "c1", { type: "UPDATE_CONFIG", config: { maxPlayers: 2 } })).toBe(
      "INVALID_CONFIG",
    );
    expect(estadoDe(m).config.maxPlayers).toBe(6);
    expect(jugadores(m)["j2"]?.ready).toBe(true);
  });

  it("(h) el cliente no puede forzar `isHost` ni `isBot` por UPDATE_CONFIG ni en otros sitios del mensaje", () => {
    const m = sala(3);
    marcarListos(m, "c2");
    const antes = seq(m);
    const cargas: unknown[] = [
      { type: "UPDATE_CONFIG", config: { isHost: true } },
      { type: "UPDATE_CONFIG", config: { isBot: true } },
      { type: "UPDATE_CONFIG", config: { showOdds: false, isHost: true } },
      { type: "UPDATE_CONFIG", config: { players: { j2: { isHost: true } } } },
      { type: "UPDATE_CONFIG", config: { mode: { type: "world-conquest", isBot: true } } },
      { type: "UPDATE_CONFIG", config: {}, isHost: true },
      { type: "SET_READY", ready: true, isBot: true },
      { type: "SET_READY", ready: true, isHost: true },
      { type: "SET_READY", ready: true, player: "j1" },
      { type: "PICK_COLOR", color: "red", isHost: true },
      { type: "ADD_BOT", isBot: false },
    ];
    for (const a of cargas) {
      m.salida.limpiar();
      m.nucleo.recibir("c2", { type: "action", ref: ref++, action: a });
      expect(ultimoError(m, "c2"), JSON.stringify(a)).toBe("INVALID_ACTION");
    }
    expect(seq(m)).toBe(antes);
    expect(jugadores(m)["j1"]?.isHost).toBe(true);
    expect(jugadores(m)["j2"]).toMatchObject({ isHost: false, isBot: false, ready: true });
    // La misma carga del anfitrión tampoco se acepta.
    m.salida.limpiar();
    m.nucleo.recibir("c1", {
      type: "action",
      ref: ref++,
      action: { type: "UPDATE_CONFIG", config: { isHost: true } },
    });
    expect(ultimoError(m, "c1")).toBe("INVALID_ACTION");
    expect(seq(m)).toBe(antes);
  });
});

describe("Lobby: salida y traspaso de anfitrión", () => {
  it("la salida consentida libera el asiento y difunde `events` sin eventos de juego", () => {
    const m = sala(3);
    m.salida.limpiar();
    const antes = seq(m);
    m.nucleo.salir("c3", true);
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2"]);
    expect(seq(m)).toBe(antes + 1);
    for (const c of ["c1", "c2"]) {
      const e = m.salida.ultimo(c, "events");
      expect(e?.events).toEqual([]);
      expect(Object.keys(e?.state.players ?? {})).toEqual(["j1", "j2"]);
      expect(e?.seq).toBe(antes + 1);
    }
    expect(m.nucleo.conectados).toBe(2);
    expect(m.repo.ultimo?.asientos.map((a) => a.player)).toEqual(["j1", "j2"]);
  });

  it("el asiento liberado se puede ocupar de nuevo y el token anterior ya no sirve", () => {
    const m = sala(0);
    const a = entrar(m, "c1", "Ana");
    const b = entrar(m, "c2", "Beto");
    if (!a.ok || !b.ok) throw new Error();
    m.nucleo.salir("c2", true);
    const c = entrar(m, "c3", "Cami");
    expect(c.ok && c.player).toBe("j2");
    const reuso = entrar(m, "c4", "Beto", b.token);
    expect(reuso.ok && reuso.player).toBe("j3");
    expect(reuso.ok && reuso.token).not.toBe(b.token);
  });

  it("(d) el anfitrión sale: j2 pasa a anfitrión y su `isHost` es true en el estado difundido", () => {
    const m = sala(3);
    m.salida.limpiar();
    m.nucleo.salir("c1", true);
    const e = m.salida.ultimo("c2", "events");
    expect(e?.state.players["j2"]?.isHost).toBe(true);
    expect(e?.state.players["j3"]?.isHost).toBe(false);
    expect(Object.keys(e?.state.players ?? {})).toEqual(["j2", "j3"]);
    expect(m.salida.ultimo("c3", "events")?.state.players["j2"]?.isHost).toBe(true);
    // Y el nuevo anfitrión puede ejercer: añadir un bot.
    expect(intentar(m, "c2", { type: "ADD_BOT" })).toBeUndefined();
    // El que no es anfitrión sigue sin poder.
    expect(intentar(m, "c3", { type: "ADD_BOT" })).toBe("NOT_HOST");
  });

  it("hereda el primero por orden de asiento aunque haya bots antes", () => {
    const m = sala(3);
    enviar(m, "c1", { type: "ADD_BOT" }); // j4 (bot)
    m.nucleo.salir("c1", true);
    const hosts = Object.entries(jugadores(m)).filter(([, p]) => p.isHost);
    expect(hosts.map(([id]) => id)).toEqual(["j2"]);
  });

  it("siempre hay un único anfitrión mientras queden jugadores (salidas sucesivas)", () => {
    const m = sala(4);
    for (const c of ["c1", "c2", "c3"]) {
      m.nucleo.salir(c, true);
      const hosts = Object.values(jugadores(m)).filter((p) => p.isHost);
      expect(hosts).toHaveLength(1);
    }
    expect(jugadores(m)["j4"]?.isHost).toBe(true);
  });

  it("si el anfitrión sale y solo quedan bots, el primer bot hereda y los humanos no vuelven", () => {
    const m = sala(1);
    enviar(m, "c1", { type: "ADD_BOT" });
    m.nucleo.salir("c1", true);
    expect(Object.keys(jugadores(m))).toEqual(["j2"]);
    expect(jugadores(m)["j2"]).toMatchObject({ isBot: true, isHost: true });
    expect(m.nucleo.conectados).toBe(0);
  });

  it("desconexión no consentida en el lobby: el asiento se conserva en `reconnecting` y el anfitrión no cambia", () => {
    const m = sala(3);
    m.salida.limpiar();
    m.nucleo.salir("c1", false);
    expect(jugadores(m)["j1"]).toMatchObject({ connection: "reconnecting", isHost: true });
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2", "j3"]);
    const e = m.salida.ultimo("c2", "events");
    expect(e?.events).toEqual([
      { type: "PLAYER_CONNECTION", player: "j1", status: "reconnecting" },
    ]);
    expect(m.repo.ultimo?.asientos.map((a) => a.player)).toEqual(["j1", "j2", "j3"]);
  });

  it("volver con el token tras una caída recupera el asiento y el cargo de anfitrión", () => {
    const m = sala(0);
    const a = entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    if (!a.ok) throw new Error();
    m.nucleo.salir("c1", false);
    const v = entrar(m, "c9", "Ana", a.token);
    expect(v.ok && v.player).toBe("j1");
    expect(jugadores(m)["j1"]).toMatchObject({ isHost: true, connection: "connected" });
  });

  it("salir dos veces o una conexión desconocida no hace nada", () => {
    const m = sala(2);
    m.nucleo.salir("c2", true);
    const antes = seq(m);
    m.nucleo.salir("c2", true);
    m.nucleo.salir("fantasma", true);
    expect(seq(m)).toBe(antes);
  });
});

describe("Lobby: bots y quitar jugadores", () => {
  it("ADD_BOT añade un bot listo, difunde y no crea token ni conexión", () => {
    const m = sala(2);
    m.salida.limpiar();
    enviar(m, "c1", { type: "ADD_BOT" });
    expect(jugadores(m)["j3"]).toMatchObject({ isBot: true, ready: true, name: "Bot 1" });
    expect(m.nucleo.conectados).toBe(2);
    expect(m.salida.ultimo("c2", "events")?.state.players["j3"]?.isBot).toBe(true);
    expect(m.repo.ultimo?.asientos).toContainEqual({ player: "j3", tokenHash: null, bot: true });
  });

  it("ADD_BOT de un no anfitrión -> NOT_HOST", () => {
    const m = sala(2);
    expect(intentar(m, "c2", { type: "ADD_BOT" })).toBe("NOT_HOST");
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2"]);
  });

  it("(f) con maxPlayers 4 y 3 humanos + ADD_BOT, un quinto -> GAME_FULL (y otro ADD_BOT también)", () => {
    const m = sala(3, { maxPlayers: 4 });
    expect(intentar(m, "c1", { type: "ADD_BOT" })).toBeUndefined();
    expect(Object.keys(jugadores(m))).toHaveLength(4);
    expect(m.nucleo.comprobarUnirse({ nombre: "Eli" })).toBe("GAME_FULL");
    m.salida.conectar("c5");
    expect(m.nucleo.unirse("c5", { nombre: "Eli" })).toEqual({ ok: false, error: "GAME_FULL" });
    expect(Object.keys(jugadores(m))).toHaveLength(4);
    expect(intentar(m, "c1", { type: "ADD_BOT" })).toBe("GAME_FULL");
    expect(Object.keys(jugadores(m))).toHaveLength(4);
  });

  it("quitar un bot libera el cupo y el asiento sale de lo guardado", () => {
    const m = sala(3, { maxPlayers: 4 });
    enviar(m, "c1", { type: "ADD_BOT" });
    expect(intentar(m, "c1", { type: "REMOVE_PLAYER", player: "j4" })).toBeUndefined();
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2", "j3"]);
    expect(m.repo.ultimo?.asientos.map((a) => a.player)).toEqual(["j1", "j2", "j3"]);
    expect(m.nucleo.comprobarUnirse({ nombre: "Eli" })).toBeNull();
  });

  it("quitar a un humano lo expulsa con CIERRE.QUITADO y conserva el resto", () => {
    const m = sala(3);
    m.salida.limpiar();
    enviar(m, "c1", { type: "REMOVE_PLAYER", player: "j2" });
    expect(m.salida.expulsados).toEqual([
      { conn: "c2", codigo: CIERRE.QUITADO, motivo: expect.any(String) },
    ]);
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j3"]);
  });

  it("el anfitrión no puede quitarse a sí mismo; un no anfitrión no quita a nadie", () => {
    const m = sala(3);
    expect(intentar(m, "c1", { type: "REMOVE_PLAYER", player: "j1" })).toBe("INVALID_ACTION");
    expect(intentar(m, "c2", { type: "REMOVE_PLAYER", player: "j3" })).toBe("NOT_HOST");
    expect(intentar(m, "c1", { type: "REMOVE_PLAYER", player: "j9" })).toBe("INVALID_ACTION");
    expect(Object.keys(jugadores(m))).toEqual(["j1", "j2", "j3"]);
  });

  it("un cliente no puede actuar «como bot»: la acción siempre se atribuye a su propio asiento", () => {
    const m = sala(2);
    enviar(m, "c1", { type: "ADD_BOT" }); // j3, listo desde el principio
    enviar(m, "c2", { type: "SET_READY", ready: true });
    // c2 intenta desmarcar al bot indicando su id: se rechaza por validación y el bot sigue listo.
    m.nucleo.recibir("c2", {
      type: "action",
      ref: 99,
      action: { type: "SET_READY", ready: false, player: "j3" },
    });
    expect(ultimoError(m, "c2")).toBe("INVALID_ACTION");
    expect(jugadores(m)["j3"]?.ready).toBe(true);
    // Un mensaje con otra forma de raíz tampoco sirve.
    m.nucleo.recibir("c2", {
      type: "action",
      ref: 100,
      player: "j3",
      action: { type: "SET_READY", ready: false },
    });
    expect(ultimoError(m, "c2")).toBe("INVALID_ACTION");
    expect(jugadores(m)["j3"]?.ready).toBe(true);
  });

  it("los bots no se mueven en el lobby: sin temporizadores ni mensajes propios", () => {
    const m = sala(2);
    enviar(m, "c1", { type: "ADD_BOT" });
    expect(m.reloj.pendientes).toBe(0);
    const antes = seq(m);
    m.reloj.avanzar(60_000);
    expect(seq(m)).toBe(antes);
  });
});

describe("Lobby: eliminación del lobby vacío (D14)", () => {
  const MIN30 = 30 * 60 * 1000;

  it("la constante es de 30 minutos", () => {
    expect(ESPERA_LOBBY_VACIO_MS).toBe(MIN30);
  });

  it("anfitrión humano sale y solo quedan bots: la sala se elimina a los 30 min, ni antes", () => {
    const alEliminar = vi.fn();
    const m = sala(1, {}, alEliminar);
    enviar(m, "c1", { type: "ADD_BOT" });
    expect(m.reloj.pendientes).toBe(0);
    m.nucleo.salir("c1", true);
    expect(m.reloj.pendientes).toBe(1);
    m.reloj.avanzar(MIN30 - 1);
    expect(alEliminar).not.toHaveBeenCalled();
    m.reloj.avanzar(1);
    expect(alEliminar).toHaveBeenCalledTimes(1);
    expect(m.reloj.pendientes).toBe(0);
  });

  it("una sala nueva sin nadie se elimina a los 30 min exactos", () => {
    const alEliminar = vi.fn();
    const m = sala(0, {}, alEliminar);
    expect(m.reloj.pendientes).toBe(1);
    m.reloj.avanzar(MIN30 - 1);
    expect(alEliminar).not.toHaveBeenCalled();
    m.reloj.avanzar(1);
    expect(alEliminar).toHaveBeenCalledTimes(1);
  });

  it("si entra alguien antes en una sala nueva, no se elimina", () => {
    const alEliminar = vi.fn();
    const m = sala(0, {}, alEliminar);
    m.reloj.avanzar(MIN30 - 1);
    entrar(m, "c1", "Ana");
    expect(m.reloj.pendientes).toBe(0);
    m.reloj.avanzar(MIN30 * 2);
    expect(alEliminar).not.toHaveBeenCalled();
  });

  it("tras eliminarse, la sala rechaza entradas", () => {
    const m = sala(0, {}, vi.fn());
    m.reloj.avanzar(MIN30);
    expect(m.nucleo.comprobarUnirse({ nombre: "Ana" })).toBe("INVALID_ACTION");
    m.salida.conectar("c1");
    expect(m.nucleo.unirse("c1", { nombre: "Ana" })).toEqual({
      ok: false,
      error: "INVALID_ACTION",
    });
    expect(m.nucleo.conectados).toBe(0);
  });

  it("si queda otro humano conectado no se programa nada", () => {
    const alEliminar = vi.fn();
    const m = sala(2, {}, alEliminar);
    m.nucleo.salir("c1", true);
    expect(m.reloj.pendientes).toBe(0);
    m.reloj.avanzar(MIN30 * 3);
    expect(alEliminar).not.toHaveBeenCalled();
  });

  it("si alguien entra antes del plazo, se cancela", () => {
    const alEliminar = vi.fn();
    const m = sala(1, {}, alEliminar);
    enviar(m, "c1", { type: "ADD_BOT" });
    m.nucleo.salir("c1", true);
    m.reloj.avanzar(MIN30 - 1000);
    entrar(m, "c2", "Beto");
    expect(m.reloj.pendientes).toBe(0);
    m.reloj.avanzar(MIN30 * 2);
    expect(alEliminar).not.toHaveBeenCalled();
  });

  it("entrar de nuevo y volver a quedar vacío reinicia la cuenta de 30 min", () => {
    const alEliminar = vi.fn();
    const m = sala(1, {}, alEliminar);
    m.nucleo.salir("c1", true);
    m.reloj.avanzar(MIN30 - 1);
    entrar(m, "c2", "Beto");
    m.nucleo.salir("c2", true);
    m.reloj.avanzar(MIN30 - 1);
    expect(alEliminar).not.toHaveBeenCalled();
    m.reloj.avanzar(1);
    expect(alEliminar).toHaveBeenCalledTimes(1);
  });

  it("un lobby con todos en `reconnecting` (sin conectados) también se elimina; reconectar lo evita", () => {
    const alEliminar = vi.fn();
    const m = sala(0, {}, alEliminar);
    const a = entrar(m, "c1", "Ana");
    if (!a.ok) throw new Error();
    m.nucleo.salir("c1", false);
    expect(m.reloj.pendientes).toBe(2); // eliminación del lobby + vencimiento de la reconexión
    entrar(m, "c2", "Ana", a.token);
    expect(m.reloj.pendientes).toBe(0);
    m.nucleo.salir("c2", false);
    m.reloj.avanzar(MIN30);
    expect(alEliminar).toHaveBeenCalledTimes(1);
  });

  it("un espectador no mantiene vivo el lobby vacío", () => {
    const alEliminar = vi.fn();
    const m = sala(1, {}, alEliminar);
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    m.nucleo.salir("c1", true);
    expect(m.reloj.pendientes).toBe(1);
    m.reloj.avanzar(MIN30);
    expect(alEliminar).toHaveBeenCalledTimes(1);
  });

  it("una partida empezada con algún humano conectado nunca se elimina por este plazo", () => {
    const alEliminar = vi.fn();
    const m = sala(3, {}, alEliminar);
    marcarListos(m, "c2", "c3");
    enviar(m, "c1", { type: "START_GAME" });
    for (const c of ["c2", "c3"]) m.nucleo.salir(c, false);
    m.reloj.avanzar(MIN30 * 10);
    expect(alEliminar).not.toHaveBeenCalled();
  });

  it("sin `alEliminar` el vencimiento no falla", () => {
    const m = sala(1);
    m.nucleo.salir("c1", true);
    expect(() => m.reloj.avanzar(MIN30)).not.toThrow();
  });

  it("un lobby con humanos conectados no programa temporizadores en todo su ciclo", () => {
    const m = sala(3);
    marcarListos(m, "c2", "c3");
    enviar(m, "c1", { type: "UPDATE_CONFIG", config: { showOdds: false } });
    enviar(m, "c1", { type: "ADD_BOT" });
    expect(m.reloj.pendientes).toBe(0);
  });
});

describe("Lobby: privacidad y orden de ids", () => {
  it("el estado difundido en el lobby no filtra tokens ni claves internas", () => {
    const m = sala(0);
    const a = entrar(m, "c1", "Ana");
    const b = entrar(m, "c2", "Beto");
    if (!a.ok || !b.ok) throw new Error();
    enviar(m, "c1", { type: "ADD_BOT" });
    const todo = JSON.stringify(m.salida.enviados.map((e) => e.m));
    expect(todo).not.toContain(a.token);
    expect(todo).not.toContain(b.token);
    expect(todo).not.toContain("tokenHash");
  });

  it("los ids se reutilizan por orden: j1, j2, j3 libres más bajos con bots intercalados", () => {
    const m = sala(2);
    enviar(m, "c1", { type: "ADD_BOT" }); // j3
    m.nucleo.salir("c2", true); // libera j2
    entrar(m, "c9", "Zoe");
    const ids: PlayerId[] = Object.keys(jugadores(m));
    expect(ids.sort()).toEqual(["j1", "j2", "j3"]);
    expect(jugadores(m)["j2"]?.name).toBe("Zoe");
    expect(jugadores(m)["j3"]?.isBot).toBe(true);
  });
});
