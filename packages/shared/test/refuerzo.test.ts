// Pruebas de la fase de refuerzo: inicio de turno, cálculo de refuerzos y canje de cartas
// (SPEC-REG-001 §4).
import { describe, expect, it } from "vitest";
import type { Action, Card, GameState, PlayerId, TerritoryId } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { crearMazo } from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import {
  isValidSet,
  mustTrade,
  reinforcementsFor,
  startTurn,
  tradeValue,
} from "../src/engine/refuerzo";
import { getMap } from "../src/maps/registro";
import { aplicarOk, congelar, estadoEnTurno, rngFijo, rngProhibido } from "./ayudantes";

const TODOS: TerritoryId[] = [
  ...["n1", "n2", "n3", "n4", "n5", "n6"],
  ...["s1", "s2", "s3", "s4", "s5", "s6"],
  ...["e1", "e2", "e3", "e4", "e5", "e6"],
];

/** Dueños para 2 jugadores: `p1` tiene `propios` y `p2` el resto. */
function duenosDe(propios: TerritoryId[]): Record<TerritoryId, PlayerId> {
  return Object.fromEntries(TODOS.map((t) => [t, propios.includes(t) ? "p1" : "p2"]));
}

/** Copia del estado con `armiesToPlace` de `p` cambiado. */
function conPendientes(s: GameState, p: PlayerId, n: number): GameState {
  const c = structuredClone(s);
  (c.players[p] as { armiesToPlace: number }).armiesToPlace = n;
  return c;
}

/** Código de error de una acción rechazada; comprueba que el estado (congelado) no cambia. */
function error(state: GameState, p: PlayerId, a: unknown): string | null {
  const antes = structuredClone(state);
  const r = applyAction(congelar(state), p, a as Action, rngProhibido());
  expect(state).toEqual(antes);
  return r.ok ? null : r.error;
}

function trade(ids: string[], bonusTerritory?: TerritoryId): Action {
  const a = { type: "TRADE_CARDS", cardIds: ids } as Action & { bonusTerritory?: TerritoryId };
  if (bonusTerritory !== undefined) a.bonusTerritory = bonusTerritory;
  return a;
}

function carta(id: string): Card {
  const c = crearMazo(getMap("prueba") as NonNullable<ReturnType<typeof getMap>>).find(
    (x) => x.id === id,
  );
  if (!c) throw new Error(`carta desconocida ${id}`);
  return c;
}

/** Ids de todas las cartas de la partida (mazo + manos), ordenados. */
function todasLasCartas(s: GameState): string[] {
  return [...s.deck, ...Object.values(s.hands).flat()].map((c) => c.id).sort();
}

describe("reinforcementsFor", () => {
  const casos: [number, TerritoryId[], number][] = [
    // p1 sin continentes completos (falta n6, s6 o e6 en cada uno)
    [11, ["n1", "n2", "n3", "n4", "n5", "s1", "s2", "s3", "s4", "s5", "e1"], 3],
    [12, ["n1", "n2", "n3", "n4", "n5", "s1", "s2", "s3", "s4", "s5", "e1", "e2"], 4],
    [14, ["n1", "n2", "n3", "n4", "n5", "s1", "s2", "s3", "s4", "s5", "e1", "e2", "e3", "e4"], 4],
  ];
  for (const [n, propios, esperado] of casos) {
    it(`SPEC-REG-001 CA-1: con ${n} territorios y sin continentes, los refuerzos son ${esperado}`, () => {
      const s = estadoEnTurno({ jugadores: 2, duenos: duenosDe(propios) });
      expect(reinforcementsFor(s, "p1")).toEqual({
        base: esperado,
        continents: [],
        capitals: 0,
        total: esperado,
      });
    });
  }

  it("ADR-0042: cada capital que controlas, propia o ajena, da 2 ejércitos más", () => {
    const s = estadoEnTurno({ jugadores: 2, duenos: duenosDe(["n1", "n2", "s1"]) });
    const conCapitales = { ...s, headquarters: { p1: "n1", p2: "s1", p3: "e1" } };
    expect(reinforcementsFor(conCapitales, "p1")).toMatchObject({ capitals: 4, total: 7 });
    expect(reinforcementsFor(conCapitales, "p2")).toMatchObject({ capitals: 2 });
  });

  it("SPEC-REG-001 CA-1: con 17 territorios la base es 5", () => {
    const s = estadoEnTurno({ jugadores: 2, duenos: duenosDe(TODOS.filter((t) => t !== "e6")) });
    expect(reinforcementsFor(s, "p1").base).toBe(5);
  });

  it("suma los bonos de los continentes completos, en el orden del mapa", () => {
    // p1: todo el sur y el norte (12) + e1 → base 4, norte 3, sur 2
    const propios = [...TODOS.filter((t) => !t.startsWith("e")), "e1"];
    const s = estadoEnTurno({ jugadores: 2, duenos: duenosDe(propios) });
    expect(reinforcementsFor(s, "p1")).toEqual({
      base: 4,
      continents: [
        { id: "norte", bonus: 3 },
        { id: "sur", bonus: 2 },
      ],
      capitals: 0,
      total: 9,
    });
  });
});

