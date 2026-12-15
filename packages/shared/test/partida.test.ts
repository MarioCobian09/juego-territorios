import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameState } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import {
  activePlayers,
  connectedOwned,
  controlsContinent,
  isAdjacent,
  mapOf,
  ownedBy,
  threat,
} from "../src/engine/consultas";
import {
  applyPreset,
  createGame,
  PRESETS,
  toPublicState,
  validateConfig,
} from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import { aplicarOk, configBase, congelar, estadoEnTurno, rngFijo } from "./ayudantes";

const TRES = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Beto" },
  { id: "c", name: "Ceci" },
];

function lobby(config: GameConfig = configBase(), jugadores = TRES): GameState {
  return createGame(config, jugadores, 42);
}

/** Lobby con todos los no anfitriones listos. */
function lobbyListo(config: GameConfig = configBase(), jugadores = TRES): GameState {
  let s = lobby(config, jugadores);
  for (const j of jugadores.slice(1)) {
    s = aplicarOk(s, j.id, { type: "SET_READY", ready: true }, rngFijo([])).state;
  }
  return s;
}

function error(state: GameState, p: string, a: Action) {
  const r = applyAction(congelar(state), p, a, rngFijo([]));
  return r.ok ? null : r.error;
}

describe("createGame", () => {
  it("crea el lobby con anfitrión, colores en orden y territorios vacíos", () => {
    const s = lobby();
    expect(s.status).toBe("LOBBY");
    expect(s.players.a).toEqual({
      name: "Ana",
      color: "red",
      isHost: true,
      isBot: false,
      ready: false,
      connection: "connected",
      eliminated: false,
      armiesToPlace: 0,
    });
    expect(s.players.b?.color).toBe("blue");
    expect(s.players.b?.isHost).toBe(false);
    expect(s.players.c?.color).toBe("green");
    expect(Object.keys(s.territories)).toHaveLength(18);
    expect(s.territories.n1).toEqual({ owner: null, armies: 0 });
    expect(s.turnOrder).toEqual([]);
    expect(s.currentPlayer).toBeNull();
    expect(s.phase).toBeNull();
    expect(s.turn).toBe(0);
    expect(s.round).toBe(0);
    expect(s.deck).toEqual([]);
    expect(s.hands).toEqual({});
    expect(s.missions).toBeNull();
    expect(s.setup).toBeNull();
    expect(s.seed).toBe(42);
    expect(s.rngState).toEqual(createRng(42).getState());
  });

  it("normaliza la semilla a 32 bits sin signo", () => {
    const s = createGame(configBase(), TRES, -1);
    expect(s.seed).toBe(0xffffffff);
  });
});

describe("presets", () => {
  it("SPEC-REG-002 CA-4: applyPreset official-2016 da exactamente la tabla §3", () => {
    const c = applyPreset(configBase({ turnTimerSeconds: 30 }), "official-2016");
    expect(c).toEqual(
      configBase({
        preset: "official-2016",
        territoryDistribution: "draft",
        initialPlacement: "one-by-one",
        defenderDice: "defender-chooses",
        turnTimerSeconds: null,
        allowAutoAttack: true,
        showOdds: true,
      }),
    );
    const misiones = applyPreset(
      configBase({ mode: { type: "secret-missions" } }),
      "official-2016",
    );
    expect(misiones.territoryDistribution).toBe("random");
  });

  it("applyPreset recommended da los valores por defecto de la tabla §3", () => {
    const c = applyPreset(
      configBase({ preset: "custom", initialPlacement: "one-by-one", turnTimerSeconds: null }),
      "recommended",
    );
    // Colocación inicial por turnos en todos los presets (ADR-0029).
    expect(c).toEqual(configBase({ initialPlacement: "one-by-one", turnTimerSeconds: null }));
    expect(PRESETS.recommended({ type: "world-conquest" })).toEqual({
      territoryDistribution: "random",
      initialPlacement: "one-by-one",
      defenderDice: "auto-max",
      turnTimerSeconds: null, // sin plazo por defecto (ADR-0029)
      allowAutoAttack: true,
      showOdds: true,
    });
  });

  it("SPEC-REG-002 CA-1 (configuración): los presets solo tocan comodidades, nunca mapa ni modo", () => {
    const base = configBase({ mode: { type: "turn-limit", rounds: 10 }, mapId: "mundo" });
    for (const p of ["recommended", "official-2016"] as const) {
      const c = applyPreset(base, p);
      expect(c.mapId).toBe("mundo");
      expect(c.mode).toEqual({ type: "turn-limit", rounds: 10 });
      expect(c.maxPlayers).toBe(base.maxPlayers);
      expect(c.allowSpectators).toBe(base.allowSpectators);
      expect(c.fogOfWar).toBe(base.fogOfWar);
    }
  });

  it("applyPreset no muta la configuración de entrada", () => {
    const base = congelar(configBase());
    expect(() => applyPreset(base, "official-2016")).not.toThrow();
    expect(base.preset).toBe("recommended");
  });
});

