// Pruebas de la asistencia al jugador (SPEC-UX-003): probabilidades exactas de batalla,
// sugerencias (`suggest*`), acciones válidas y tiempo agotado (SPEC-REG-001 §7).
import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameEvent, GameState, PlayerId, TerritoryId } from "../src/index";
import {
  applyTimeout,
  attackOdds,
  suggestAttackDice,
  suggestBonusTerritory,
  suggestConquestMove,
  suggestDraftTerritory,
  suggestFortifyCount,
  suggestHq,
  suggestReinforcements,
  suggestTrade,
  validActions,
} from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { resolveBattle } from "../src/engine/ataque";
import { isValidSet } from "../src/engine/refuerzo";
import { ownedBy } from "../src/engine/consultas";
import { createGame } from "../src/engine/partida";
import { rollOdds } from "../src/engine/probabilidades";
import { createRng } from "../src/engine/rng";
import { aplicarOk, configBase, congelar, estadoEnTurno, rngFijo, rngProhibido } from "./ayudantes";

type Dueno = PlayerId | "neutral";

const TODOS: TerritoryId[] = [
  ...["n1", "n2", "n3", "n4", "n5", "n6"],
  ...["s1", "s2", "s3", "s4", "s5", "s6"],
  ...["e1", "e2", "e3", "e4", "e5", "e6"],
];

/** Todos los territorios del mapa de prueba de `base`, salvo los de `cambios`. */
function duenos(base: Dueno, cambios: Record<TerritoryId, Dueno> = {}): Record<TerritoryId, Dueno> {
  return Object.fromEntries(TODOS.map((t) => [t, cambios[t] ?? base]));
}

/** Copia del estado con campos cambiados. */
function con(s: GameState, cambios: Partial<GameState>): GameState {
  return { ...structuredClone(s), ...cambios };
}

/** Copia del estado con `armiesToPlace` de `p` cambiado. */
function conPendientes(s: GameState, p: PlayerId, n: number): GameState {
  const c = structuredClone(s);
  (c.players[p] as { armiesToPlace: number }).armiesToPlace = n;
  return c;
}

/** Crea la partida con `n` jugadores (a, b, c, …), los marca listos y aplica START_GAME. */
function iniciar(n: number, cambios: Partial<GameConfig> = {}, semilla = 7): GameState {
  const jugadores = Array.from({ length: n }, (_, i) => ({
    id: String.fromCharCode(97 + i),
    name: `Jugador ${i + 1}`,
  }));
  let s = createGame(
    configBase({ maxPlayers: n as GameConfig["maxPlayers"], ...cambios }),
    jugadores,
    semilla,
  );
  for (const j of jugadores.slice(1)) {
    s = aplicarOk(s, j.id, { type: "SET_READY", ready: true }, rngFijo([])).state;
  }
  return aplicarOk(s, "a", { type: "START_GAME" }, createRng(semilla)).state;
}

/** Toda acción de `validActions` de cada jugador se acepta y no cambia el estado (congelado). */
function todasAceptadas(state: GameState): void {
  const antes = structuredClone(state);
  congelar(state);
  for (const p of Object.keys(state.players)) {
    for (const a of validActions(state, p)) {
      const r = applyAction(state, p, a, createRng(3), 0);
      expect(r.ok ? null : r.error, `${p}: ${JSON.stringify(a)}`).toBeNull();
    }
  }
  expect(state).toEqual(antes);
}

/** Aplica applyTimeout sobre el estado congelado; falla si se rechaza o si la entrada cambió. */
function timeoutOk(state: GameState, semilla = 5, now = 0) {
  const antes = structuredClone(state);
  congelar(state);
  const r = applyTimeout(state, createRng(semilla), now);
  if (!r.ok) expect.fail(`applyTimeout rechazado con ${r.error}`);
  expect(state).toEqual(antes);
  return r;
}

/** Tras el tiempo agotado, la partida sigue: terminó o alguien tiene una acción aceptada. */
function siguienteAceptada(state: GameState): void {
  if (state.status === "GAME_OVER") return;
  const algun = Object.keys(state.players).find((p) => validActions(state, p).length > 0);
  expect(algun, "nadie tiene acciones válidas").toBeDefined();
  const p = algun as PlayerId;
  const a = validActions(state, p)[0] as Action;
  aplicarOk(state, p, a, createRng(9));
}

function tipos(events: GameEvent[]): string[] {
  return events.map((e) => e.type);
}

// --- Probabilidades ---