describe("startTurn", () => {
  it("emite TURN_STARTED, PHASE_CHANGED y REINFORCEMENTS_GRANTED con el bono de continente", () => {
    const propios = ["n1", "n2", "n3", "n4", "n5", "n6", "s1"];
    const base = estadoEnTurno({ jugadores: 2, duenos: duenosDe(propios), fase: "FORTIFY" });
    const s = { ...base, conqueredThisTurn: true, fortifiedThisTurn: true };
    const r = startTurn(congelar(s), "p1", 1000);
    expect(r.events).toEqual([
      { type: "TURN_STARTED", player: "p1", turn: s.turn + 1, deadline: 1000 + 120 * 1000 },
      { type: "PHASE_CHANGED", phase: "REINFORCE", player: "p1" },
      {
        type: "REINFORCEMENTS_GRANTED",
        player: "p1",
        base: 3,
        continents: [{ id: "norte", bonus: 3 }],
      },
    ]);
    expect(r.state.status).toBe("IN_TURN");
    expect(r.state.phase).toBe("REINFORCE");
    expect(r.state.currentPlayer).toBe("p1");
    expect(r.state.turn).toBe(s.turn + 1);
    expect(r.state.turnDeadline).toBe(121000);
    expect(r.state.players.p1?.armiesToPlace).toBe(6);
    expect(r.state.conqueredThisTurn).toBe(false);
    expect(r.state.fortifiedThisTurn).toBe(false);
  });

  it("pone tradeRequiredByElimination en false", () => {
    const s = {
      ...estadoEnTurno({ duenos: {}, fase: "ATTACK" }),
      tradeRequiredByElimination: true,
    };
    expect(startTurn(congelar(s), "p2", 0).state.tradeRequiredByElimination).toBe(false);
  });

  it("sin límite de tiempo el plazo es null", () => {
    const s = estadoEnTurno({ duenos: {}, config: { turnTimerSeconds: null } });
    const r = startTurn(s, "p2", 5000);
    expect(r.state.turnDeadline).toBeNull();
    expect(r.events[0]).toEqual({ type: "TURN_STARTED", player: "p2", turn: 2, deadline: null });
  });
});

describe("valores y grupos de canje", () => {
  it("SPEC-REG-001 CA-7: los valores escalonados son 4, 6, 8, 10, 12, 15, 20, 25, 30, 35", () => {
    expect(Array.from({ length: 10 }, (_, i) => tradeValue(i))).toEqual([
      4, 6, 8, 10, 12, 15, 20, 25, 30, 35,
    ]);
  });

  it("grupos válidos: 3 iguales, 3 distintos, 2 cualesquiera + comodín", () => {
    expect(isValidSet([carta("c-n1"), carta("c-n4"), carta("c-s1")])).toBe(true);
    expect(isValidSet([carta("c-n1"), carta("c-n2"), carta("c-n3")])).toBe(true);
    expect(isValidSet([carta("c-n1"), carta("c-n2"), carta("comodin-1")])).toBe(true);
    expect(isValidSet([carta("c-n1"), carta("c-n4"), carta("comodin-1")])).toBe(true);
    expect(isValidSet([carta("c-n1"), carta("comodin-1"), carta("comodin-2")])).toBe(true);
  });

  it("grupos inválidos: 2 iguales + 1 distinto, menos o más de 3 cartas", () => {
    expect(isValidSet([carta("c-n1"), carta("c-n4"), carta("c-n2")])).toBe(false);
    expect(isValidSet([carta("c-n1"), carta("c-n4")])).toBe(false);
    expect(isValidSet([carta("c-n1"), carta("c-n2"), carta("c-n3"), carta("c-n4")])).toBe(false);
  });
});