describe("validateConfig (SPEC-REG-002 CA-3)", () => {
  it("acepta una configuración válida", () => {
    expect(validateConfig(configBase())).toBeNull();
    expect(validateConfig(configBase(), 3)).toBeNull();
  });
  it("SPEC-REG-002 CA-3: rechaza un mapa desconocido", () => {
    expect(validateConfig(configBase({ mapId: "atlantida" }))).toBe("INVALID_CONFIG");
  });
  it("SPEC-REG-002 CA-3: rechaza maxPlayers fuera del rango del mapa", () => {
    expect(validateConfig(configBase({ maxPlayers: 7 as never }))).toBe("INVALID_CONFIG");
    expect(validateConfig(configBase({ maxPlayers: 1 as never }))).toBe("INVALID_CONFIG");
  });
  it("SPEC-REG-002 CA-3: rechaza misiones secretas con maxPlayers 2", () => {
    expect(validateConfig(configBase({ maxPlayers: 2, mode: { type: "secret-missions" } }))).toBe(
      "INVALID_CONFIG",
    );
  });
  it("SPEC-REG-002 CA-3: rechaza misiones secretas con 2 jugadores reales", () => {
    expect(validateConfig(configBase({ mode: { type: "secret-missions" } }), 2)).toBe(
      "INVALID_CONFIG",
    );
  });
  it("SPEC-REG-002 CA-3: rechaza Cuartel General con maxPlayers 2", () => {
    expect(
      validateConfig(configBase({ maxPlayers: 2, mode: { type: "headquarters", short: false } })),
    ).toBe("INVALID_CONFIG");
  });
  it("SPEC-REG-002 CA-3: rechaza Cuartel General con 2 jugadores reales", () => {
    expect(validateConfig(configBase({ mode: { type: "headquarters", short: true } }), 2)).toBe(
      "INVALID_CONFIG",
    );
  });
  it("SPEC-REG-002 CA-3: rechaza turn-limit con rondas no enteras o menores que 1", () => {
    expect(validateConfig(configBase({ mode: { type: "turn-limit", rounds: 2.5 } }))).toBe(
      "INVALID_CONFIG",
    );
    expect(validateConfig(configBase({ mode: { type: "turn-limit", rounds: 0 } }))).toBe(
      "INVALID_CONFIG",
    );
    expect(validateConfig(configBase({ mode: { type: "turn-limit", rounds: 5 } }))).toBeNull();
  });
  it("SPEC-REG-002 CA-3: rechaza turnTimerSeconds no nulo que no sea entero positivo", () => {
    for (const t of [0, -5, 1.5, Number.NaN]) {
      expect(validateConfig(configBase({ turnTimerSeconds: t }))).toBe("INVALID_CONFIG");
    }
    expect(validateConfig(configBase({ turnTimerSeconds: null }))).toBeNull();
  });
  it("SPEC-REG-002 CA-3: rechaza menos de 2 o más de maxPlayers jugadores reales", () => {
    expect(validateConfig(configBase(), 1)).toBe("INVALID_CONFIG");
    expect(validateConfig(configBase({ maxPlayers: 3 }), 4)).toBe("INVALID_CONFIG");
  });
  it("rechaza basura sin lanzar", () => {
    expect(validateConfig(configBase({ mode: { type: "otro" } as never }))).toBe("INVALID_CONFIG");
    expect(validateConfig(configBase({ initialPlacement: "x" as never }))).toBe("INVALID_CONFIG");
    expect(validateConfig(null as never)).toBe("INVALID_CONFIG");
  });
});