describe("attackOdds: probabilidades exactas (SPEC-UX-003 §4)", () => {
  it("SPEC-UX-003 CA-2: attackOdds(3, 1).win = 5865/7776 (tolerancia 1e-9)", () => {
    expect(Math.abs(attackOdds(3, 1).win - 5865 / 7776)).toBeLessThan(1e-9);
  });

  it("attackOdds(2, 1).win = 15/36 y las bajas esperadas cuadran", () => {
    const r = attackOdds(2, 1);
    expect(r.win).toBeCloseTo(15 / 36, 12);
    // Una sola tirada 1 contra 1: el defensor pierde 1 con 15/36 y el atacante con 21/36.
    expect(r.expectedDefenderLosses).toBeCloseTo(15 / 36, 12);
    expect(r.expectedAttackerLosses).toBeCloseTo(21 / 36, 12);
    expect(attackOdds(3, 1).expectedDefenderLosses).toBeCloseTo(5865 / 7776, 12);
  });

  it("probabilidades de una tirada exactas: 3v2, 3v1, 2v2 y 1v1", () => {
    const p = (k: number, m: number, a: number, d: number) =>
      rollOdds(k, m).find((x) => x.attackerLosses === a && x.defenderLosses === d)?.p ?? 0;
    expect(p(3, 2, 0, 2)).toBeCloseTo(2890 / 7776, 12);
    expect(p(3, 2, 1, 1)).toBeCloseTo(2611 / 7776, 12);
    expect(p(3, 2, 2, 0)).toBeCloseTo(2275 / 7776, 12);
    expect(p(3, 1, 0, 1)).toBeCloseTo(855 / 1296, 12);
    expect(p(2, 2, 0, 2)).toBeCloseTo(295 / 1296, 12);
    expect(p(2, 2, 1, 1)).toBeCloseTo(420 / 1296, 12);
    expect(p(2, 2, 2, 0)).toBeCloseTo(581 / 1296, 12);
    expect(p(1, 1, 0, 1)).toBeCloseTo(15 / 36, 12);
    expect(p(2, 1, 0, 1)).toBeCloseTo(125 / 216, 12);
    // La distribución memorizada está congelada.
    expect(Object.isFrozen(rollOdds(3, 2))).toBe(true);
    expect(rollOdds(3, 2).every((x) => Object.isFrozen(x))).toBe(true);
    for (const [k, m] of [
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
      [3, 1],
      [3, 2],
    ] as const) {
      expect(rollOdds(k, m).reduce((s, x) => s + x.p, 0)).toBeCloseTo(1, 12);
    }
  });

  it("attackOdds(4, 2) coincide con 200 000 batallas simuladas con semilla fija (±0,005)", () => {
    const rng = createRng(2026);
    const n = 200_000;
    let ganadas = 0;
    let bajasA = 0;
    let bajasD = 0;
    for (let i = 0; i < n; i++) {
      let a = 4;
      let d = 2;
      while (a >= 2 && d > 0) {
        const da = Array.from({ length: Math.min(3, a - 1) }, () => rng.die());
        const dd = Array.from({ length: Math.min(2, d) }, () => rng.die());
        const r = resolveBattle(da, dd);
        a -= r.attackerLosses;
        d -= r.defenderLosses;
        bajasA += r.attackerLosses;
        bajasD += r.defenderLosses;
      }
      if (d === 0) ganadas++;
    }
    const o = attackOdds(4, 2);
    expect(Math.abs(o.win - ganadas / n)).toBeLessThan(0.005);
    expect(Math.abs(o.expectedAttackerLosses - bajasA / n)).toBeLessThan(0.02);
    expect(Math.abs(o.expectedDefenderLosses - bajasD / n)).toBeLessThan(0.02);
  });

  it("Ruling G: se tira mientras el origen > stopAt; con origen ≤ stopAt o < 2 no se tira", () => {
    // Desde 4 con stopAt 3: una sola tirada de 3 dados contra 1.
    expect(attackOdds(4, 1, 3).win).toBeCloseTo(855 / 1296, 12);
    expect(attackOdds(5, 3, 5)).toEqual({
      win: 0,
      expectedAttackerLosses: 0,
      expectedDefenderLosses: 0,
    });
    expect(attackOdds(1, 1).win).toBe(0);
    expect(attackOdds(3, 0).win).toBe(1);
    // stopAt mayor que el origen o 0: misma semántica, sin colgarse.
    expect(attackOdds(2, 1, 0).win).toBeCloseTo(15 / 36, 12);
    expect(attackOdds(30, 30).win).toBeGreaterThan(0.5);
  });

  it("entradas no enteras o negativas lanzan RangeError y no cuelgan el cálculo", () => {
    for (const [a, d, s] of [
      [Number.NaN, 1, 1],
      [3, -1, 1],
      [2.5, 1, 1],
      [3, 1, Number.POSITIVE_INFINITY],
      [Number.POSITIVE_INFINITY, 1, 1],
      [-3, 1, 1],
    ]) {
      expect(() => attackOdds(a as number, d as number, s as number)).toThrow(RangeError);
    }
  });
});

// --- Sugerencias ---

