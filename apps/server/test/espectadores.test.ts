// Espectadores y entrada a una partida empezada (Tarea 4): nunca reciben `private`, no pueden
// actuar, tienen un máximo de 20, y sin token nadie ocupa un asiento una vez empezada la partida.
import { describe, expect, it } from "vitest";
import { MAX_ESPECTADORES } from "../src/rooms/NucleoSala";
import { RelojFalso, accion, entrar, jugarConBots, montar, type Montaje } from "./ayudas";

const CONNS = { c1: "j1", c2: "j2", c3: "j3" };

function lobby(config = {}, jugadores = 3): Montaje {
  const m = montar({ config: { mapId: "mundo", ...config } });
  for (let i = 1; i <= jugadores; i++) entrar(m, `c${i}`, `Jugador${i}`);
  return m;
}

function empezar(m: Montaje, jugadores = 3): void {
  for (let i = 1; i <= jugadores; i++) {
    m.nucleo.recibir(`c${i}`, accion(i, { type: "SET_READY", ready: true }));
  }
  m.nucleo.recibir("c1", accion(50, { type: "START_GAME" }));
}

function espectador(m: Montaje, conn: string) {
  m.salida.conectar(conn);
  return m.nucleo.unirse(conn, { nombre: "Mirón", rol: "spectator" });
}

describe("espectadores: lo que reciben", () => {
  it("reciben sync y events públicos durante toda la partida, nunca private", () => {
    const m = lobby({ mode: { type: "secret-missions" } });
    espectador(m, "e1");
    empezar(m);
    jugarConBots(m, CONNS, 150);
    m.nucleo.recibir("e1", { type: "resync" });
    const tipos = new Set(m.salida.tipos("e1"));
    expect(tipos.has("sync")).toBe(true);
    expect(tipos.has("events")).toBe(true);
    expect(tipos.has("private")).toBe(false);
    // Sigue sin recibirlo ni siquiera con su conexión repetida al pedir resync varias veces.
    for (let i = 0; i < 5; i++) {
      m.reloj.avanzar(100);
      m.nucleo.recibir("e1", { type: "resync" });
    }
    expect(m.salida.tipos("e1")).not.toContain("private");
  });

  it("el seq de los events del espectador es correlativo y sin saltos", () => {
    const m = lobby();
    espectador(m, "e1");
    empezar(m);
    jugarConBots(m, CONNS, 40);
    const seqs = m.salida
      .de("e1")
      .filter((x) => x.type === "events")
      .map((x) => x.seq);
    expect(seqs.length).toBeGreaterThan(10);
    for (let i = 1; i < seqs.length; i++) expect(seqs[i]).toBe((seqs[i - 1] as number) + 1);
  });

  it("un espectador que entra a mitad de partida recibe un sync con el mismo estado que un jugador (PRD CA-2)", () => {
    const m = lobby({ mode: { type: "secret-missions" } });
    empezar(m);
    jugarConBots(m, CONNS, 120);
    m.salida.limpiar();
    espectador(m, "e1");
    m.nucleo.recibir("c1", { type: "resync" });
    const delEspectador = m.salida.ultimo("e1", "sync");
    const delJugador = m.salida.ultimo("c1", "sync");
    expect(delEspectador).toBeDefined();
    expect(delJugador).toBeDefined();
    expect(delEspectador?.seq).toBe(delJugador?.seq);
    expect(delEspectador?.state).toEqual(delJugador?.state);
    expect(delEspectador?.you).toEqual({ role: "spectator", player: null });
    expect(delJugador?.you).toEqual({ role: "player", player: "j1" });
    // Y su sync es el estado público actual de la sala.
    expect(delEspectador?.state).toEqual(m.nucleo.instantanea().estado);
  });

  it("al entrar o salir, el contador `spectators` se difunde a todos", () => {
    const m = lobby();
    empezar(m);
    m.salida.limpiar();
    espectador(m, "e1");
    expect(m.salida.ultimo("c1", "events")?.state.spectators).toBe(1);
    expect(m.salida.ultimo("c2", "events")?.state.spectators).toBe(1);
    expect(m.salida.de("e1").filter((x) => x.type === "events")).toEqual([]); // él recibe sync
    espectador(m, "e2");
    expect(m.salida.ultimo("e1", "events")?.state.spectators).toBe(2);
    m.salida.limpiar();
    m.nucleo.salir("e1", true);
    expect(m.salida.ultimo("c3", "events")?.state.spectators).toBe(1);
    expect(m.salida.ultimo("e2", "events")?.state.spectators).toBe(1);
  });
});

