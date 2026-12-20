// Pruebas de la fase de ataque: dados, conquista, ataque automático, defensa elegida,
// eliminación de jugadores, fin de la fase y carta del turno (SPEC-REG-001 §5).
import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameState, PlayerId, TerritoryId } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { conquestMinimum, drawTurnCard, resolveBattle } from "../src/engine/ataque";
import { PRESETS } from "../src/engine/partida";
import { aplicarOk, congelar, estadoEnTurno, rngFijo, rngProhibido } from "./ayudantes";

type Dueno = PlayerId | "neutral";

const TODOS: TerritoryId[] = [
  ...["n1", "n2", "n3", "n4", "n5", "n6"],
  ...["s1", "s2", "s3", "s4", "s5", "s6"],
  ...["e1", "e2", "e3", "e4", "e5", "e6"],
];

/** Todos los territorios de `base`, salvo los de `cambios`. */
function duenos(base: Dueno, cambios: Record<TerritoryId, Dueno>): Record<TerritoryId, Dueno> {
  return Object.fromEntries(TODOS.map((t) => [t, cambios[t] ?? base]));
}

/**
 * Estado en fase ATTACK con turno de `p1`. Por defecto 3 jugadores: `p1` tiene n1 y n4,
 * `p2` tiene n2 y n5, `p3` el resto. Adyacencias útiles: n1–n2, n1–n4, n4–n5, n2–n5; n1 y n3 no.
 */
