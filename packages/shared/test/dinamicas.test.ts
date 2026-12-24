// Dinámicas de mapa (ADR-0043): arsenal, puerto y fortaleza.
import { describe, expect, it } from "vitest";
import type { Dinamicas, GameState, TerritoryId } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { validActions } from "../src/engine/acciones-validas";
import { ESPERA_BOMBA_MS, costas, esperaBomba, objetivosBomba } from "../src/engine/dinamicas";
import { isAdjacent } from "../src/engine/consultas";
import { startTurn } from "../src/engine/refuerzo";
import { playGame } from "../src/bots/bot";
import { aplicarOk, configBase, estadoEnTurno, rngFijo } from "./ayudantes";

const TODOS = ["n", "s", "e"].flatMap((z) => [1, 2, 3, 4, 5, 6].map((i) => `${z}${i}`));

/** `p1` tiene `mios`; el resto es de `p2`. */
function estado(
  mios: TerritoryId[],
  din: Partial<Dinamicas> = {},
  ejercitos: Record<TerritoryId, number> = {},
): GameState {
  const duenos = Object.fromEntries(TODOS.map((t) => [t, mios.includes(t) ? "p1" : "p2"]));
  const base = estadoEnTurno({ jugadores: 3, duenos, ejercitos, fase: "ATTACK" });
  return {
    ...base,
    dynamics: {
      arsenal: "n1",
      port: "n4",
      bombs: [],
      resting: [],
      shields: {},
      portTarget: null,
      ...din,
    },
  };
}

describe("arsenal", () => {
  it("un bot espera a que se vea la bomba: antes de tirarla y después (ADR-0046)", () => {
    const s = estado(["n1"], { bombs: ["p1"] }, { n2: 7 });
    expect(esperaBomba({ ...s, phase: "REINFORCE" }, null)).toBe(ESPERA_BOMBA_MS);
    expect(esperaBomba(s, "BOMB")).toBe(ESPERA_BOMBA_MS);
    expect(esperaBomba(s, "ATTACK")).toBe(0);
    expect(esperaBomba({ ...estado(["n1"]), phase: "REINFORCE" }, "PLACE")).toBe(0);
  });

  it("da la bomba al empezar el turno de quien lo tiene, y tras usarla descansa un turno", () => {
    let s = startTurn(estado(["n1"]), "p1", 0).state;
    expect(s.dynamics?.bombs).toEqual(["p1"]);
    s = {
      ...s,
      phase: "ATTACK",
      territories: { ...s.territories, n2: { owner: "p2", armies: 7 } },
    };
    const r = aplicarOk(s, "p1", { type: "BOMB", territory: "n2" }, rngFijo([]));
    expect(r.state.territories["n2"]?.armies).toBe(4);
    expect(r.events).toContainEqual({
      type: "BOMB_DROPPED",
      player: "p1",
      territory: "n2",
      removed: 3,
    });
    const descanso = startTurn(r.state, "p1", 0).state;
    expect(descanso.dynamics?.bombs).toEqual([]);
    expect(startTurn(descanso, "p1", 0).state.dynamics?.bombs).toEqual(["p1"]);
  });

  it("solo alcanza enemigos vecinos con 2 o más ejércitos", () => {
    const s = estado(["n1"], { bombs: ["p1"] }, { n2: 3, e6: 9 });
    expect(objetivosBomba(s, "p1")).toEqual(["n2"]);
    const r = applyAction(s, "p1", { type: "BOMB", territory: "e6" }, rngFijo([]));
    expect(r).toEqual({ ok: false, error: "INVALID_TERRITORY" });
    expect(validActions(s, "p1")).toContainEqual({ type: "BOMB", territory: "n2" });
  });
});

describe("puerto", () => {
  it("desde él se ataca una costa lejana, un solo destino por turno", () => {
    const base = estadoEnTurno({
      mapa: "clasico",
      jugadores: 3,
      duenos: {},
      fase: "ATTACK",
    });
    const [puerto, ...otras] = [...costas(base)].sort() as [string, ...string[]];
    const territories = Object.fromEntries(
      Object.keys(base.territories).map((t) => [
        t,
        { owner: t === puerto ? "p1" : "p2", armies: 10 },
      ]),
    );
    const s: GameState = {
      ...base,
      territories,
      dynamics: {
        arsenal: puerto,
        port: puerto,
        bombs: [],
        resting: [],
        shields: {},
        portTarget: null,
      },
    };
    const [a, b] = otras.filter((t) => !isAdjacent(s, puerto, t)) as [string, string];
    const r = aplicarOk(
      s,
      "p1",
      { type: "ATTACK", from: puerto, to: a, dice: 1 },
      rngFijo([1, 6, 6]),
    );
    expect(r.state.dynamics?.portTarget).toBe(a);
    const otro = applyAction(
      r.state,
      "p1",
      { type: "ATTACK", from: puerto, to: b, dice: 1 },
      rngFijo([]),
    );
    expect(otro).toEqual({ ok: false, error: "NOT_ADJACENT" });
    expect(startTurn(r.state, "p1", 0).state.dynamics?.portTarget).toBeNull();
  });
});

describe("fortaleza", () => {
  const NORTE = ["n1", "n2", "n3", "n4", "n5", "n6"];

  it("exige un continente completo y suma 1 a cada dado defensor hasta su próximo turno", () => {
    const sin = estado(["n1"]);
    expect(applyAction(sin, "p1", { type: "SHIELD", territory: "n1" }, rngFijo([]))).toEqual({
      ok: false,
      error: "INVALID_TERRITORY",
    });
    const s = aplicarOk(
      estado(NORTE),
      "p1",
      { type: "SHIELD", territory: "n2" },
      rngFijo([]),
    ).state;
    expect(s.dynamics?.shields).toEqual({ p1: "n2" });
    // Turno de p2: le ataca n2 desde un vecino suyo; el 5 contra 5 lo gana el blindado (6).
    const turnoP2: GameState = {
      ...s,
      currentPlayer: "p2",
      phase: "ATTACK",
      territories: {
        ...s.territories,
        n1: { owner: "p2", armies: 5 },
        n2: { owner: "p1", armies: 2 },
      },
    };
    const r = aplicarOk(
      turnoP2,
      "p2",
      { type: "ATTACK", from: "n1", to: "n2", dice: 1 },
      rngFijo([5, 5, 2]),
    );
    expect(r.events).toContainEqual(
      expect.objectContaining({ type: "BATTLE_RESOLVED", shielded: true, defenderDice: [6, 3] }),
    );
    expect(startTurn(r.state, "p1", 0).state.dynamics?.shields).toEqual({});
  });
});

describe("partidas enteras de bots con dinámicas", () => {
  it("terminan y se usan la bomba y el blindaje", () => {
    const vistos = new Set<string>();
    for (const [mapId, seed] of [
      ["clasico", 1],
      ["clasico", 2],
      ["europa", 3],
      ["pangea", 4],
    ] as const) {
      const r = playGame(
        configBase({ mapId, maxPlayers: 4, dynamics: true, turnTimerSeconds: null }),
        4,
        seed,
        600,
        { alAplicar: (_s, ev) => ev.forEach((e) => vistos.add(e.type)) },
      );
      expect(r.state.dynamics).toBeDefined();
      expect(r.winner).not.toBeNull();
    }
    expect([...vistos]).toEqual(expect.arrayContaining(["BOMB_DROPPED", "SHIELD_RAISED"]));
  }, 120_000);
});