describe("mustTrade", () => {
  it("con 5 cartas en REINFORCE es obligatorio; con 4 no", () => {
    const cinco = ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"];
    expect(mustTrade(estadoEnTurno({ duenos: {}, manos: { p1: cinco } }), "p1")).toBe(true);
    expect(mustTrade(estadoEnTurno({ duenos: {}, manos: { p1: cinco.slice(1) } }), "p1")).toBe(
      false,
    );
    expect(
      mustTrade(estadoEnTurno({ duenos: {}, manos: { p1: cinco }, fase: "ATTACK" }), "p1"),
    ).toBe(false);
  });

  it("en ATTACK es obligatorio solo con el canje por eliminación activo", () => {
    const s = estadoEnTurno({
      duenos: {},
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"] },
      fase: "ATTACK",
    });
    expect(mustTrade({ ...s, tradeRequiredByElimination: true }, "p1")).toBe(true);
  });

  it("un jugador que no está en su turno nunca debe canjear", () => {
    const s = estadoEnTurno({
      duenos: {},
      manos: { p2: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"] },
    });
    expect(mustTrade(s, "p2")).toBe(false);
    expect(mustTrade({ ...s, tradeRequiredByElimination: true }, "p2")).toBe(false);
  });
});

describe("TRADE_CARDS", () => {
  const n1a6 = { n1: "p1", n2: "p1", n3: "p1", n4: "p1", n5: "p1", n6: "p1" };

  it("SPEC-REG-001 CA-11: dos canjes en el mismo turno con territorio propio dan +4 de bono", () => {
    const s = estadoEnTurno({
      duenos: n1a6,
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5", "c-n6"] },
    });
    const a = aplicarOk(s, "p1", trade(["c-n1", "c-n2", "c-n3"], "n1"), rngFijo([]));
    const b = aplicarOk(a.state, "p1", trade(["c-n4", "c-n5", "c-n6"], "n4"), rngFijo([]));
    const bono =
      (b.state.territories.n1?.armies ?? 0) - 1 + (b.state.territories.n4?.armies ?? 0) - 1;
    expect(bono).toBe(4);
    expect(b.state.players.p1?.armiesToPlace).toBe(4 + 6);
    expect(b.state.tradesCount).toBe(2);
    expect(b.state.hands.p1).toEqual([]);
  });

  it("emite CARDS_TRADED, ARMIES_PLACED del bono y HAND_UPDATED privado; suma a armiesToPlace", () => {
    const s = conPendientes(
      estadoEnTurno({ duenos: n1a6, manos: { p1: ["c-n1", "c-n2", "c-n3", "c-s1"] } }),
      "p1",
      3,
    );
    const r = aplicarOk(s, "p1", trade(["c-n3", "c-n1", "c-n2"], "n2"), rngFijo([]));
    expect(r.events).toEqual([
      {
        type: "CARDS_TRADED",
        player: "p1",
        symbols: ["artillery", "infantry", "cavalry"],
        armies: 4,
        bonusTerritory: "n2",
      },
      { type: "ARMIES_PLACED", player: "p1", territory: "n2", count: 2 },
    ]);
    expect(r.privateEvents).toEqual([
      { player: "p1", event: { type: "HAND_UPDATED", hand: [carta("c-s1")] } },
    ]);
    expect(r.state.players.p1?.armiesToPlace).toBe(7);
    expect(r.state.territories.n2?.armies).toBe(3);
    expect(r.state.tradesCount).toBe(1);
  });

  it("sin territorio propio en las cartas no hay bono ni bonusTerritory", () => {
    const s = estadoEnTurno({
      duenos: { n1: "p2", n2: "p2", n3: "p2" },
      manos: { p1: ["c-n1", "c-n2", "c-n3"] },
    });
    const r = aplicarOk(s, "p1", trade(["c-n1", "c-n2", "c-n3"]), rngFijo([]));
    expect(r.events).toEqual([
      {
        type: "CARDS_TRADED",
        player: "p1",
        symbols: ["infantry", "cavalry", "artillery"],
        armies: 4,
      },
    ]);
  });

  it("sin bonusTerritory elige el candidato más amenazado", () => {
    // n1 amenazado por n4 (2); n2 amenazado por n3 (5) → n2
    const s = estadoEnTurno({
      duenos: { n1: "p1", n2: "p1", n5: "p1", n3: "p2", n4: "p2" },
      ejercitos: { n3: 5, n4: 2 },
      manos: { p1: ["c-n1", "c-n2", "comodin-1"] },
    });
    const r = aplicarOk(s, "p1", trade(["c-n1", "c-n2", "comodin-1"]), rngFijo([]));
    expect(r.events[0]).toMatchObject({ type: "CARDS_TRADED", bonusTerritory: "n2" });
    expect(r.state.territories.n2?.armies).toBe(3);
  });

  it("con amenaza igual desempata por menos ejércitos y luego por id", () => {
    // n1 (vecinos n2, n4) y n6 (vecinos n3, n5): amenaza 2 cada uno
    const duenos = { ...Object.fromEntries(TODOS.map((t) => [t, "p2"])), n1: "p1", n6: "p1" };
    const manos = { p1: ["c-n1", "c-n6", "c-s2"] };
    const conMenos = estadoEnTurno({ jugadores: 2, duenos, manos, ejercitos: { n1: 3, n6: 2 } });
    const a = aplicarOk(conMenos, "p1", trade(["c-n1", "c-n6", "c-s2"]), rngFijo([]));
    expect(a.events[0]).toMatchObject({ bonusTerritory: "n6" });
    const iguales = estadoEnTurno({ jugadores: 2, duenos, manos, ejercitos: { n1: 2, n6: 2 } });
    const b = aplicarOk(iguales, "p1", trade(["c-n1", "c-n6", "c-s2"]), rngFijo([]));
    expect(b.events[0]).toMatchObject({ bonusTerritory: "n1" });
  });

  it("bonusTerritory ajeno o que no está en las cartas → INVALID_TERRITORY", () => {
    const s = estadoEnTurno({
      duenos: { n1: "p1", n2: "p2", n4: "p1" },
      manos: { p1: ["c-n1", "c-n2", "c-n3"] },
    });
    const ids = ["c-n1", "c-n2", "c-n3"];
    expect(error(s, "p1", trade(ids, "n2"))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", trade(ids, "n4"))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", trade(ids, "no-existe"))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", { type: "TRADE_CARDS", cardIds: ids, bonusTerritory: 7 })).toBe(
      "INVALID_TERRITORY",
    );
  });

  it("cardIds repetidos, ajenos, inexistentes o mal formados → INVALID_CARD_SET", () => {
    const s = estadoEnTurno({
      duenos: {},
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4"], p2: ["c-s1"] },
    });
    expect(error(s, "p1", trade(["c-n1", "c-n1", "c-n2"]))).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", trade(["c-n1", "c-n2", "c-s1"]))).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", trade(["c-n1", "c-n2", "zzz"]))).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", trade(["c-n1", "c-n2"]))).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", trade(["c-n1", "c-n2", "c-n3", "c-n4"]))).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", { type: "TRADE_CARDS", cardIds: "c-n1" })).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", { type: "TRADE_CARDS" })).toBe("INVALID_CARD_SET");
    expect(error(s, "p1", { type: "TRADE_CARDS", cardIds: [1, 2, 3] })).toBe("INVALID_CARD_SET");
    // grupo que no forma combinación (2 iguales + 1 distinto)
    expect(error(s, "p1", trade(["c-n1", "c-n4", "c-n2"]))).toBe("INVALID_CARD_SET");
  });

  it("fuera de REINFORCE → WRONG_PHASE, salvo en ATTACK con canje por eliminación", () => {
    const manos = { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5", "c-n6"] };
    const ataque = estadoEnTurno({ duenos: {}, manos, fase: "ATTACK" });
    expect(error(ataque, "p1", trade(["c-n1", "c-n2", "c-n3"]))).toBe("WRONG_PHASE");
    const fortificar = estadoEnTurno({ duenos: {}, manos, fase: "FORTIFY" });
    expect(
      error(
        { ...fortificar, tradeRequiredByElimination: true },
        "p1",
        trade(["c-n1", "c-n2", "c-n3"]),
      ),
    ).toBe("WRONG_PHASE");
    const r = aplicarOk(
      { ...ataque, tradeRequiredByElimination: true },
      "p1",
      trade(["c-n1", "c-n2", "c-n3"]),
      rngFijo([]),
    );
    expect(r.state.hands.p1).toHaveLength(3);
    expect(r.state.tradeRequiredByElimination).toBe(false);
  });

  it("el canje por eliminación sigue activo mientras queden 5 o más cartas", () => {
    const manos = { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5", "c-n6", "c-s1", "c-s2"] };
    const s = estadoEnTurno({ duenos: {}, manos, fase: "ATTACK" });
    const r = aplicarOk(
      { ...s, tradeRequiredByElimination: true },
      "p1",
      trade(["c-n1", "c-n2", "c-n3"]),
      rngFijo([]),
    );
    expect(r.state.hands.p1).toHaveLength(5);
    expect(r.state.tradeRequiredByElimination).toBe(true);
  });

  it("fuera de turno → NOT_YOUR_TURN", () => {
    const s = estadoEnTurno({ duenos: {}, manos: { p2: ["c-n1", "c-n2", "c-n3"] } });
    expect(error(s, "p2", trade(["c-n1", "c-n2", "c-n3"]))).toBe("NOT_YOUR_TURN");
  });

  it("SPEC-REG-001 CA-7: el contador es de la partida: dos jugadores canjean seguidos → 4 y 6", () => {
    const s = estadoEnTurno({
      duenos: {},
      manos: { p1: ["c-n1", "c-n2", "c-n3"], p2: ["c-s1", "c-s2", "c-s3"] },
    });
    const a = aplicarOk(s, "p1", trade(["c-n1", "c-n2", "c-n3"]), rngFijo([]));
    expect(a.events[0]).toMatchObject({ type: "CARDS_TRADED", armies: 4 });
    const turnoP2 = { ...structuredClone(a.state), currentPlayer: "p2" };
    const b = aplicarOk(turnoP2, "p2", trade(["c-s1", "c-s2", "c-s3"]), rngFijo([]));
    expect(b.events[0]).toMatchObject({ type: "CARDS_TRADED", player: "p2", armies: 6 });
    expect(b.state.tradesCount).toBe(2);
  });

  it("las cartas vuelven al mazo, se baraja todo y el total de cartas se conserva", () => {
    const manos = {
      p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5", "c-n6", "comodin-1"],
      p2: ["c-s1", "c-s2", "c-s3"],
    };
    let s = estadoEnTurno({ duenos: {}, manos });
    const total = todasLasCartas(s);
    expect(total).toHaveLength(20);
    const rng = createRng(42);
    const mazoAntes = s.deck.map((c) => c.id);
    s = aplicarOk(s, "p1", trade(["c-n1", "c-n2", "c-n3"]), rng).state;
    expect(todasLasCartas(s)).toEqual(total);
    // el mazo se barajó completo: no es simplemente el anterior + las 3 al final
    expect(s.deck.map((c) => c.id)).not.toEqual([...mazoAntes, "c-n1", "c-n2", "c-n3"]);
    s = aplicarOk(s, "p1", trade(["c-n4", "c-n5", "comodin-1"]), rng).state;
    expect(todasLasCartas(s)).toEqual(total);
    s = aplicarOk(
      { ...structuredClone(s), currentPlayer: "p2" },
      "p2",
      trade(["c-s1", "c-s2", "c-s3"]),
      rng,
    ).state;
    expect(todasLasCartas(s)).toEqual(total);
    expect(s.deck).toHaveLength(19);
    expect(s.tradesCount).toBe(3);
  });

  it("un rechazo no consume el RNG (Ruling D)", () => {
    const s = estadoEnTurno({ duenos: {}, manos: { p1: ["c-n1", "c-n2", "c-n4"] } });
    expect(error(s, "p1", trade(["c-n1", "c-n2", "c-n4"]))).toBe("INVALID_CARD_SET");
  });
});