function enAtaque(
  opts: {
    duenos?: Record<TerritoryId, Dueno>;
    ejercitos?: Record<TerritoryId, number>;
    jugadores?: number;
    manos?: Record<PlayerId, string[]>;
    config?: Partial<GameConfig>;
  } = {},
): GameState {
  return estadoEnTurno({
    jugadores: opts.jugadores ?? 3,
    duenos: opts.duenos ?? duenos("p3", { n1: "p1", n4: "p1", n2: "p2", n5: "p2" }),
    ejercitos: opts.ejercitos ?? {},
    manos: opts.manos ?? {},
    config: opts.config ?? {},
    fase: "ATTACK",
  });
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

/** Código de error de una acción rechazada; comprueba que el estado (congelado) no cambia y que no se consume azar. */
function error(state: GameState, p: PlayerId, a: unknown): string | null {
  const antes = structuredClone(state);
  const r = applyAction(congelar(state), p, a as Action, rngProhibido());
  expect(state).toEqual(antes);
  return r.ok ? null : r.error;
}

function atacar(from: TerritoryId, to: TerritoryId, dice: number): Action {
  return { type: "ATTACK", from, to, dice } as Action;
}

function auto(from: TerritoryId, to: TerritoryId, stopAt: number): Action {
  return { type: "AUTO_ATTACK", from, to, stopAt };
}

function mover(count: number): Action {
  return { type: "MOVE_AFTER_CONQUEST", count };
}

describe("resolveBattle", () => {
  it("SPEC-REG-001 CA-2: atacante [6,4,2] contra defensor [5,5] → −1 y −1", () => {
    expect(resolveBattle([6, 4, 2], [5, 5])).toEqual({ attackerLosses: 1, defenderLosses: 1 });
  });

  it("SPEC-REG-001 CA-3: atacante [3] contra defensor [3] → el atacante pierde 1 (empate gana el defensor)", () => {
    expect(resolveBattle([3], [3])).toEqual({ attackerLosses: 1, defenderLosses: 0 });
  });

  it("ordena los dados antes de comparar y compara tantos pares como el bando con menos dados", () => {
    expect(resolveBattle([2, 6, 4], [5, 5])).toEqual({ attackerLosses: 1, defenderLosses: 1 });
    expect(resolveBattle([6], [1, 6])).toEqual({ attackerLosses: 1, defenderLosses: 0 });
    expect(resolveBattle([6, 6, 6], [5, 5])).toEqual({ attackerLosses: 0, defenderLosses: 2 });
    expect(resolveBattle([1, 1, 1], [1, 1])).toEqual({ attackerLosses: 2, defenderLosses: 0 });
  });
});

describe("ATTACK: validación", () => {
  it("SPEC-REG-001 CA-4: no se puede atacar desde 1 ejército (INSUFFICIENT_ARMIES), hacia uno propio (INVALID_TERRITORY) ni a uno no adyacente (NOT_ADJACENT)", () => {
    expect(error(enAtaque({ ejercitos: { n1: 1 } }), "p1", atacar("n1", "n2", 1))).toBe(
      "INSUFFICIENT_ARMIES",
    );
    const s = enAtaque({ ejercitos: { n1: 4 } });
    expect(error(s, "p1", atacar("n1", "n4", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", atacar("n1", "n3", 1))).toBe("NOT_ADJACENT");
  });

  it("territorios inexistentes o mal formados → INVALID_TERRITORY; origen ajeno → NOT_OWNER", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 4 } });
    expect(error(s, "p1", atacar("zz", "n2", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", atacar("n1", "zz", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", { type: "ATTACK", from: 3, to: "n2", dice: 1 })).toBe(
      "INVALID_TERRITORY",
    );
    expect(error(s, "p1", atacar("n2", "n1", 1))).toBe("NOT_OWNER");
  });

  it("dados fuera de 1..min(3, origen−1) o no enteros → INVALID_COUNT", () => {
    const s = enAtaque({ ejercitos: { n1: 3 } });
    for (const dice of [0, -1, 3, 4, 1.5, Number.NaN, "2", null]) {
      expect(error(s, "p1", { type: "ATTACK", from: "n1", to: "n2", dice })).toBe("INVALID_COUNT");
    }
  });

  it("fuera de turno → NOT_YOUR_TURN; en REINFORCE o FORTIFY → WRONG_PHASE", () => {
    const s = enAtaque({ ejercitos: { n1: 4 } });
    expect(error(s, "p2", atacar("n2", "n1", 1))).toBe("NOT_YOUR_TURN");
    expect(error(con(s, { phase: "REINFORCE" }), "p1", atacar("n1", "n2", 1))).toBe("WRONG_PHASE");
    expect(error(con(s, { phase: "FORTIFY" }), "p1", atacar("n1", "n2", 1))).toBe("WRONG_PHASE");
  });

  it("orden: defensa pendiente → WRONG_PHASE, conquista pendiente → PENDING_CONQUEST_MOVE, canje → MUST_TRADE_CARDS, por colocar → INVALID_COUNT", () => {
    const s = enAtaque({
      ejercitos: { n1: 4 },
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5", "c-n6"] },
    });
    const todo = conPendientes(
      con(s, {
        tradeRequiredByElimination: true,
        pendingConquestMove: { from: "n4", to: "n5", min: 1, max: 1 },
        pendingDefense: { territory: "n5", deadline: 5000 },
        pendingAttack: { from: "n4", to: "n5", dice: 1 },
      }),
      "p1",
      3,
    );
    const a = atacar("n1", "n2", 1);
    expect(error(todo, "p1", a)).toBe("WRONG_PHASE");
    const sinDefensa = con(todo, { pendingDefense: null, pendingAttack: null });
    expect(error(sinDefensa, "p1", a)).toBe("PENDING_CONQUEST_MOVE");
    const sinMovimiento = con(sinDefensa, { pendingConquestMove: null });
    expect(error(sinMovimiento, "p1", a)).toBe("MUST_TRADE_CARDS");
    const sinCanje = con(sinMovimiento, { tradeRequiredByElimination: false });
    expect(error(sinCanje, "p1", a)).toBe("INVALID_COUNT");
  });
});

describe("ATTACK: resolución", () => {
  it("emite ATTACK_DECLARED y BATTLE_RESOLVED con los dados ordenados; tira primero el atacante", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 3 } });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([2, 6, 4, 5, 5]));
    expect(r.events).toEqual([
      { type: "ATTACK_DECLARED", from: "n1", to: "n2", dice: 3 },
      {
        type: "BATTLE_RESOLVED",
        attacker: "p1",
        defender: "p2",
        from: "n1",
        to: "n2",
        attackerDice: [6, 4, 2],
        defenderDice: [5, 5],
        attackerLosses: 1,
        defenderLosses: 1,
      },
    ]);
    expect(r.state.territories.n1).toEqual({ owner: "p1", armies: 3 });
    expect(r.state.territories.n2).toEqual({ owner: "p2", armies: 2 });
    expect(r.state.pendingConquestMove).toBeNull();
    expect(r.state.conqueredThisTurn).toBe(false);
  });

  it("SPEC-REG-001 CA-3: con la acción, [3] contra [3] le quita 1 al atacante", () => {
    const s = enAtaque({ ejercitos: { n1: 2, n2: 1 } });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 1), rngFijo([3, 3]));
    expect(r.state.territories.n1?.armies).toBe(1);
    expect(r.state.territories.n2?.armies).toBe(1);
  });

  it("el defensor tira min(2, ejércitos del destino) con auto-max", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 1 } });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([5, 4, 3, 6]));
    expect(r.events[1]).toMatchObject({ attackerDice: [5, 4, 3], defenderDice: [6] });
  });
});