describe("lobby", () => {
  it("SET_READY marca al jugador como listo", () => {
    const r = aplicarOk(lobby(), "b", { type: "SET_READY", ready: true }, rngFijo([]));
    expect(r.state.players.b?.ready).toBe(true);
  });

  it("PICK_COLOR cambia el color y rechaza uno ocupado con COLOR_TAKEN", () => {
    const r = aplicarOk(lobby(), "b", { type: "PICK_COLOR", color: "orange" }, rngFijo([]));
    expect(r.state.players.b?.color).toBe("orange");
    expect(error(lobby(), "b", { type: "PICK_COLOR", color: "red" })).toBe("COLOR_TAKEN");
  });

  it("UPDATE_CONFIG de una opción de preset convierte el preset en custom", () => {
    const r = aplicarOk(
      lobby(),
      "a",
      { type: "UPDATE_CONFIG", config: { turnTimerSeconds: 60 } },
      rngFijo([]),
    );
    expect(r.state.config.turnTimerSeconds).toBe(60);
    expect(r.state.config.preset).toBe("custom");
  });

  it("UPDATE_CONFIG con preset aplica el preset", () => {
    const r = aplicarOk(
      lobby(),
      "a",
      { type: "UPDATE_CONFIG", config: { preset: "official-2016" } },
      rngFijo([]),
    );
    expect(r.state.config).toEqual(applyPreset(configBase(), "official-2016"));
  });

  it("cambiar el modo con official-2016 recalcula el reparto y mantiene el preset", () => {
    const s = lobby(applyPreset(configBase(), "official-2016"));
    const r = aplicarOk(
      s,
      "a",
      { type: "UPDATE_CONFIG", config: { mode: { type: "secret-missions" } } },
      rngFijo([]),
    );
    expect(r.state.config.preset).toBe("official-2016");
    expect(r.state.config.territoryDistribution).toBe("random");
  });

  it("UPDATE_CONFIG de un no anfitrión → NOT_HOST", () => {
    expect(error(lobby(), "b", { type: "UPDATE_CONFIG", config: { showOdds: false } })).toBe(
      "NOT_HOST",
    );
  });

  it("UPDATE_CONFIG inválido → INVALID_CONFIG", () => {
    expect(error(lobby(), "a", { type: "UPDATE_CONFIG", config: { mapId: "atlantida" } })).toBe(
      "INVALID_CONFIG",
    );
  });

  it("UPDATE_CONFIG que cambia el mapa rehace los territorios", () => {
    const r = aplicarOk(
      lobby(),
      "a",
      { type: "UPDATE_CONFIG", config: { mapId: "mundo" } },
      rngFijo([]),
    );
    expect(Object.keys(r.state.territories)).toHaveLength(45);
  });

  it("SPEC-REG-002 CA-2: UPDATE_CONFIG fuera de LOBBY → WRONG_PHASE", () => {
    const s = estadoEnTurno({ duenos: {} });
    expect(error(s, "p1", { type: "UPDATE_CONFIG", config: { showOdds: false } })).toBe(
      "WRONG_PHASE",
    );
  });

  it("START_GAME sin todos listos → PLAYERS_NOT_READY", () => {
    expect(error(lobby(), "a", { type: "START_GAME" })).toBe("PLAYERS_NOT_READY");
  });

  it("START_GAME de un no anfitrión → NOT_HOST", () => {
    expect(error(lobbyListo(), "b", { type: "START_GAME" })).toBe("NOT_HOST");
  });

  it("START_GAME con 2 jugadores y Cuartel General → INVALID_CONFIG", () => {
    const s = lobbyListo(
      configBase({ mode: { type: "headquarters", short: false } }),
      TRES.slice(0, 2),
    );
    expect(error(s, "a", { type: "START_GAME" })).toBe("INVALID_CONFIG");
  });

  it("START_GAME arma orden de turno y mazo completo, y pasa a la preparación", () => {
    const rng = createRng(7);
    const r = aplicarOk(lobbyListo(), "a", { type: "START_GAME" }, rng);
    expect(r.state.status).toBe("SETUP_PLACE");
    expect([...r.state.turnOrder].sort()).toEqual(["a", "b", "c"]);
    expect(r.events[0]).toEqual({ type: "GAME_STARTED", turnOrder: r.state.turnOrder });
    expect(r.state.deck).toHaveLength(20);
    const ids = r.state.deck.map((c) => c.id);
    expect(new Set(ids).size).toBe(20);
    expect(ids).toContain("comodin-1");
    expect(ids).toContain("comodin-2");
    expect(r.state.deck.find((c) => c.id === "c-n2")).toEqual({
      id: "c-n2",
      territory: "n2",
      symbol: "cavalry",
    });
    expect(r.state.deck.find((c) => c.id === "comodin-1")).toEqual({
      id: "comodin-1",
      territory: null,
      symbol: "wild",
    });
    expect(r.state.rngState).toEqual(rng.getState());
  });

  it("START_GAME es determinista con la misma semilla", () => {
    const a = aplicarOk(lobbyListo(), "a", { type: "START_GAME" }, createRng(9));
    const b = aplicarOk(lobbyListo(), "a", { type: "START_GAME" }, createRng(9));
    expect(a.state).toEqual(b.state);
  });

  it("START_GAME fuera de LOBBY → WRONG_PHASE", () => {
    expect(error(estadoEnTurno({ duenos: {} }), "p1", { type: "START_GAME" })).toBe("WRONG_PHASE");
  });
});

