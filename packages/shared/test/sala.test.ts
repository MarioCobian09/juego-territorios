// Ayudantes de la sala (Fase 2): entrar, salir, bots, conexión y espectadores.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameState } from "../src/index";
import { joinLobby, leaveLobby, setConnection, setSpectators } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { createGame } from "../src/engine/partida";
import { aplicarOk, configBase, congelar, estadoEnTurno, rngFijo, rngProhibido } from "./ayudantes";

function sala(max: 2 | 3 | 4 | 5 | 6 = 3, config: Partial<GameConfig> = {}): GameState {
  return createGame(configBase({ maxPlayers: max, ...config }), [], 7);
}

function entra(s: GameState, id: string, nombre: string, bot = false): GameState {
  const r = joinLobby(congelar(s), id, nombre, bot);
  if (!r.ok) throw new Error(`joinLobby rechazado: ${r.error}`);
  return r.state;
}

function rechazo(s: GameState, p: string, a: Action) {
  const r = applyAction(congelar(structuredClone(s)), p, a, rngProhibido());
  return r.ok ? null : r.error;
}

describe("joinLobby", () => {
  it("el primero es anfitrión y los tres primeros reciben colores distintos en orden", () => {
    let s = sala(3);
    s = entra(s, "j1", "Ana");
    s = entra(s, "j2", "Beto");
    s = entra(s, "j3", "Ceci");
    expect(Object.values(s.players).map((p) => p.color)).toEqual(["red", "blue", "green"]);
    expect(Object.values(s.players).map((p) => p.isHost)).toEqual([true, false, false]);
    expect(s.players.j1).toEqual({
      name: "Ana",
      color: "red",
      isHost: true,
      isBot: false,
      ready: false,
      connection: "connected",
      eliminated: false,
      armiesToPlace: 0,
    });
  });

  it("SPEC-ARQ-002 §5: el cuarto jugador en una partida de 3 → GAME_FULL", () => {
    let s = sala(3);
    for (const [id, n] of [
      ["j1", "A"],
      ["j2", "B"],
      ["j3", "C"],
    ] as const)
      s = entra(s, id, n);
    expect(joinLobby(s, "j4", "D")).toEqual({ ok: false, error: "GAME_FULL" });
  });

  it("asigna el primer color libre tras un cambio de color o una salida", () => {
    let s = entra(entra(sala(4), "j1", "Ana"), "j2", "Beto"); // red, blue
    s = aplicarOk(s, "j1", { type: "PICK_COLOR", color: "orange" }, rngFijo([])).state;
    s = entra(s, "j3", "Ceci");
    expect(s.players.j3?.color).toBe("red");
    const sale = leaveLobby(s, "j2");
    if (!sale.ok) throw new Error("no debía fallar");
    expect(entra(sale.state, "j4", "Dani").players.j4?.color).toBe("blue");
  });

  it("fuera de LOBBY → WRONG_PHASE; no muta el estado", () => {
    const s = estadoEnTurno({ duenos: {} });
    expect(joinLobby(s, "nuevo", "X")).toEqual({ ok: false, error: "WRONG_PHASE" });
  });

  it("ids inválidos o repetidos y nombres inválidos → INVALID_ACTION", () => {
    const s = entra(sala(), "j1", "Ana");
    for (const id of ["j1", "", "neutral", "__proto__", "a b", "x".repeat(33)]) {
      expect(joinLobby(s, id, "X"), id).toEqual({ ok: false, error: "INVALID_ACTION" });
    }
    for (const n of ["", "   ", "x".repeat(21)]) {
      expect(joinLobby(s, "j2", n), n).toEqual({ ok: false, error: "INVALID_ACTION" });
    }
  });

  it("normaliza el nombre", () => {
    expect(entra(sala(), "j1", "  Ana\u0000  ").players.j1?.name).toBe("Ana");
  });

  it("un bot entra listo y marcado como bot; un humano no", () => {
    const s = entra(entra(sala(), "j1", "Ana"), "j2", "Bot 1", true);
    expect(s.players.j2?.isBot).toBe(true);
    expect(s.players.j2?.ready).toBe(true);
    expect(s.players.j1?.isBot).toBe(false);
    expect(s.players.j1?.ready).toBe(false);
  });

  it("no muta el estado de entrada", () => {
    const s = sala();
    const antes = structuredClone(s);
    joinLobby(congelar(s), "j1", "Ana");
    expect(s).toEqual(antes);
  });
});