describe("sugerencias (SPEC-UX-003 §5)", () => {
  const ataque = estadoEnTurno({
    duenos: duenos("p3", { n1: "p1", n2: "p1", n4: "p1", n5: "p2" }),
    ejercitos: { n1: 5, n2: 3, n4: 2, n5: 4 },
    fase: "ATTACK",
  });

  it("dados del atacante: el máximo permitido; null si no puede atacar", () => {
    expect(suggestAttackDice(ataque, "n1")).toBe(3);
    expect(suggestAttackDice(ataque, "n2")).toBe(2);
    expect(suggestAttackDice(ataque, "n4")).toBe(1);
    expect(suggestAttackDice(ataque, "n6")).toBeNull(); // 1 ejército
    expect(suggestAttackDice(ataque, "zz")).toBeNull();
  });

  it("movimiento tras conquista: todos menos 1 sin fronteras enemigas; si no, el máximo menos un tercio del margen", () => {
    expect(suggestConquestMove(ataque)).toBeNull();
    // n2 conquistó n3: n2 aún limita con n5 (p2) → 7 − ⌊(7 − 2) / 3⌋ = 6.
    const conFrontera = con(ataque, {
      territories: {
        ...ataque.territories,
        n2: { owner: "p1", armies: 8 },
        n3: { owner: "p1", armies: 0 },
      },
      pendingConquestMove: { from: "n2", to: "n3", min: 2, max: 7 },
    });
    expect(suggestConquestMove(conFrontera)).toBe(6);
    // n1 conquistó n2 y ya no tiene vecinos ajenos (n2 y n4 son suyos) → todos menos 1.
    const sinFrontera = con(ataque, {
      territories: {
        ...ataque.territories,
        n1: { owner: "p1", armies: 6 },
        n2: { owner: "p1", armies: 0 },
      },
      pendingConquestMove: { from: "n1", to: "n2", min: 3, max: 5 },
    });
    expect(suggestConquestMove(sinFrontera)).toBe(5);
  });

  it("fortificación: todos menos 1; null si no puede mover", () => {
    expect(suggestFortifyCount(ataque, "n1")).toBe(4);
    expect(suggestFortifyCount(ataque, "n6")).toBeNull();
  });

  it("territorio del bono: el más amenazado entre los propios de las cartas; null si ninguno es propio", () => {
    const s = estadoEnTurno({
      duenos: duenos("p3", { n1: "p1", n2: "p1", n5: "p2" }),
      ejercitos: { n5: 6 },
      manos: { p1: ["c-n1", "c-n2", "c-s6"] },
    });
    // n2 limita con n5 (6) y n3 (1): amenaza 7; n1 con n4 (1): amenaza 1.
    expect(suggestBonusTerritory(s, "p1", ["c-n1", "c-n2", "c-s6"])).toBe("n2");
    expect(suggestBonusTerritory(s, "p1", ["c-s6", "c-s5", "c-s4"])).toBeNull();
    expect(suggestBonusTerritory(s, "p1", ["c-zz", "c-n1", "c-n2"])).toBe("n2");
  });

  it("draft: el libre que más acerca a completar un continente; desempate por id; null sin libres", () => {
    const base = estadoEnTurno({ duenos: {} });
    const territories: GameState["territories"] = {};
    for (const t of TODOS) territories[t] = { owner: null, armies: 0 };
    territories.e1 = { owner: "p1", armies: 1 };
    territories.e2 = { owner: "p1", armies: 1 };
    territories.n1 = { owner: "p1", armies: 1 };
    territories.e3 = { owner: "p2", armies: 1 };
    const s = con(base, { status: "SETUP_CLAIM", phase: null, territories });
    // Este: (2 + 1)/6; Norte: (1 + 1)/6 → el primer libre de Este: e4.
    expect(suggestDraftTerritory(s, "p1")).toBe("e4");
    // p3 no tiene nada: todos empatan en 1/6 → el menor id libre.
    expect(suggestDraftTerritory(s, "p3")).toBe("e4");
    expect(suggestDraftTerritory(con(s, { territories: ataque.territories }), "p1")).toBeNull();
  });

  it("cuartel general: más ejércitos, luego menos vecinos ajenos, luego id", () => {
    const s = estadoEnTurno({
      duenos: duenos("p2", { n1: "p1", n3: "p1", n6: "p1", e1: "p1" }),
      ejercitos: { n1: 3, n3: 3, n6: 2, e1: 3 },
    });
    // n1: vecinos n2, n4 (2 ajenos); n3: n2, n6 (propio), e1 (propio) → 1 ajeno; e1: n3, e2, e4 → 2.
    expect(suggestHq(s, "p1")).toBe("n3");
    expect(suggestHq(s, "p9")).toBeNull();
  });

  it("SPEC-UX-003 CA-3: con 5 cartas, suggestTrade devuelve un grupo válido con una carta de territorio propio", () => {
    const s = estadoEnTurno({
      duenos: duenos("p2", { n2: "p1", e6: "p1" }),
      manos: { p1: ["c-n1", "c-n4", "c-s1", "c-n2", "comodin-1"] },
    });
    const g = suggestTrade(s, "p1");
    expect(g).not.toBeNull();
    const ids = g as string[];
    const mano = s.hands.p1 ?? [];
    const cartas = ids.map((id) => mano.find((c) => c.id === id));
    expect(cartas.every((c) => c !== undefined)).toBe(true);
    expect(isValidSet(cartas as NonNullable<(typeof cartas)[number]>[])).toBe(true);
    expect(ids).toContain("c-n2"); // la única carta de territorio propio
    expect(ids).toEqual(["c-n1", "c-n2", "comodin-1"]);
    // Y se acepta como canje.
    aplicarOk(
      s,
      "p1",
      { type: "TRADE_CARDS", cardIds: g as [string, string, string] },
      createRng(1),
    );
  });

  it("suggestTrade prefiere territorio propio, luego menos comodines, luego ids; null sin grupo", () => {
    const mano = ["c-n1", "c-n2", "c-n3", "comodin-1", "c-s1"];
    const conPropio = estadoEnTurno({ duenos: duenos("p2", { n1: "p1" }), manos: { p1: mano } });
    expect(suggestTrade(conPropio, "p1")).toEqual(["c-n1", "c-n2", "c-n3"]);
    // Sin cartas de territorio propio: el grupo sin comodín.
    const sinPropio = estadoEnTurno({ duenos: duenos("p2", { e6: "p1" }), manos: { p1: mano } });
    expect(suggestTrade(sinPropio, "p1")).toEqual(["c-n1", "c-n2", "c-n3"]);
    // Sin grupo sin comodín (2 infanterías + 1 caballería) ni carta propia: el menor por ids.
    const soloComodin = estadoEnTurno({
      duenos: duenos("p2", { s1: "p1" }),
      manos: { p1: ["c-n1", "c-n4", "c-s2", "comodin-1"] },
    });
    // Grupos válidos: n1+n4+comodín, n1+s2+comodín, n4+s2+comodín; ninguno tiene propio → menor id.
    expect(suggestTrade(soloComodin, "p1")).toEqual(["c-n1", "c-n4", "comodin-1"]);
    const sinGrupo = estadoEnTurno({
      duenos: duenos("p2", { s1: "p1" }),
      manos: { p1: ["c-n1", "c-n4", "c-n2", "c-n5"] }, // 2 infanterías y 2 caballerías
    });
    expect(suggestTrade(sinGrupo, "p1")).toBeNull();
    expect(suggestTrade(sinGrupo, "p9")).toBeNull();
  });

  it("refuerzos: uno a uno al fronterizo con mayor amenaza − ejércitos, recalculando", () => {
    const s = conPendientes(
      estadoEnTurno({
        duenos: duenos("p3", { n1: "p1", n2: "p1", n4: "p1", n5: "p2" }),
        ejercitos: { n5: 4 },
      }),
      "p1",
      4,
    );
    // n1 no es fronterizo (n2 y n4 son propios); n2 y n4 empatan (5 − 1) y se alternan.
    expect(suggestReinforcements(s, "p1")).toEqual([
      { territory: "n2", count: 2 },
      { territory: "n4", count: 2 },
    ]);
    let r = s;
    for (const x of suggestReinforcements(s, "p1")) {
      r = aplicarOk(r, "p1", { type: "PLACE", ...x }, rngProhibido()).state;
    }
    expect(r.players.p1?.armiesToPlace).toBe(0);
    expect(suggestReinforcements(r, "p1")).toEqual([]);
  });

  it("refuerzos sin territorios fronterizos: cualquier propio (desempate por id)", () => {
    const s = conPendientes(estadoEnTurno({ duenos: duenos("p1") }), "p1", 3);
    expect(suggestReinforcements(s, "p1")).toEqual([
      { territory: "e1", count: 1 },
      { territory: "e2", count: 1 },
      { territory: "e3", count: 1 },
    ]);
  });
});