describe("despachador", () => {
  it("un jugador desconocido → INVALID_ACTION", () => {
    expect(error(lobby(), "zz", { type: "SET_READY", ready: true })).toBe("INVALID_ACTION");
  });

  it("tras GAME_OVER toda acción → INVALID_ACTION", () => {
    const s = { ...estadoEnTurno({ duenos: {} }), status: "GAME_OVER" as const };
    expect(error(s, "p1", { type: "END_PHASE" })).toBe("INVALID_ACTION");
    expect(error(s, "p1", { type: "SET_READY", ready: true })).toBe("INVALID_ACTION");
  });

  it("las acciones aún no implementadas → WRONG_PHASE", () => {
    // CHOOSE_HQ llega con el modo Cuartel General
    expect(error(estadoEnTurno({ duenos: {} }), "p1", { type: "CHOOSE_HQ", territory: "n1" })).toBe(
      "WRONG_PHASE",
    );
  });

  it("acciones basura no lanzan", () => {
    const s = congelar(lobby());
    for (const a of [null, 5, {}, { type: "X" }, { type: "UPDATE_CONFIG", config: null }]) {
      expect(() => applyAction(s, "a", a as never, rngFijo([]))).not.toThrow();
      expect(applyAction(s, "a", a as never, rngFijo([])).ok).toBe(false);
    }
  });

  it("un rechazo no escribe rngState ni toca la entrada congelada", () => {
    const s = congelar(lobby());
    const antes = structuredClone(s);
    const r = applyAction(s, "a", { type: "START_GAME" }, createRng(3));
    expect(r.ok).toBe(false);
    expect(s).toEqual(antes);
  });
});