describe("conquista", () => {
  it("SPEC-REG-001 CA-5 (ADR-0029): tras conquistar con 3 dados se puede mover desde 1", () => {
    const s = enAtaque({ ejercitos: { n1: 6, n2: 1 } });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    expect(r.events[2]).toEqual({
      type: "TERRITORY_CONQUERED",
      territory: "n2",
      by: "p1",
      from: "p2",
    });
    expect(r.state.territories.n2).toEqual({ owner: "p1", armies: 0 });
    expect(r.state.pendingConquestMove).toEqual({ from: "n1", to: "n2", min: 1, max: 5 });
    expect(r.state.conqueredThisTurn).toBe(true);
    expect(error(r.state, "p1", mover(0))).toBe("INVALID_COUNT");
    expect(error(r.state, "p1", mover(6))).toBe("INVALID_COUNT");
    const m = aplicarOk(r.state, "p1", mover(3), rngProhibido());
    expect(m.events).toEqual([
      { type: "ARMIES_MOVED", from: "n1", to: "n2", count: 3, reason: "conquest" },
    ]);
    expect(m.state.territories.n1?.armies).toBe(3);
    expect(m.state.territories.n2?.armies).toBe(3);
    expect(m.state.pendingConquestMove).toBeNull();
  });

  it("SPEC-REG-001 CA-15 (ADR-0029): tras conquistar, el mínimo a mover es 1", () => {
    // Solo la fórmula: en una tirada que conquista el atacante nunca tiene bajas.
    expect(conquestMinimum(3, 1)).toBe(1);
    expect(conquestMinimum(3, 0)).toBe(1);
    expect(conquestMinimum(1, 1)).toBe(1);
    const s = enAtaque({ ejercitos: { n1: 3, n2: 1 } });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 2), rngFijo([6, 2, 1]));
    expect(r.state.pendingConquestMove).toEqual({ from: "n1", to: "n2", min: 1, max: 2 });
  });

  it("con el movimiento pendiente, toda otra acción del atacante → PENDING_CONQUEST_MOVE", () => {
    const s = enAtaque({
      ejercitos: { n1: 6, n2: 1, n4: 3 },
      manos: { p1: ["c-n1", "c-n2", "c-n3"] },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    const p = conPendientes(r.state, "p1", 0);
    expect(error(p, "p1", atacar("n4", "n5", 1))).toBe("PENDING_CONQUEST_MOVE");
    expect(error(p, "p1", auto("n4", "n5", 1))).toBe("PENDING_CONQUEST_MOVE");
    expect(error(p, "p1", { type: "END_PHASE" })).toBe("PENDING_CONQUEST_MOVE");
    const canje = con(p, { tradeRequiredByElimination: true });
    expect(error(canje, "p1", { type: "TRADE_CARDS", cardIds: ["c-n1", "c-n2", "c-n3"] })).toBe(
      "PENDING_CONQUEST_MOVE",
    );
    expect(
      error(conPendientes(p, "p1", 2), "p1", { type: "PLACE", territory: "n1", count: 1 }),
    ).toBe("PENDING_CONQUEST_MOVE");
    expect(error(p, "p2", mover(3))).toBe("NOT_YOUR_TURN");
  });

  it("MOVE_AFTER_CONQUEST sin movimiento pendiente → WRONG_PHASE; cantidades basura → INVALID_COUNT", () => {
    expect(error(enAtaque(), "p1", mover(1))).toBe("WRONG_PHASE");
    const s = enAtaque({ ejercitos: { n1: 6, n2: 1 } });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    for (const count of [0, 3.5, Number.NaN, "3", null]) {
      expect(error(r.state, "p1", { type: "MOVE_AFTER_CONQUEST", count })).toBe("INVALID_COUNT");
    }
  });
});