describe("leaveLobby", () => {
  it("el anfitrión con un humano y un bot cede la anfitrionía al humano", () => {
    let s = entra(sala(4), "j1", "Ana");
    s = entra(s, "j2", "Bot 1", true);
    s = entra(s, "j3", "Ceci");
    const r = leaveLobby(s, "j1");
    if (!r.ok) throw new Error("no debía fallar");
    expect(Object.keys(r.state.players)).toEqual(["j2", "j3"]);
    expect(r.state.players.j3?.isHost).toBe(true);
    expect(r.state.players.j2?.isHost).toBe(false);
  });

  it("sin humanos, la anfitrionía pasa al primer bot", () => {
    let s = entra(sala(4), "j1", "Ana");
    s = entra(s, "j2", "Bot 1", true);
    s = entra(s, "j3", "Bot 2", true);
    const r = leaveLobby(s, "j1");
    if (!r.ok) throw new Error("no debía fallar");
    expect(r.state.players.j2?.isHost).toBe(true);
    expect(r.state.players.j3?.isHost).toBe(false);
  });

  it("el humano siguiente es el primero por orden de asiento", () => {
    let s = entra(sala(5), "j1", "Ana");
    s = entra(s, "j2", "B");
    s = entra(s, "j3", "C");
    const r = leaveLobby(s, "j1");
    if (!r.ok) throw new Error("no debía fallar");
    expect(r.state.players.j2?.isHost).toBe(true);
    expect(r.state.players.j3?.isHost).toBe(false);
  });

  it("si sale un jugador que no es anfitrión, el anfitrión no cambia", () => {
    const s = entra(entra(sala(), "j1", "Ana"), "j2", "Beto");
    const r = leaveLobby(s, "j2");
    if (!r.ok) throw new Error("no debía fallar");
    expect(Object.keys(r.state.players)).toEqual(["j1"]);
    expect(r.state.players.j1?.isHost).toBe(true);
  });

  it("al salir el último, la sala queda vacía; el siguiente que entra es anfitrión", () => {
    const s = entra(sala(), "j1", "Ana");
    const r = leaveLobby(s, "j1");
    if (!r.ok) throw new Error("no debía fallar");
    expect(r.state.players).toEqual({});
    expect(entra(r.state, "j9", "Zoe").players.j9?.isHost).toBe(true);
  });

  it("siempre queda exactamente un anfitrión mientras haya jugadores (propiedad)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 6 }),
        fc.array(fc.integer({ min: 0, max: 5 }), { maxLength: 6 }),
        (bots, salidas) => {
          let s = sala(6);
          bots.forEach((b, i) => {
            s = entra(s, `j${i + 1}`, `N${i}`, i === 0 ? false : b);
          });
          for (const i of salidas) {
            const ids = Object.keys(s.players);
            const id = ids[i % Math.max(1, ids.length)];
            if (id === undefined) break;
            const r = leaveLobby(s, id);
            if (!r.ok) throw new Error("no debía fallar");
            s = r.state;
            const restantes = Object.values(s.players);
            if (restantes.length > 0) {
              expect(restantes.filter((p) => p.isHost)).toHaveLength(1);
              const humanos = restantes.filter((p) => !p.isBot);
              if (humanos.length > 0) expect(humanos.some((p) => p.isHost)).toBe(true);
            }
          }
        },
      ),
    );
  });

  it("id desconocido → INVALID_ACTION; fuera de LOBBY → WRONG_PHASE", () => {
    expect(leaveLobby(sala(), "nadie")).toEqual({ ok: false, error: "INVALID_ACTION" });
    expect(leaveLobby(estadoEnTurno({ duenos: {} }), "p1")).toEqual({
      ok: false,
      error: "WRONG_PHASE",
    });
  });
});

describe("setConnection y setSpectators", () => {
  it("cambia la conexión de un jugador sin mutar", () => {
    const s = entra(sala(), "j1", "Ana");
    const t = setConnection(congelar(s), "j1", "reconnecting");
    expect(t.players.j1?.connection).toBe("reconnecting");
    expect(s.players.j1?.connection).toBe("connected");
    expect(setConnection(t, "j1", "away").players.j1?.connection).toBe("away");
    expect(setConnection(t, "j1", "connected").players.j1?.connection).toBe("connected");
  });

  it("un id desconocido o un estado igual devuelven el mismo estado", () => {
    const s = entra(sala(), "j1", "Ana");
    expect(setConnection(s, "nadie", "away")).toBe(s);
    expect(setConnection(s, "__proto__", "away")).toBe(s);
    expect(setConnection(s, "j1", "connected")).toBe(s);
  });

  it("fija el número de espectadores (entero ≥ 0)", () => {
    const s = sala();
    expect(setSpectators(s, 3).spectators).toBe(3);
    expect(setSpectators(congelar(setSpectators(s, 3)), 0).spectators).toBe(0);
    expect(setSpectators(s, -2).spectators).toBe(0);
    expect(setSpectators(s, 2.9).spectators).toBe(2);
    expect(setSpectators(s, Number.NaN).spectators).toBe(0);
    expect(setSpectators(s, 0)).toBe(s);
  });
});