describe("toPublicState", () => {
  it("no contiene las claves privadas y calcula cardCount desde las manos", () => {
    const s = estadoEnTurno({ duenos: {}, manos: { p1: ["c-n1", "c-n2"] } });
    const pub = toPublicState(s) as unknown as Record<string, unknown>;
    for (const k of [
      "hands",
      "deck",
      "missions",
      "pendingHqChoices",
      "seed",
      "rngState",
      "setup",
      "pendingAttack",
      "fortifiedThisTurn",
      "tradeRequiredByElimination",
      "lastWinner",
    ]) {
      expect(pub).not.toHaveProperty(k);
    }
    expect(Object.keys(pub).sort()).toEqual(
      [
        "status",
        "config",
        "players",
        "turnOrder",
        "currentPlayer",
        "phase",
        "turn",
        "round",
        "turnDeadline",
        "territories",
        "pendingConquestMove",
        "pendingDefense",
        "headquarters",
        "tradesCount",
        "conqueredThisTurn",
        "spectators",
      ].sort(),
    );
    const pubTipado = toPublicState(s);
    expect(pubTipado.players.p1?.cardCount).toBe(2);
    expect(pubTipado.players.p2?.cardCount).toBe(0);
  });
});

describe("consultas", () => {
  const s = estadoEnTurno({
    jugadores: 2,
    duenos: {
      n1: "p1",
      n2: "p1",
      n3: "p1",
      n4: "p1",
      n5: "p1",
      n6: "p1",
      s1: "p2",
      s2: "p2",
      s3: "neutral",
      s4: "p2",
      s5: "p2",
      s6: "p2",
      e1: "p1",
      e2: "p2",
      e3: "p1",
      e4: "p2",
      e5: "p1",
      e6: "p2",
    },
    ejercitos: { n1: 4, s1: 3 },
  });
  const mapa = mapOf(s);

  it("mapOf devuelve el mapa de la configuración", () => {
    expect(mapa.id).toBe("prueba");
  });
  it("ownedBy y controlsContinent", () => {
    expect(ownedBy(s, "p1")).toHaveLength(9);
    expect(controlsContinent(s, "p1", "norte")).toBe(true);
    expect(controlsContinent(s, "p2", "sur")).toBe(false);
  });
  it("activePlayers excluye eliminados en orden de turno", () => {
    const e = { ...s, players: { ...s.players, p1: { ...s.players.p1!, eliminated: true } } };
    expect(activePlayers(s)).toEqual(["p1", "p2"]);
    expect(activePlayers(e)).toEqual(["p2"]);
  });
  it("isAdjacent, threat y connectedOwned son coherentes con el mapa", () => {
    for (const [a, b] of mapa.adjacency) {
      expect(isAdjacent(s, a, b)).toBe(true);
      expect(isAdjacent(s, b, a)).toBe(true);
    }
    for (const t of mapa.territories) {
      const dueno = s.territories[t.id]!.owner;
      const esperado = mapa.adjacency
        .filter(([a, b]) => a === t.id || b === t.id)
        .map(([a, b]) => (a === t.id ? b : a))
        .filter((v) => s.territories[v]!.owner !== dueno)
        .reduce((acc, v) => acc + s.territories[v]!.armies, 0);
      expect(threat(s, t.id)).toBe(esperado);
    }
    const conectados = connectedOwned(s, "n1");
    expect(conectados.has("n1")).toBe(true);
    for (const t of conectados) expect(s.territories[t]!.owner).toBe("p1");
    for (const t of ["n2", "n3", "n4", "n5", "n6"]) expect(conectados.has(t)).toBe(true);
  });
});