describe("defensor elige los dados (defender-chooses)", () => {
  const config: Partial<GameConfig> = { defenderDice: "defender-chooses" };

  it("ATTACK no tira dados: guarda la defensa pendiente y emite DEFENSE_REQUESTED", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 2 }, config });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngProhibido(), 1000);
    expect(r.events).toEqual([
      { type: "ATTACK_DECLARED", from: "n1", to: "n2", dice: 3 },
      { type: "DEFENSE_REQUESTED", territory: "n2", deadline: 6000 },
    ]);
    expect(r.state.pendingAttack).toEqual({ from: "n1", to: "n2", dice: 3 });
    expect(r.state.pendingDefense).toEqual({ territory: "n2", deadline: 6000 });
    expect(r.state.territories).toEqual(s.territories);
  });

  it("mientras espera, el atacante no puede actuar y solo el dueño del destino puede DEFEND", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 2, n4: 3 }, config });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngProhibido(), 1000);
    expect(error(r.state, "p1", atacar("n4", "n5", 1))).toBe("WRONG_PHASE");
    expect(error(r.state, "p1", auto("n4", "n5", 1))).toBe("WRONG_PHASE");
    expect(error(r.state, "p1", { type: "END_PHASE" })).toBe("WRONG_PHASE");
    expect(error(r.state, "p1", { type: "DEFEND", dice: 1 })).toBe("NOT_YOUR_TURN");
    expect(error(r.state, "p3", { type: "DEFEND", dice: 1 })).toBe("NOT_YOUR_TURN");
    for (const dice of [0, 3, 1.5, "1", null]) {
      expect(error(r.state, "p2", { type: "DEFEND", dice })).toBe("INVALID_COUNT");
    }
  });

  it("con 1 ejército en el destino, DEFEND con 2 → INVALID_COUNT", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 1 }, config });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngProhibido());
    expect(error(r.state, "p2", { type: "DEFEND", dice: 2 })).toBe("INVALID_COUNT");
  });

  it("DEFEND tira primero los dados del atacante y luego los del defensor, y limpia la espera", () => {
    const s = enAtaque({ ejercitos: { n1: 4, n2: 2 }, config });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngProhibido(), 1000);
    const d = aplicarOk(r.state, "p2", { type: "DEFEND", dice: 1 }, rngFijo([4, 6, 5, 6]));
    expect(d.events).toEqual([
      {
        type: "BATTLE_RESOLVED",
        attacker: "p1",
        defender: "p2",
        from: "n1",
        to: "n2",
        attackerDice: [6, 5, 4],
        defenderDice: [6],
        attackerLosses: 1,
        defenderLosses: 0,
      },
    ]);
    expect(d.state.pendingAttack).toBeNull();
    expect(d.state.pendingDefense).toBeNull();
    expect(d.state.territories.n1?.armies).toBe(3);
  });

  it("DEFEND que conquista deja el movimiento pendiente al atacante", () => {
    const s = enAtaque({ ejercitos: { n1: 5, n2: 1 }, config });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 2), rngProhibido());
    const d = aplicarOk(r.state, "p2", { type: "DEFEND", dice: 1 }, rngFijo([6, 6, 1]));
    expect(d.state.territories.n2?.owner).toBe("p1");
    expect(d.state.pendingConquestMove).toEqual({ from: "n1", to: "n2", min: 1, max: 4 });
  });

  it("DEFEND sin defensa pendiente → WRONG_PHASE", () => {
    expect(error(enAtaque({ config }), "p2", { type: "DEFEND", dice: 1 })).toBe("WRONG_PHASE");
  });

  it("SPEC-REG-001 CA-13: el neutral defiende con 2 dados sin esperar y nunca es currentPlayer", () => {
    const s = enAtaque({
      jugadores: 2,
      duenos: duenos("neutral", { n1: "p1", s6: "p2" }),
      ejercitos: { n1: 4, n2: 3 },
      config,
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 6, 6, 1, 1]));
    expect(r.events[1]).toMatchObject({
      type: "BATTLE_RESOLVED",
      attacker: "p1",
      defender: "neutral",
      defenderDice: [1, 1],
    });
    expect(r.state.pendingDefense).toBeNull();
    expect(r.state.currentPlayer).toBe("p1");
    expect(r.state.turnOrder).not.toContain("neutral");
    expect(Object.keys(r.state.players)).not.toContain("neutral");
  });
});