describe("PLACE en REINFORCE", () => {
  const base = () => conPendientes(estadoEnTurno({ duenos: { n1: "p1", n2: "p2" } }), "p1", 5);

  it("coloca en un territorio propio, descuenta armiesToPlace y emite ARMIES_PLACED", () => {
    const r = aplicarOk(base(), "p1", { type: "PLACE", territory: "n1", count: 3 }, rngFijo([]));
    expect(r.state.territories.n1?.armies).toBe(4);
    expect(r.state.players.p1?.armiesToPlace).toBe(2);
    expect(r.events).toEqual([{ type: "ARMIES_PLACED", player: "p1", territory: "n1", count: 3 }]);
  });

  it("entradas basura → error sin excepción y estado intacto", () => {
    const s = base();
    for (const count of [0, -1, 1.5, Number.NaN, 6, "2", undefined]) {
      expect(error(s, "p1", { type: "PLACE", territory: "n1", count })).toBe("INVALID_COUNT");
    }
    expect(error(s, "p1", { type: "PLACE", territory: "no-existe", count: 1 })).toBe(
      "INVALID_TERRITORY",
    );
    expect(error(s, "p1", { type: "PLACE", territory: 3, count: 1 })).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", { type: "PLACE", territory: "n2", count: 1 })).toBe("NOT_OWNER");
    expect(error(s, "p2", { type: "PLACE", territory: "n2", count: 1 })).toBe("NOT_YOUR_TURN");
  });

  it("SPEC-REG-001 CA-6: con 5 cartas al inicio del refuerzo, colocar sin canjear se rechaza", () => {
    const s = conPendientes(
      estadoEnTurno({
        duenos: { n1: "p1" },
        manos: { p1: ["c-n1", "c-n2", "c-n3", "c-n4", "c-n5"] },
      }),
      "p1",
      3,
    );
    expect(error(s, "p1", { type: "PLACE", territory: "n1", count: 1 })).toBe("MUST_TRADE_CARDS");
    expect(error(s, "p1", { type: "END_PHASE" })).toBe("MUST_TRADE_CARDS");
    const r = aplicarOk(s, "p1", trade(["c-n1", "c-n2", "c-n3"]), rngFijo([]));
    aplicarOk(r.state, "p1", { type: "PLACE", territory: "n1", count: 1 }, rngFijo([]));
  });

  it("en FORTIFY → WRONG_PHASE; en ATTACK solo con ejércitos por colocar (canje por eliminación)", () => {
    const fortificar = conPendientes(
      estadoEnTurno({ duenos: { n1: "p1" }, fase: "FORTIFY" }),
      "p1",
      2,
    );
    expect(error(fortificar, "p1", { type: "PLACE", territory: "n1", count: 1 })).toBe(
      "WRONG_PHASE",
    );
    const sinPendientes = estadoEnTurno({ duenos: { n1: "p1" }, fase: "ATTACK" });
    expect(error(sinPendientes, "p1", { type: "PLACE", territory: "n1", count: 1 })).toBe(
      "WRONG_PHASE",
    );
    const ataque = conPendientes(sinPendientes, "p1", 2);
    const r = aplicarOk(ataque, "p1", { type: "PLACE", territory: "n1", count: 2 }, rngFijo([]));
    expect(r.state.players.p1?.armiesToPlace).toBe(0);
  });
});