describe("ADD_BOT", () => {
  const anfitrion = (max: 2 | 3 | 4 | 5 | 6 = 4) => entra(sala(max), "j1", "Ana");

  it("el anfitrión añade un bot «Bot 1», listo, con el siguiente id y color libres", () => {
    const s = aplicarOk(anfitrion(), "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    expect(s.players.j2).toEqual({
      name: "Bot 1",
      color: "blue",
      isHost: false,
      isBot: true,
      ready: true,
      connection: "connected",
      eliminated: false,
      armiesToPlace: 0,
    });
  });

  it("numera los bots sin repetir nombres ni ids tras quitar uno", () => {
    let s = anfitrion(5);
    for (let i = 0; i < 3; i++) s = aplicarOk(s, "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    expect(Object.keys(s.players)).toEqual(["j1", "j2", "j3", "j4"]);
    expect(Object.values(s.players).map((p) => p.name)).toEqual(["Ana", "Bot 1", "Bot 2", "Bot 3"]);
    s = aplicarOk(s, "j1", { type: "REMOVE_PLAYER", player: "j3" }, rngProhibido()).state;
    s = aplicarOk(s, "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    expect(s.players.j3?.name).toBe("Bot 2");
    expect(new Set(Object.values(s.players).map((p) => p.name)).size).toBe(4);
  });

  it("emite eventos vacíos y no consume azar", () => {
    const r = aplicarOk(anfitrion(), "j1", { type: "ADD_BOT" }, rngProhibido());
    expect(r.events).toEqual([]);
    expect(r.privateEvents).toEqual([]);
  });

  it("un no anfitrión → NOT_HOST", () => {
    const s = entra(anfitrion(), "j2", "Beto");
    expect(rechazo(s, "j2", { type: "ADD_BOT" })).toBe("NOT_HOST");
  });

  it("en IN_TURN → WRONG_PHASE", () => {
    const s = estadoEnTurno({ duenos: {} });
    expect(rechazo(s, "p1", { type: "ADD_BOT" })).toBe("WRONG_PHASE");
  });

  it("con el cupo lleno → GAME_FULL", () => {
    let s = anfitrion(2);
    s = aplicarOk(s, "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    expect(rechazo(s, "j1", { type: "ADD_BOT" })).toBe("GAME_FULL");
  });

  it("un bot no puede añadir bots (no es anfitrión)", () => {
    const s = aplicarOk(anfitrion(), "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    expect(rechazo(s, "j2", { type: "ADD_BOT" })).toBe("NOT_HOST");
  });

  it("los bots no frenan START_GAME: están listos", () => {
    let s = anfitrion(3);
    s = aplicarOk(s, "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    s = aplicarOk(s, "j1", { type: "ADD_BOT" }, rngProhibido()).state;
    const r = applyAction(s, "j1", { type: "START_GAME" }, rngFijo([], 0));
    expect(r.ok).toBe(true);
  });
});

describe("REMOVE_PLAYER", () => {
  const base = (): GameState => {
    let s = entra(sala(4), "j1", "Ana");
    s = entra(s, "j2", "Beto");
    return entra(s, "j3", "Bot 1", true);
  };

  it("el anfitrión quita a un humano y a un bot", () => {
    let s = aplicarOk(base(), "j1", { type: "REMOVE_PLAYER", player: "j3" }, rngProhibido()).state;
    expect(Object.keys(s.players)).toEqual(["j1", "j2"]);
    s = aplicarOk(s, "j1", { type: "REMOVE_PLAYER", player: "j2" }, rngProhibido()).state;
    expect(Object.keys(s.players)).toEqual(["j1"]);
  });

  it("quitarse a sí mismo → INVALID_ACTION", () => {
    expect(rechazo(base(), "j1", { type: "REMOVE_PLAYER", player: "j1" })).toBe("INVALID_ACTION");
  });

  it("un jugador inexistente o un id raro → INVALID_ACTION", () => {
    for (const player of ["zz", "", "__proto__", "constructor"]) {
      expect(rechazo(base(), "j1", { type: "REMOVE_PLAYER", player }), player).toBe(
        "INVALID_ACTION",
      );
    }
    expect(rechazo(base(), "j1", { type: "REMOVE_PLAYER", player: 5 as unknown as string })).toBe(
      "INVALID_ACTION",
    );
  });

  it("un no anfitrión → NOT_HOST", () => {
    expect(rechazo(base(), "j2", { type: "REMOVE_PLAYER", player: "j3" })).toBe("NOT_HOST");
  });

  it("fuera de LOBBY → WRONG_PHASE", () => {
    const s = estadoEnTurno({ duenos: {} });
    expect(rechazo(s, "p1", { type: "REMOVE_PLAYER", player: "p2" })).toBe("WRONG_PHASE");
  });
});

describe("UPDATE_CONFIG con la sala llena", () => {
  it("un maxPlayers menor que los jugadores sigue rechazándose con INVALID_CONFIG", () => {
    let s = entra(sala(4), "j1", "Ana");
    s = entra(entra(s, "j2", "Beto"), "j3", "Ceci");
    const a: Action = { type: "UPDATE_CONFIG", config: { maxPlayers: 2 } };
    const r = applyAction(s, "j1", a, rngProhibido());
    expect(r).toEqual({ ok: false, error: "INVALID_CONFIG" });
    // Con 3 sí
    const ok = applyAction(
      s,
      "j1",
      { type: "UPDATE_CONFIG", config: { maxPlayers: 3 } },
      rngFijo([]),
    );
    expect(ok.ok).toBe(true);
  });
});