describe("AUTO_ATTACK", () => {
  it("con allowAutoAttack falso → INVALID_ACTION", () => {
    const s = enAtaque({ ejercitos: { n1: 4 }, config: { allowAutoAttack: false } });
    expect(error(s, "p1", auto("n1", "n2", 1))).toBe("INVALID_ACTION");
  });

  it("stopAt no entero, menor que 1 o sin margen en el origen → INVALID_COUNT; valida como ATTACK", () => {
    const s = enAtaque({ ejercitos: { n1: 4 } });
    for (const stopAt of [0, -1, 1.5, Number.NaN, "2", 4, 5]) {
      expect(error(s, "p1", { type: "AUTO_ATTACK", from: "n1", to: "n2", stopAt })).toBe(
        "INVALID_COUNT",
      );
    }
    expect(error(s, "p1", auto("n1", "n3", 1))).toBe("NOT_ADJACENT");
    expect(error(s, "p1", auto("n1", "n4", 1))).toBe("INVALID_TERRITORY");
    expect(error(enAtaque(), "p1", auto("n1", "n2", 1))).toBe("INSUFFICIENT_ARMIES");
    expect(error(s, "p2", auto("n2", "n1", 1))).toBe("NOT_YOUR_TURN");
  });

  it("respeta stopAt: tira con el máximo de dados mientras el origen tenga más que stopAt", () => {
    const s = enAtaque({ ejercitos: { n1: 6, n2: 10 } });
    const r = aplicarOk(s, "p1", auto("n1", "n2", 3), rngFijo([1, 1, 1, 6, 6, 1, 1, 1, 6, 6]));
    const tiradas = r.events.filter((e) => e.type === "BATTLE_RESOLVED");
    expect(tiradas).toHaveLength(2);
    expect(tiradas[0]).toMatchObject({
      attacker: "p1",
      defender: "p2",
      attackerDice: [1, 1, 1],
      defenderDice: [6, 6],
    });
    expect(r.events[0]).toEqual({ type: "ATTACK_DECLARED", from: "n1", to: "n2", dice: 3 });
    expect(r.state.territories.n1?.armies).toBe(2);
    expect(r.state.territories.n2?.armies).toBe(10);
    expect(r.state.pendingConquestMove).toBeNull();
  });

  it("reduce los dados según el origen y el destino, y al conquistar deja el movimiento pendiente", () => {
    const s = enAtaque({ ejercitos: { n1: 3, n2: 3 } });
    // 1.ª: 2 dados contra 2 → defensor −2 (queda 1). 2.ª: 2 dados contra 1 → conquista.
    const r = aplicarOk(s, "p1", auto("n1", "n2", 1), rngFijo([6, 6, 1, 1, 6, 5, 1]));
    const tiradas = r.events.filter((e) => e.type === "BATTLE_RESOLVED");
    expect(tiradas).toHaveLength(2);
    expect(tiradas[1]).toMatchObject({ attackerDice: [6, 5], defenderDice: [1] });
    expect(r.state.territories.n2).toEqual({ owner: "p1", armies: 0 });
    expect(r.state.pendingConquestMove).toEqual({ from: "n1", to: "n2", min: 1, max: 2 });
    expect(r.state.conqueredThisTurn).toBe(true);
  });

  it("con defender-chooses también tira el máximo de los dos lados, sin esperar al defensor", () => {
    const s = enAtaque({
      ejercitos: { n1: 4, n2: 2 },
      config: { defenderDice: "defender-chooses" },
    });
    const r = aplicarOk(s, "p1", auto("n1", "n2", 3), rngFijo([1, 1, 1, 6, 6]));
    expect(r.events[1]).toMatchObject({ attackerDice: [1, 1, 1], defenderDice: [6, 6] });
    expect(r.state.pendingDefense).toBeNull();
  });
});