describe("END_PHASE", () => {
  it("desde REINFORCE con todo colocado pasa a ATTACK y emite PHASE_CHANGED", () => {
    const s = estadoEnTurno({ duenos: {} });
    const r = aplicarOk(s, "p1", { type: "END_PHASE" }, rngFijo([]));
    expect(r.state.phase).toBe("ATTACK");
    expect(r.events).toEqual([{ type: "PHASE_CHANGED", phase: "ATTACK", player: "p1" }]);
  });

  it("con ejércitos por colocar → INVALID_COUNT; fuera de turno → NOT_YOUR_TURN", () => {
    const s = conPendientes(estadoEnTurno({ duenos: {} }), "p1", 1);
    expect(error(s, "p1", { type: "END_PHASE" })).toBe("INVALID_COUNT");
    expect(error(s, "p2", { type: "END_PHASE" })).toBe("NOT_YOUR_TURN");
  });

  it("desde FORTIFY se acepta y termina el turno (detalle en fortificacion.test.ts)", () => {
    expect(error(estadoEnTurno({ duenos: {}, fase: "FORTIFY" }), "p1", { type: "END_PHASE" })).toBe(
      null,
    );
  });
});

describe("ola final de arreglos (Fase 0)", () => {
  it("HAND_UPDATED de un canje lleva copias: mutar la mano del evento no cambia el estado", () => {
    const s = estadoEnTurno({
      duenos: { n1: "p1", n2: "p1", n3: "p1" },
      manos: { p1: ["c-n1", "c-n2", "c-n3", "c-s1"] },
    });
    const r = applyAction(s, "p1", trade(["c-n1", "c-n2", "c-n3"], "n1"), rngFijo([]));
    if (!r.ok) throw new Error(r.error);
    const ev = r.privateEvents[0]?.event;
    if (ev?.type !== "HAND_UPDATED") throw new Error("falta HAND_UPDATED");
    const antes = structuredClone(r.state.hands);
    expect(ev.hand).not.toBe(r.state.hands.p1);
    (ev.hand[0] as { symbol: string }).symbol = "wild";
    ev.hand.length = 0;
    expect(r.state.hands).toEqual(antes);
  });
});