describe("espectadores: no pueden actuar", () => {
  it("cualquier acción, también las de lobby y partida, es INVALID_ACTION y no cambia nada", () => {
    const m = lobby();
    empezar(m);
    jugarConBots(m, CONNS, 20);
    espectador(m, "e1");
    m.salida.limpiar();
    const antes = JSON.stringify(m.repo.ultimo);
    const seq = m.nucleo.instantanea().seq;
    const acciones = [
      { type: "END_PHASE" },
      { type: "SET_READY", ready: true },
      { type: "START_GAME" },
      { type: "ATTACK", from: "n1", to: "n2", dice: 1 },
      { type: "PLACE", territory: "n1", count: 1 },
      { type: "ADD_BOT" },
    ];
    for (const [i, a] of acciones.entries()) {
      m.reloj.avanzar(100);
      m.nucleo.recibir("e1", { type: "action", ref: 100 + i, action: a });
    }
    expect(m.nucleo.instantanea().seq).toBe(seq);
    expect(JSON.stringify(m.repo.ultimo)).toBe(antes);
    const respuestas = m.salida.de("e1");
    expect(respuestas).toHaveLength(acciones.length);
    for (const [i, r] of respuestas.entries()) {
      expect(r).toMatchObject({ type: "error", code: "INVALID_ACTION", actionRef: 100 + i });
    }
    for (const c of ["c1", "c2", "c3"]) expect(m.salida.de(c)).toEqual([]);
  });

  it("un espectador no puede hacerse pasar por un jugador con un campo `player`", () => {
    const m = lobby();
    empezar(m);
    espectador(m, "e1");
    m.salida.limpiar();
    const seq = m.nucleo.instantanea().seq;
    m.nucleo.recibir("e1", { type: "action", ref: 1, player: "j1", action: { type: "END_PHASE" } });
    m.nucleo.recibir("e1", { type: "action", ref: 2, action: { type: "END_PHASE", player: "j1" } });
    expect(m.nucleo.instantanea().seq).toBe(seq);
    expect(m.salida.de("e1").every((x) => x.type === "error")).toBe(true);
  });
});