// --- Acciones válidas ---

describe("validActions (SPEC-UX-003 §2, ADR-0014)", () => {
  it("vacío en LOBBY y GAME_OVER, y para un jugador desconocido", () => {
    const lobby = createGame(configBase({ maxPlayers: 3 }), [{ id: "a", name: "A" }], 1);
    expect(validActions(lobby, "a")).toEqual([]);
    const fin = con(estadoEnTurno({ duenos: {} }), { status: "GAME_OVER" });
    expect(validActions(fin, "p1")).toEqual([]);
    expect(validActions(estadoEnTurno({ duenos: {} }), "p9")).toEqual([]);
  });

  it("SPEC-UX-003 CA-4: sin ataques posibles, no hay ATTACK y sí END_PHASE (y fortificar si se puede)", () => {
    const s = estadoEnTurno({
      duenos: duenos("p2", { n1: "p1", n4: "p1" }),
      fase: "ATTACK",
    });
    const acciones = validActions(s, "p1");
    expect(acciones.some((a) => a.type === "ATTACK" || a.type === "AUTO_ATTACK")).toBe(false);
    expect(acciones).toContainEqual({ type: "END_PHASE" });
    todasAceptadas(s);
  });

  it("ataque: cada par válido × cada número de dados, AUTO_ATTACK stopAt 1 y fortificar con 1 y el máximo", () => {
    const s = estadoEnTurno({
      duenos: duenos("p2", { n1: "p1", n4: "p1" }),
      ejercitos: { n1: 3 },
      fase: "ATTACK",
    });
    const acciones = validActions(s, "p1");
    expect(acciones.filter((a) => a.type === "ATTACK")).toEqual([
      { type: "ATTACK", from: "n1", to: "n2", dice: 1 },
      { type: "ATTACK", from: "n1", to: "n2", dice: 2 },
    ]);
    expect(acciones).toContainEqual({ type: "AUTO_ATTACK", from: "n1", to: "n2", stopAt: 1 });
    expect(acciones.filter((a) => a.type === "FORTIFY")).toEqual([
      { type: "FORTIFY", from: "n1", to: "n4", count: 1 },
      { type: "FORTIFY", from: "n1", to: "n4", count: 2 },
    ]);
    todasAceptadas(s);
    const sinAuto = con(s, { config: { ...s.config, allowAutoAttack: false } });
    expect(validActions(sinAuto, "p1").some((a) => a.type === "AUTO_ATTACK")).toBe(false);
    todasAceptadas(sinAuto);
  });

  it("refuerzo: PLACE con 1 y con todo lo pendiente por territorio propio; canjes opcionales; sin END_PHASE", () => {
    const s = conPendientes(
      estadoEnTurno({
        duenos: duenos("p2", { n1: "p1", n4: "p1" }),
        manos: { p1: ["c-n1", "c-n2", "c-n3"] },
      }),
      "p1",
      3,
    );
    const acciones = validActions(s, "p1");
    expect(acciones).toEqual([
      { type: "TRADE_CARDS", cardIds: ["c-n1", "c-n2", "c-n3"] },
      { type: "PLACE", territory: "n1", count: 1 },
      { type: "PLACE", territory: "n1", count: 3 },
      { type: "PLACE", territory: "n4", count: 1 },
      { type: "PLACE", territory: "n4", count: 3 },
    ]);
    todasAceptadas(s);
    expect(validActions(s, "p2")).toEqual([]);
  });

  it("canje obligatorio: solo TRADE_CARDS", () => {
    const s = conPendientes(
      estadoEnTurno({
        duenos: duenos("p2", { n1: "p1" }),
        manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"] },
      }),
      "p1",
      3,
    );
    const acciones = validActions(s, "p1");
    expect(acciones.length).toBeGreaterThan(0);
    expect(acciones.every((a) => a.type === "TRADE_CARDS")).toBe(true);
    todasAceptadas(s);
  });

  it("conquista pendiente: solo MOVE_AFTER_CONQUEST con el mínimo y el máximo", () => {
    const s = con(
      estadoEnTurno({
        duenos: duenos("p2", { n1: "p1", n2: "p1" }),
        ejercitos: { n1: 6, n2: 0 },
        fase: "ATTACK",
      }),
      { pendingConquestMove: { from: "n1", to: "n2", min: 2, max: 5 }, conqueredThisTurn: true },
    );
    expect(validActions(s, "p1")).toEqual([
      { type: "MOVE_AFTER_CONQUEST", count: 2 },
      { type: "MOVE_AFTER_CONQUEST", count: 5 },
    ]);
    todasAceptadas(s);
  });

  it("defensa pendiente: solo DEFEND para el defensor; el atacante no tiene acciones", () => {
    const base = estadoEnTurno({
      duenos: duenos("p3", { n1: "p1", n2: "p2" }),
      ejercitos: { n1: 4, n2: 3 },
      fase: "ATTACK",
      config: { defenderDice: "defender-chooses" },
    });
    const s = aplicarOk(
      base,
      "p1",
      { type: "ATTACK", from: "n1", to: "n2", dice: 3 },
      rngProhibido(),
    ).state;
    expect(validActions(s, "p2")).toEqual([
      { type: "DEFEND", dice: 1 },
      { type: "DEFEND", dice: 2 },
    ]);
    expect(validActions(s, "p1")).toEqual([]);
    expect(validActions(s, "p3")).toEqual([]);
    todasAceptadas(s);
  });

  it("preparación: draft, uno por uno (2 jugadores con count 2 y neutral), simultánea y cuartel", () => {
    const draft = iniciar(3, { territoryDistribution: "draft", initialPlacement: "one-by-one" });
    const actual = draft.currentPlayer as PlayerId;
    expect(validActions(draft, actual)).toHaveLength(18);
    expect(validActions(draft, actual).every((a) => a.type === "CLAIM")).toBe(true);
    todasAceptadas(draft);

    const dos = iniciar(2, { initialPlacement: "one-by-one" });
    const p = dos.currentPlayer as PlayerId;
    const acciones = validActions(dos, p);
    expect(acciones).toContainEqual({
      type: "PLACE",
      territory: ownedBy(dos, p)[0],
      count: dos.players[p]?.armiesToPlace,
    });
    expect(acciones.some((a) => a.type === "PLACE_NEUTRAL")).toBe(true);
    todasAceptadas(dos);

    const sim = iniciar(2);
    for (const q of sim.turnOrder) {
      expect(validActions(sim, q).some((a) => a.type === "PLACE_NEUTRAL")).toBe(true);
      expect(validActions(sim, q).some((a) => a.type === "CONFIRM_PLACEMENT")).toBe(false);
    }
    todasAceptadas(sim);

    const hq = con(
      estadoEnTurno({
        jugadores: 3,
        duenos: {},
        config: { mode: { type: "headquarters", short: false } },
      }),
      { status: "SETUP_HQ", currentPlayer: null, phase: null, turn: 0 },
    );
    expect(validActions(hq, "p1")).toEqual(
      ownedBy(hq, "p1").map((t) => ({ type: "CHOOSE_HQ", territory: t })),
    );
    todasAceptadas(hq);
    const elegido = aplicarOk(
      hq,
      "p1",
      { type: "CHOOSE_HQ", territory: "n1" },
      rngProhibido(),
    ).state;
    expect(validActions(elegido, "p1")).toEqual([]);
  });

  it("simultánea: sin nada pendiente, solo CONFIRM_PLACEMENT", () => {
    const sim = iniciar(3);
    const p = sim.turnOrder[0] as PlayerId;
    const pendiente = sim.players[p]?.armiesToPlace ?? 0;
    const t = ownedBy(sim, p)[0] as TerritoryId;
    const s = aplicarOk(
      sim,
      p,
      { type: "PLACE", territory: t, count: pendiente },
      rngProhibido(),
    ).state;
    expect(validActions(s, p)).toEqual([{ type: "CONFIRM_PLACEMENT" }]);
    todasAceptadas(s);
  });
});