describe("el reloj del turno se detiene durante las batallas", () => {
  const conPlazo = (config: Partial<GameConfig> = {}) => ({
    ...enAtaque({ ejercitos: { n1: 4, n2: 2 }, config }),
    turnDeadline: 100_000,
  });

  it("una tirada devuelve al turno lo que tarda en verse", () => {
    const r = aplicarOk(conPlazo(), "p1", atacar("n1", "n2", 3), rngFijo([1, 1, 1, 6, 6]), 1000);
    expect(r.state.turnDeadline).toBe(104_500);
  });

  it("tampoco cuenta lo que se espera al defensor", () => {
    const s = conPlazo({ defenderDice: "defender-chooses" });
    const atacado = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngProhibido(), 1000);
    expect(atacado.state.turnDeadline).toBe(100_000);
    const r = aplicarOk(
      atacado.state,
      "p2",
      { type: "DEFEND", dice: 2 },
      rngFijo([1, 1, 1, 6, 6]),
      4000,
    );
    expect(r.state.turnDeadline).toBe(107_500);
  });
});

describe("eliminación", () => {
  it("SPEC-REG-001 CA-10: al eliminar a un rival con 3 cartas teniendo 4 propias, se exige canjear antes de continuar", () => {
    const s = enAtaque({
      duenos: duenos("p3", { n1: "p1", n4: "p1", n2: "p2" }),
      ejercitos: { n1: 4, n2: 1, n4: 3 },
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4"], p2: ["c-s1", "c-s2", "c-s3"] },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    expect(r.events).toContainEqual({
      type: "PLAYER_ELIMINATED",
      player: "p2",
      by: "p1",
      cardsTransferred: 3,
    });
    expect(r.state.players.p2?.eliminated).toBe(true);
    expect(r.state.hands.p2).toEqual([]);
    expect(r.state.hands.p1?.map((c) => c.id)).toEqual([
      "c-n1",
      "c-n2",
      "c-n3",
      "c-n4",
      "c-s1",
      "c-s2",
      "c-s3",
    ]);
    expect(r.privateEvents).toEqual([
      { player: "p1", event: { type: "HAND_UPDATED", hand: r.state.hands.p1 } },
    ]);
    expect(r.state.tradeRequiredByElimination).toBe(true);
    expect(r.state.status).toBe("IN_TURN");

    // Primero el movimiento de conquista; después, el canje.
    const trade: Action = { type: "TRADE_CARDS", cardIds: ["c-s1", "c-s2", "c-s3"] };
    expect(error(r.state, "p1", trade)).toBe("PENDING_CONQUEST_MOVE");
    const m = aplicarOk(r.state, "p1", mover(3), rngProhibido());
    expect(error(m.state, "p1", atacar("n4", "n5", 1))).toBe("MUST_TRADE_CARDS");
    expect(error(m.state, "p1", auto("n4", "n5", 1))).toBe("MUST_TRADE_CARDS");
    expect(error(m.state, "p1", { type: "END_PHASE" })).toBe("MUST_TRADE_CARDS");

    const t = aplicarOk(m.state, "p1", trade, rngFijo([]));
    expect(t.state.hands.p1).toHaveLength(4);
    expect(t.state.tradeRequiredByElimination).toBe(false);
    expect(t.state.players.p1?.armiesToPlace).toBe(4);
    // Ya canjeó pero no colocó.
    expect(error(t.state, "p1", atacar("n4", "n5", 1))).toBe("INVALID_COUNT");
    expect(error(t.state, "p1", { type: "END_PHASE" })).toBe("INVALID_COUNT");
    const p = aplicarOk(t.state, "p1", { type: "PLACE", territory: "n4", count: 4 }, rngFijo([]));
    expect(p.state.players.p1?.armiesToPlace).toBe(0);
    aplicarOk(p.state, "p1", atacar("n4", "n5", 1), rngFijo([6, 1]));
  });

  it("si con las cartas recibidas no llega a 6, no hay canje obligatorio", () => {
    const s = enAtaque({
      duenos: duenos("p3", { n1: "p1", n2: "p2" }),
      ejercitos: { n1: 4, n2: 1 },
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"] },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    expect(r.events).toContainEqual({
      type: "PLAYER_ELIMINATED",
      player: "p2",
      by: "p1",
      cardsTransferred: 0,
    });
    expect(r.state.tradeRequiredByElimination).toBe(false);
  });

  it("el neutral nunca se elimina", () => {
    const s = enAtaque({
      jugadores: 2,
      duenos: duenos("p2", { n1: "p1", n2: "neutral" }),
      ejercitos: { n1: 4, n2: 1 },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    expect(r.events.some((e) => e.type === "PLAYER_ELIMINATED")).toBe(false);
    expect(r.events).toContainEqual({
      type: "TERRITORY_CONQUERED",
      territory: "n2",
      by: "p1",
      from: "neutral",
    });
    expect(r.state.status).toBe("IN_TURN");
  });

  it("SPEC-REG-001 CA-12: con 2 jugadores, eliminar al rival termina la partida aunque queden neutrales", () => {
    const s = enAtaque({
      jugadores: 2,
      duenos: duenos("neutral", { n1: "p1", n4: "p1", n2: "p2" }),
      ejercitos: { n1: 4, n2: 1 },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    expect(r.events.at(-1)).toEqual({ type: "GAME_OVER", winner: "p1", reason: "world-conquest" });
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.lastWinner).toEqual({ winner: "p1", reason: "world-conquest" });
    expect(Object.values(r.state.territories).some((t) => t.owner === "neutral")).toBe(true);
  });

  it("foco 4: la conquista que elimina al último rival deja GAME_OVER sin movimiento pendiente y la siguiente acción → INVALID_ACTION", () => {
    const base = enAtaque({
      duenos: duenos("p1", { n2: "p2" }),
      ejercitos: { n1: 4, n2: 1 },
    });
    const s = con(base, {
      players: {
        ...base.players,
        p3: { ...(base.players.p3 as GameState["players"][string]), eliminated: true },
      },
    });
    const r = aplicarOk(s, "p1", auto("n1", "n2", 1), rngFijo([6, 5, 4, 1]));
    expect(r.state.status).toBe("GAME_OVER");
    // Antes de cerrar se mueve el mínimo: ningún territorio queda con 0 ejércitos.
    expect(r.events.slice(-2)).toEqual([
      { type: "ARMIES_MOVED", from: "n1", to: "n2", count: 1, reason: "conquest" },
      { type: "GAME_OVER", winner: "p1", reason: "world-conquest" },
    ]);
    expect(r.state.territories.n1).toEqual({ owner: "p1", armies: 3 });
    expect(r.state.territories.n2).toEqual({ owner: "p1", armies: 1 });
    expect(Object.values(r.state.territories).every((t) => t.armies >= 1)).toBe(true);
    expect(r.state.pendingConquestMove).toBeNull();
    expect(r.state.pendingAttack).toBeNull();
    expect(r.state.pendingDefense).toBeNull();
    expect(error(r.state, "p1", mover(3))).toBe("INVALID_ACTION");
    expect(error(r.state, "p1", { type: "END_PHASE" })).toBe("INVALID_ACTION");
  });
});

describe("END_PHASE desde ATTACK", () => {
  it("pasa a FORTIFY y emite PHASE_CHANGED", () => {
    const r = aplicarOk(enAtaque(), "p1", { type: "END_PHASE" }, rngProhibido());
    expect(r.state.phase).toBe("FORTIFY");
    expect(r.events).toEqual([{ type: "PHASE_CHANGED", phase: "FORTIFY", player: "p1" }]);
  });

  it("fuera de turno → NOT_YOUR_TURN; con ejércitos por colocar → INVALID_COUNT", () => {
    expect(error(enAtaque(), "p2", { type: "END_PHASE" })).toBe("NOT_YOUR_TURN");
    expect(error(conPendientes(enAtaque(), "p1", 2), "p1", { type: "END_PHASE" })).toBe(
      "INVALID_COUNT",
    );
  });
});

describe("carta del turno", () => {
  it("SPEC-REG-001 CA-8: con dos conquistas en el turno se roba exactamente 1 carta", () => {
    const s = enAtaque({
      duenos: duenos("p3", { n1: "p1", n4: "p1", n2: "p2", n5: "p2", n6: "p2" }),
      ejercitos: { n1: 6, n4: 6, n2: 1, n5: 1 },
    });
    let r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    r = aplicarOk(r.state, "p1", mover(3), rngProhibido());
    r = aplicarOk(r.state, "p1", atacar("n4", "n5", 3), rngFijo([6, 5, 4, 1]));
    r = aplicarOk(r.state, "p1", mover(3), rngProhibido());
    const conquistas = r.state;
    expect(conquistas.conqueredThisTurn).toBe(true);

    const primera = conquistas.deck[0];
    const d = drawTurnCard(congelar(conquistas), "p1");
    expect(d.state.hands.p1).toEqual([primera]);
    expect(d.state.deck).toHaveLength(conquistas.deck.length - 1);
    expect(d.events).toEqual([{ type: "CARD_AWARDED", player: "p1" }]);
    expect(d.privateEvents).toEqual([
      { player: "p1", event: { type: "CARD_DRAWN", card: primera } },
    ]);
  });

  it("sin conquistas o con el mazo vacío no roba", () => {
    const s = enAtaque();
    const sin = drawTurnCard(congelar(s), "p1");
    expect(sin.state).toBe(s);
    expect(sin.events).toEqual([]);
    expect(sin.privateEvents).toEqual([]);
    const vacio = con(s, { conqueredThisTurn: true, deck: [] });
    const v = drawTurnCard(congelar(vacio), "p1");
    expect(v.state.hands.p1).toEqual([]);
    expect(v.events).toEqual([]);
  });
});

describe("SPEC-REG-002", () => {
  it("SPEC-REG-002 CA-1: el mismo estado y los mismos dados dan los mismos resultados en los dos presets con auto-max", () => {
    const resultados = (["recommended", "official-2016"] as const).map((preset) => {
      const s = enAtaque({
        ejercitos: { n1: 6, n2: 1, n4: 5, n5: 3 },
        config: {
          ...PRESETS[preset]({ type: "world-conquest" }),
          preset,
          defenderDice: "auto-max",
        },
      });
      const a = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
      const b = aplicarOk(a.state, "p1", mover(4), rngProhibido());
      const c = aplicarOk(
        b.state,
        "p1",
        auto("n4", "n5", 1),
        rngFijo([6, 2, 2, 5, 3, 6, 6, 6, 1, 1]),
      );
      return {
        eventos: [...a.events, ...b.events, ...c.events],
        territorios: c.state.territories,
        pendiente: c.state.pendingConquestMove,
      };
    });
    expect(resultados[0]).toEqual(resultados[1]);
  });
});

describe("ola final de arreglos (Fase 0)", () => {
  it('SPEC-ARQ-002: con 2 jugadores, conquistar un territorio neutral emite TERRITORY_CONQUERED con from = "neutral"', () => {
    const s = enAtaque({
      jugadores: 2,
      duenos: duenos("p2", { n1: "p1", n4: "p1", n2: "neutral" }),
      ejercitos: { n1: 5, n2: 1 },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    const conquista = r.events.find((e) => e.type === "TERRITORY_CONQUERED");
    expect(conquista?.type === "TERRITORY_CONQUERED" && conquista.from).toBe("neutral");
    expect(r.state.territories.n2?.owner).toBe("p1");
    expect(r.events.some((e) => e.type === "PLAYER_ELIMINATED")).toBe(false);
  });

  it("HAND_UPDATED de una eliminación lleva copias: mutar la mano del evento no cambia el estado", () => {
    const s = enAtaque({
      duenos: duenos("p3", { n1: "p1", n4: "p1", n2: "p2" }),
      ejercitos: { n1: 4, n2: 1 },
      manos: { p1: ["c-n1"], p2: ["c-s1"] },
    });
    const r = applyAction(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    if (!r.ok) throw new Error(r.error);
    const ev = r.privateEvents.find((e) => e.event.type === "HAND_UPDATED")?.event;
    if (ev?.type !== "HAND_UPDATED") throw new Error("falta HAND_UPDATED");
    const antes = structuredClone(r.state.hands);
    expect(ev.hand).not.toBe(r.state.hands.p1);
    (ev.hand[0] as { symbol: string }).symbol = "wild";
    ev.hand.push({ id: "falsa", territory: null, symbol: "wild" });
    expect(r.state.hands).toEqual(antes);
  });

  it("CARD_DRAWN lleva una copia: mutar la carta del evento no cambia el estado", () => {
    const s = con(enAtaque(), { conqueredThisTurn: true });
    const d = drawTurnCard(s, "p1");
    const ev = d.privateEvents[0]?.event;
    if (ev?.type !== "CARD_DRAWN") throw new Error("falta CARD_DRAWN");
    const antes = structuredClone(d.state.hands);
    expect(ev.card).not.toBe(d.state.hands.p1?.[0]);
    (ev.card as { symbol: string }).symbol = "wild";
    expect(d.state.hands).toEqual(antes);
  });
});