describe("ola final de arreglos (Fase 0)", () => {
  it("toPublicState: las claves de cada jugador son exactamente las públicas (un campo privado nuevo no se filtra)", () => {
    const s = estadoEnTurno({ duenos: {}, manos: { p1: ["c-n1"] } });
    const conPrivado = {
      ...s,
      players: {
        ...s.players,
        p1: { ...(s.players.p1 as GameState["players"][string]), secreto: "x" },
      },
    } as GameState;
    const pub = toPublicState(conPrivado);
    for (const j of Object.values(pub.players)) {
      expect(Object.keys(j).sort()).toEqual(
        [
          "armiesToPlace",
          "cardCount",
          "color",
          "connection",
          "eliminated",
          "isBot",
          "isHost",
          "name",
          "ready",
        ].sort(),
      );
    }
    expect(pub.players.p1?.cardCount).toBe(1);
  });

  it("SPEC-ARQ-002: un UPDATE_CONFIG aceptado reinicia ready de todos los jugadores", () => {
    const s = lobbyListo();
    expect(s.players.b?.ready).toBe(true);
    const r = aplicarOk(
      s,
      "a",
      { type: "UPDATE_CONFIG", config: { allowSpectators: false } },
      rngFijo([]),
    );
    expect(Object.values(r.state.players).map((p) => p.ready)).toEqual([false, false, false]);
    const inicio = applyAction(r.state, "a", { type: "START_GAME" }, createRng(1));
    expect(inicio).toEqual({ ok: false, error: "PLAYERS_NOT_READY" });
  });

  it("UPDATE_CONFIG rechaza un maxPlayers menor que los jugadores ya en la sala", () => {
    const s = lobby(configBase({ maxPlayers: 4 }));
    const r = applyAction(
      congelar(s),
      "a",
      { type: "UPDATE_CONFIG", config: { maxPlayers: 2 } },
      createRng(1),
    );
    expect(r).toEqual({ ok: false, error: "INVALID_CONFIG" });
    const tres = applyAction(
      s,
      "a",
      { type: "UPDATE_CONFIG", config: { maxPlayers: 3 } },
      createRng(1),
    );
    expect(tres.ok).toBe(true);
  });

  it("SPEC-REG-001 §7: turnTimerSeconds admite hasta 3600 (3601 → INVALID_CONFIG)", () => {
    expect(validateConfig(configBase({ turnTimerSeconds: 3600 }))).toBeNull();
    expect(validateConfig(configBase({ turnTimerSeconds: 3601 }))).toBe("INVALID_CONFIG");
    const s = lobby();
    const r = applyAction(
      s,
      "a",
      { type: "UPDATE_CONFIG", config: { turnTimerSeconds: 1e9 } },
      createRng(1),
    );
    expect(r).toEqual({ ok: false, error: "INVALID_CONFIG" });
  });

  it("SPEC-REG-003 §5: turn-limit admite hasta 500 rondas (501 → INVALID_CONFIG)", () => {
    const rondas = (rounds: number) => configBase({ mode: { type: "turn-limit", rounds } });
    expect(validateConfig(rondas(500))).toBeNull();
    expect(validateConfig(rondas(501))).toBe("INVALID_CONFIG");
    expect(validateConfig(rondas(1e12))).toBe("INVALID_CONFIG");
  });

  it('createGame valida los ids de jugador: únicos, no vacíos, formato seguro y distintos de "neutral"', () => {
    const con = (ids: string[]) => () =>
      createGame(
        configBase(),
        ids.map((id) => ({ id, name: id })),
        1,
      );
    expect(con(["__proto__", "b"])).toThrow(RangeError);
    expect(con(["a", "a"])).toThrow(RangeError);
    expect(con(["a", "neutral"])).toThrow(RangeError);
    expect(con(["a", ""])).toThrow(RangeError);
    expect(con(["a", "b c"])).toThrow(RangeError);
    expect(con(["a", "x".repeat(33)])).toThrow(RangeError);
    expect(con(["a", "constructor"])).not.toThrow(); // formato válido; se guarda como clave propia
    expect(con(["A_1", "b-2", "x".repeat(32)])).not.toThrow();
  });
});