// --- Tiempo agotado ---

describe("applyTimeout (SPEC-REG-001 §7, Rulings H e I)", () => {
  it("estado incoherente (ejércitos por colocar sin territorios) → lanza en vez de colgarse", () => {
    const s = conPendientes(estadoEnTurno({ duenos: duenos("p2", { n1: "p3" }) }), "p1", 3);
    expect(() => applyTimeout(s, createRng(1), 0)).toThrow(/ningún territorio/);
  });

  it("LOBBY → WRONG_PHASE; GAME_OVER → INVALID_ACTION; sin consumir azar", () => {
    const lobby = createGame(configBase({ maxPlayers: 3 }), [{ id: "a", name: "A" }], 1);
    expect(applyTimeout(congelar(lobby), rngProhibido(), 0)).toEqual({
      ok: false,
      error: "WRONG_PHASE",
    });
    const fin = con(estadoEnTurno({ duenos: {} }), { status: "GAME_OVER" });
    expect(applyTimeout(congelar(fin), rngProhibido(), 0)).toEqual({
      ok: false,
      error: "INVALID_ACTION",
    });
  });

  it("SPEC-REG-001 CA-14: al agotarse el tiempo con refuerzos pendientes, todos quedan colocados en territorios propios", () => {
    const s = conPendientes(
      estadoEnTurno({ duenos: duenos("p3", { n1: "p1", n2: "p1", n4: "p1", n5: "p2" }) }),
      "p1",
      7,
    );
    const propiosAntes = ownedBy(s, "p1");
    const r = timeoutOk(s, 5, 1000);
    expect(r.events[0]).toEqual({ type: "TURN_TIMED_OUT", player: "p1", phase: "REINFORCE" });
    const colocados = r.events.filter(
      (e): e is Extract<GameEvent, { type: "ARMIES_PLACED" }> => e.type === "ARMIES_PLACED",
    );
    expect(colocados.reduce((n, e) => n + e.count, 0)).toBe(7);
    for (const e of colocados) {
      expect(e.player).toBe("p1");
      expect(propiosAntes).toContain(e.territory);
    }
    expect(r.state.players.p1?.armiesToPlace).toBe(0);
    // Terminó el turno: refuerzo → ataque → fortificación → siguiente jugador.
    expect(r.state.currentPlayer).toBe("p2");
    expect(r.state.phase).toBe("REINFORCE");
    expect(r.state.turnDeadline).toBe(1000 + 120_000);
    siguienteAceptada(r.state);
  });

  it("si una colocación sintetizada cumple una misión, se detiene en GAME_OVER (regresión)", () => {
    const base = conPendientes(
      estadoEnTurno({
        duenos: duenos("p3", { n1: "p1", n2: "p1", n4: "p1", n5: "p2" }),
        ejercitos: { n5: 4 },
        config: { mode: { type: "secret-missions" } },
      }),
      "p1",
      4,
    );
    const misiones: GameState["missions"] = {
      p1: { id: "fortificar-1", type: "occupy-fortified", count: 1, minArmies: 3 },
      p2: { id: "ocupar-18", type: "occupy-territories", count: 18 },
      p3: { id: "ocupar-18b", type: "occupy-territories", count: 18 },
    };
    // El reparto sugerido es n2 ×2 y n4 ×2: la primera colocación ya deja n2 con 3.
    const r = timeoutOk(con(base, { missions: misiones }));
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.lastWinner).toEqual({ winner: "p1", reason: "mission" });
    expect(tipos(r.events).filter((t) => t === "ARMIES_PLACED")).toHaveLength(1);
  });

  it("canje obligatorio: canjea con suggestTrade, coloca y termina el turno", () => {
    const s = conPendientes(
      estadoEnTurno({
        duenos: duenos("p2", { n1: "p1", n2: "p1" }),
        manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"] },
      }),
      "p1",
      3,
    );
    const r = timeoutOk(s);
    const canje = r.events.find((e) => e.type === "CARDS_TRADED");
    expect(canje).toBeDefined();
    expect(r.state.hands.p1).toHaveLength(2);
    expect(r.privateEvents.some((e) => e.event.type === "HAND_UPDATED")).toBe(true);
    expect(r.state.currentPlayer).toBe("p2");
    siguienteAceptada(r.state);
  });

  it("conquista pendiente: mueve el mínimo, roba la carta del turno y termina el turno", () => {
    const s = con(
      estadoEnTurno({
        duenos: duenos("p2", { n1: "p1", n2: "p1" }),
        ejercitos: { n1: 6, n2: 0 },
        fase: "ATTACK",
      }),
      { pendingConquestMove: { from: "n1", to: "n2", min: 2, max: 5 }, conqueredThisTurn: true },
    );
    const r = timeoutOk(s);
    expect(r.events).toContainEqual({
      type: "ARMIES_MOVED",
      from: "n1",
      to: "n2",
      count: 2,
      reason: "conquest",
    });
    expect(r.events).toContainEqual({ type: "CARD_AWARDED", player: "p1" });
    expect(r.state.currentPlayer).toBe("p2");
    siguienteAceptada(r.state);
  });

  it("ataque → fortificación → fin del turno; fortificación → fin del turno", () => {
    const base = estadoEnTurno({ duenos: duenos("p2", { n1: "p1" }), ejercitos: { n1: 4 } });
    for (const fase of ["ATTACK", "FORTIFY"] as const) {
      const r = timeoutOk(con(base, { phase: fase }));
      expect(r.events[0]).toEqual({ type: "TURN_TIMED_OUT", player: "p1", phase: fase });
      expect(r.state.currentPlayer).toBe("p2");
      expect(r.state.territories.n1?.armies).toBe(4); // no fortifica
      siguienteAceptada(r.state);
    }
  });

  it("canje obligatorio por eliminación en ATTACK: canjea, coloca y termina", () => {
    const s = con(
      estadoEnTurno({
        duenos: duenos("p2", { n1: "p1", n2: "p1" }),
        manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5", "c-n6"] },
        fase: "ATTACK",
      }),
      { tradeRequiredByElimination: true },
    );
    const r = timeoutOk(s);
    expect(r.events.filter((e) => e.type === "CARDS_TRADED")).toHaveLength(1);
    expect(r.state.players.p1?.armiesToPlace).toBe(0);
    expect(r.state.currentPlayer).toBe("p2");
    siguienteAceptada(r.state);
  });

  it("defensa pendiente: solo DEFEND con el máximo, en nombre del defensor", () => {
    const base = estadoEnTurno({
      duenos: duenos("p3", { n1: "p1", n2: "p2" }),
      ejercitos: { n1: 4, n2: 3 },
      fase: "ATTACK",
      config: { defenderDice: "defender-chooses" },
    });
    const s = aplicarOk(
      base,
      "p1",
      { type: "ATTACK", from: "n1", to: "n2", dice: 3 },
      rngProhibido(),
    ).state;
    const r = timeoutOk(s);
    expect(r.events[0]).toEqual({ type: "TURN_TIMED_OUT", player: "p2", phase: "ATTACK" });
    const batalla = r.events.find((e) => e.type === "BATTLE_RESOLVED");
    expect(batalla).toMatchObject({ type: "BATTLE_RESOLVED" });
    if (batalla?.type === "BATTLE_RESOLVED") expect(batalla.defenderDice).toHaveLength(2);
    expect(r.state.pendingDefense).toBeNull();
    expect(r.state.currentPlayer).toBe("p1");
    expect(r.state.phase).toBe("ATTACK");
    siguienteAceptada(r.state);
  });

  it("límite de rondas: el tiempo agotado del último turno de la ronda termina la partida", () => {
    const s = estadoEnTurno({
      duenos: {},
      actual: "p3",
      fase: "FORTIFY",
      config: { mode: { type: "turn-limit", rounds: 1 } },
    });
    const r = timeoutOk(s);
    expect(r.state.status).toBe("GAME_OVER");
    expect(tipos(r.events).at(-1)).toBe("GAME_OVER");
  });

  it("draft: CLAIM con suggestDraftTerritory para el jugador en turno", () => {
    const s = iniciar(3, { territoryDistribution: "draft", initialPlacement: "one-by-one" });
    const p = s.currentPlayer as PlayerId;
    const sugerido = suggestDraftTerritory(s, p) as TerritoryId;
    const r = timeoutOk(s);
    expect(r.events[0]).toEqual({ type: "TURN_TIMED_OUT", player: p, phase: null });
    expect(r.state.territories[sugerido]?.owner).toBe(p);
    expect(r.state.currentPlayer).not.toBe(p);
    siguienteAceptada(r.state);
  });

  it("uno por uno con 3 jugadores: coloca todo lo suyo y pasa el turno", () => {
    const s = iniciar(3, { initialPlacement: "one-by-one" });
    const p = s.currentPlayer as PlayerId;
    const r = timeoutOk(s);
    expect(r.events[0]).toEqual({ type: "TURN_TIMED_OUT", player: p, phase: null });
    const colocados = r.events.filter(
      (e): e is Extract<GameEvent, { type: "ARMIES_PLACED" }> => e.type === "ARMIES_PLACED",
    );
    expect(colocados.reduce((n, e) => n + e.count, 0)).toBe(s.players[p]?.armiesToPlace);
    expect(r.state.currentPlayer).not.toBe(p);
    siguienteAceptada(r.state);
  });

  it("uno por uno con 2 jugadores: completa su turno con todos sus propios y sus neutrales", () => {
    const s = iniciar(2, { initialPlacement: "one-by-one" });
    const p = s.currentPlayer as PlayerId;
    const r = timeoutOk(s);
    const colocados = r.events.filter(
      (e): e is Extract<GameEvent, { type: "ARMIES_PLACED" }> => e.type === "ARMIES_PLACED",
    );
    expect(colocados.filter((e) => e.player === p).reduce((n, e) => n + e.count, 0)).toBe(
      s.players[p]?.armiesToPlace,
    );
    expect(colocados.filter((e) => e.player === "neutral")).toHaveLength(
      s.setup?.neutralShare[p] as number,
    );
    expect(r.state.currentPlayer).not.toBe(p);
    siguienteAceptada(r.state);
  });

  it("simultánea: coloca lo pendiente (propios y neutrales) de los no confirmados, confirma y revela", () => {
    const s0 = iniciar(2);
    // El primero ya confirmó por su cuenta; el segundo no hizo nada.
    const [p, q] = s0.turnOrder as [PlayerId, PlayerId];
    let s = s0;
    const pendiente = s.players[p]?.armiesToPlace ?? 0;
    s = aplicarOk(
      s,
      p,
      { type: "PLACE", territory: ownedBy(s, p)[0] as string, count: pendiente },
      rngProhibido(),
    ).state;
    for (let i = 0; i < (s.setup?.neutralShare[p] ?? 0); i++) {
      s = aplicarOk(
        s,
        p,
        { type: "PLACE_NEUTRAL", territory: ownedBy(s, "neutral")[0] as string },
        rngProhibido(),
      ).state;
    }
    s = aplicarOk(s, p, { type: "CONFIRM_PLACEMENT" }, rngProhibido()).state;
    const r = timeoutOk(s);
    expect(r.events.filter((e) => e.type === "TURN_TIMED_OUT")).toEqual([
      { type: "TURN_TIMED_OUT", player: q, phase: null },
    ]);
    expect(r.state.status).toBe("IN_TURN");
    expect(r.state.setup).toBeNull();
    // Con 2 jugadores en `prueba` cada uno (y el neutral) termina con 15 ejércitos en el tablero.
    const total = (d: Dueno) =>
      ownedBy(r.state, d).reduce((n, t) => n + (r.state.territories[t]?.armies ?? 0), 0);
    expect(r.state.currentPlayer).toBe(p);
    expect(total(q)).toBe(15);
    expect(total("neutral")).toBe(15);
    siguienteAceptada(r.state);

    // Con 3 jugadores sin confirmar: un TURN_TIMED_OUT por cada uno.
    const tres = iniciar(3);
    const r3 = timeoutOk(tres);
    expect(r3.events.filter((e) => e.type === "TURN_TIMED_OUT")).toHaveLength(3);
    expect(r3.state.status).toBe("IN_TURN");
    siguienteAceptada(r3.state);
  });

  it("cuartel general: CHOOSE_HQ con suggestHq para cada jugador que falte, y empieza el turno 1", () => {
    const hq = con(
      estadoEnTurno({
        jugadores: 3,
        duenos: {},
        config: { mode: { type: "headquarters", short: false } },
      }),
      { status: "SETUP_HQ", currentPlayer: null, phase: null, turn: 0 },
    );
    const s = aplicarOk(hq, "p2", { type: "CHOOSE_HQ", territory: "n2" }, rngProhibido()).state;
    const r = timeoutOk(s);
    expect(r.events.filter((e) => e.type === "TURN_TIMED_OUT")).toEqual([
      { type: "TURN_TIMED_OUT", player: "p1", phase: null },
      { type: "TURN_TIMED_OUT", player: "p3", phase: null },
    ]);
    expect(r.state.headquarters).toEqual({
      p1: suggestHq(hq, "p1"),
      p2: "n2",
      p3: suggestHq(hq, "p3"),
    });
    expect(r.state.status).toBe("IN_TURN");
    siguienteAceptada(r.state);
  });
});