describe("entrada sin token a una partida empezada", () => {
  it("entra como espectador si la sala lo permite, sin ocupar un asiento libre", () => {
    const m = lobby({ maxPlayers: 6 }, 3);
    empezar(m);
    const jugadoresAntes = Object.keys(m.nucleo.instantanea().estado.players);
    m.salida.conectar("x1");
    expect(m.nucleo.comprobarUnirse({ nombre: "Tarde" })).toBeNull();
    expect(m.nucleo.comprobarUnirse({ nombre: "Tarde", rol: "player" })).toBeNull();
    const r = m.nucleo.unirse("x1", { nombre: "Tarde", rol: "player" });
    expect(r).toEqual({ ok: true, token: "", rol: "spectator", player: null });
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(jugadoresAntes);
    expect(m.salida.ultimo("x1", "sync")?.you).toEqual({ role: "spectator", player: null });
    expect(m.salida.tipos("x1")).not.toContain("private");
    // Y no puede actuar como nadie.
    m.nucleo.recibir("x1", accion(1, { type: "END_PHASE" }));
    expect(m.salida.ultimo("x1", "error")?.code).toBe("INVALID_ACTION");
  });

  it("con allowSpectators = false es GAME_FULL (un error, nunca un asiento)", () => {
    const m = lobby({ allowSpectators: false, maxPlayers: 6 }, 3);
    empezar(m);
    expect(m.nucleo.comprobarUnirse({ nombre: "Tarde" })).toBe("GAME_FULL");
    expect(m.nucleo.comprobarUnirse({ nombre: "Tarde", rol: "player" })).toBe("GAME_FULL");
    m.salida.conectar("x1");
    expect(m.nucleo.unirse("x1", { nombre: "Tarde" })).toEqual({ ok: false, error: "GAME_FULL" });
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1", "j2", "j3"]);
    expect(m.nucleo.conectados).toBe(3);
    expect(m.salida.de("x1")).toEqual([]);
  });

  it("con allowSpectators = false el rol espectador explícito se rechaza", () => {
    const m = lobby({ allowSpectators: false });
    expect(m.nucleo.comprobarUnirse({ nombre: "A", rol: "spectator" })).toBe("INVALID_ACTION");
  });

  it("un token válido sigue devolviendo el asiento aunque la sala no admita espectadores", () => {
    const m = lobby({ allowSpectators: false }, 3);
    const a = entrar(m, "cx", "Extra");
    empezar(m);
    if (!a.ok) throw new Error();
    m.nucleo.salir("cx", false);
    const v = entrar(m, "cy", "Extra", a.token);
    expect(v.ok && v.player).toBe("j4");
  });

  it("en el lobby sí se ocupa un asiento", () => {
    const m = lobby({}, 2);
    const r = entrar(m, "c9", "Nuevo");
    expect(r.ok && r.rol).toBe("player");
    expect(r.ok && r.token).not.toBe("");
  });
});

describe("máximo de espectadores", () => {
  it("el 21.º es GAME_FULL, con rol explícito o sin él, y al salir uno vuelve a caber", () => {
    const m = lobby();
    empezar(m);
    for (let i = 0; i < MAX_ESPECTADORES; i++) {
      expect(espectador(m, `e${i}`).ok, `espectador ${i + 1}`).toBe(true);
    }
    expect(m.nucleo.instantanea().estado.spectators).toBe(20);
    m.salida.conectar("extra");
    expect(m.nucleo.unirse("extra", { nombre: "X", rol: "spectator" })).toEqual({
      ok: false,
      error: "GAME_FULL",
    });
    expect(m.nucleo.unirse("extra", { nombre: "X" })).toEqual({ ok: false, error: "GAME_FULL" });
    expect(m.nucleo.instantanea().estado.spectators).toBe(20);
    m.nucleo.salir("e3", true);
    expect(m.nucleo.unirse("extra", { nombre: "X", rol: "spectator" }).ok).toBe(true);
    expect(m.nucleo.instantanea().estado.spectators).toBe(20);
  });

  it("los jugadores no cuentan para el máximo y MAX_ESPECTADORES es 20", () => {
    expect(MAX_ESPECTADORES).toBe(20);
    const m = lobby({ maxPlayers: 6 }, 6);
    for (let i = 0; i < 20; i++) expect(espectador(m, `e${i}`).ok).toBe(true);
    expect(m.nucleo.conectados).toBe(26);
  });

  it("en el lobby también rige el máximo para espectadores", () => {
    const m = lobby({}, 2);
    for (let i = 0; i < 20; i++) expect(espectador(m, `e${i}`).ok).toBe(true);
    expect(m.nucleo.comprobarUnirse({ nombre: "X", rol: "spectator" })).toBe("GAME_FULL");
  });
});

describe("espectadores: coherencia con el reloj falso", () => {
  it("la sala no programa temporizadores por tener espectadores", () => {
    const m = lobby();
    empezar(m);
    const r: RelojFalso = m.reloj;
    const antes = r.pendientes;
    espectador(m, "e1");
    expect(r.pendientes).toBe(antes);
  });
});
