// Pruebas de la fase de fortificación y del fin de turno (SPEC-REG-001 §5.7 y §6).
import { describe, expect, it } from "vitest";
import type { Action, GameState, Phase, PlayerId, TerritoryId } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { endTurn } from "../src/engine/fortificacion";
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
 * Estado de 3 jugadores con turno de `p1` en la fase indicada (FORTIFY por defecto).
 * `p1` tiene la cadena n1–n2–n3–e1 y además s6, aislado (sus vecinos s3 y s5 son de otros).
 * `p2` tiene n4, n5 y n6; `p3` el resto.
 */
function partida(
  opts: { fase?: Phase; ejercitos?: Record<TerritoryId, number>; actual?: PlayerId } = {},
): GameState {
  return estadoEnTurno({
    jugadores: 3,
    duenos: duenos("p3", {
      n1: "p1",
      n2: "p1",
      n3: "p1",
      e1: "p1",
      s6: "p1",
      n4: "p2",
      n5: "p2",
      n6: "p2",
    }),
    ejercitos: opts.ejercitos ?? { n1: 5, n2: 1, n3: 1, e1: 1, s6: 4, n4: 3 },
    fase: opts.fase ?? "FORTIFY",
    actual: opts.actual ?? "p1",
  });
}

/** Copia del estado con campos cambiados. */
function con(s: GameState, cambios: Partial<GameState>): GameState {
  return { ...structuredClone(s), ...cambios };
}

/** Copia del estado con campos de un jugador cambiados. */
function conJugador(
  s: GameState,
  p: PlayerId,
  cambios: Partial<GameState["players"][string]>,
): GameState {
  const c = structuredClone(s);
  c.players[p] = { ...(c.players[p] as GameState["players"][string]), ...cambios };
  return c;
}

/** Código de error de una acción rechazada; comprueba que el estado (congelado) no cambia y que no se consume azar. */
function error(state: GameState, p: PlayerId, a: unknown): string | null {
  const antes = structuredClone(state);
  const r = applyAction(congelar(state), p, a as Action, rngProhibido());
  expect(state).toEqual(antes);
  return r.ok ? null : r.error;
}

function fortificar(from: unknown, to: unknown, count: unknown): Action {
  return { type: "FORTIFY", from, to, count } as Action;
}

const FIN: Action = { type: "END_PHASE" };

describe("FORTIFY", () => {
  it("mueve los ejércitos, emite ARMIES_MOVED (fortify) y termina el turno", () => {
    const s = partida();
    const r = aplicarOk(s, "p1", fortificar("n1", "e1", 3), rngProhibido(), 1000);
    expect(r.state.territories.n1?.armies).toBe(2);
    expect(r.state.territories.e1?.armies).toBe(4);
    expect(r.events[0]).toEqual({
      type: "ARMIES_MOVED",
      from: "n1",
      to: "e1",
      count: 3,
      reason: "fortify",
    });
    // Ya es el turno del siguiente jugador.
    expect(r.state.currentPlayer).toBe("p2");
    expect(r.state.phase).toBe("REINFORCE");
    expect(r.state.turn).toBe(2);
    expect(r.state.turnDeadline).toBe(1000 + 120 * 1000);
    expect(r.state.fortifiedThisTurn).toBe(false);
    expect(r.events.map((e) => e.type)).toEqual([
      "ARMIES_MOVED",
      "TURN_STARTED",
      "PHASE_CHANGED",
      "REINFORCEMENTS_GRANTED",
    ]);
    expect(r.events[1]).toEqual({ type: "TURN_STARTED", player: "p2", turn: 2, deadline: 121000 });
    expect(r.state.players.p2?.armiesToPlace).toBe(3);
  });

  it("puede dejar exactamente 1 ejército en el origen", () => {
    const r = aplicarOk(partida(), "p1", fortificar("n1", "n2", 4), rngProhibido());
    expect(r.state.territories.n1?.armies).toBe(1);
    expect(r.state.territories.n2?.armies).toBe(5);
  });

  it("SPEC-REG-001 CA-9: fortificar hacia un territorio propio sin cadena propia que lo una se rechaza", () => {
    // s6 es de p1, pero entre n1 y s6 solo hay territorios ajenos.
    expect(error(partida(), "p1", fortificar("n1", "s6", 1))).toBe("NOT_CONNECTED");
    expect(error(partida(), "p1", fortificar("s6", "n1", 1))).toBe("NOT_CONNECTED");
  });

  it("una sola fortificación por turno: después de fortificar ya es el turno del siguiente", () => {
    const r = aplicarOk(partida(), "p1", fortificar("n1", "n2", 1), rngProhibido());
    expect(r.state.currentPlayer).toBe("p2");
    expect(error(r.state, "p1", fortificar("n2", "n1", 1))).toBe("NOT_YOUR_TURN");
  });

  it("territorios inexistentes, ajenos o repetidos se rechazan", () => {
    const s = partida();
    expect(error(s, "p1", fortificar("zz", "n2", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", fortificar("n1", "zz", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", fortificar(5, "n2", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", fortificar("n1", null, 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", fortificar("toString", "n2", 1))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", fortificar("n4", "n1", 1))).toBe("NOT_OWNER");
    expect(error(s, "p1", fortificar("n1", "n4", 1))).toBe("NOT_OWNER");
    expect(error(s, "p1", fortificar("n1", "n1", 1))).toBe("INVALID_TERRITORY");
  });

  it("count fuera de 1..origen−1 o no entero → INVALID_COUNT", () => {
    const s = partida();
    for (const count of [0, -1, 5, 6, 1.5, Number.NaN, Infinity, "2", null, undefined]) {
      expect(error(s, "p1", fortificar("n1", "n2", count))).toBe("INVALID_COUNT");
    }
    // Desde un territorio con 1 ejército no se puede mover nada.
    expect(error(s, "p1", fortificar("n2", "n1", 1))).toBe("INVALID_COUNT");
  });

  it("jugador o fase equivocados", () => {
    expect(error(partida(), "p2", fortificar("n4", "n5", 1))).toBe("NOT_YOUR_TURN");
    expect(error(partida({ fase: "REINFORCE" }), "p1", fortificar("n1", "n2", 1))).toBe(
      "WRONG_PHASE",
    );
  });

  it("desde ATTACK pasa la fase implícitamente, sin PHASE_CHANGED a FORTIFY", () => {
    const r = aplicarOk(
      partida({ fase: "ATTACK" }),
      "p1",
      fortificar("n1", "n2", 2),
      rngProhibido(),
    );
    expect(r.state.territories.n2?.armies).toBe(3);
    expect(r.state.currentPlayer).toBe("p2");
    expect(r.events).not.toContainEqual({ type: "PHASE_CHANGED", phase: "FORTIFY", player: "p1" });
    expect(r.events.map((e) => e.type)).toEqual([
      "ARMIES_MOVED",
      "TURN_STARTED",
      "PHASE_CHANGED",
      "REINFORCEMENTS_GRANTED",
    ]);
  });

  it("desde ATTACK con algo pendiente se rechaza", () => {
    const s = partida({ fase: "ATTACK" });
    const conquista = con(s, {
      pendingConquestMove: { from: "n1", to: "n2", min: 1, max: 4 },
    } as Partial<GameState>);
    expect(error(conquista, "p1", fortificar("n1", "e1", 1))).toBe("PENDING_CONQUEST_MOVE");
    expect(error(conJugador(s, "p1", { armiesToPlace: 2 }), "p1", fortificar("n1", "e1", 1))).toBe(
      "INVALID_COUNT",
    );
    const mano = estadoEnTurno({
      jugadores: 3,
      duenos: duenos("p3", { n1: "p1", n2: "p1" }),
      ejercitos: { n1: 5 },
      fase: "ATTACK",
      manos: { p1: ["c-n3", "c-n4", "c-n5", "c-n6", "c-s1"] },
    });
    expect(
      error(con(mano, { tradeRequiredByElimination: true }), "p1", fortificar("n1", "n2", 1)),
    ).toBe("MUST_TRADE_CARDS");
  });
});

describe("fin de turno", () => {
  it("END_PHASE desde FORTIFY termina el turno sin consumir azar", () => {
    const r = aplicarOk(partida(), "p1", FIN, rngProhibido(), 500);
    expect(r.state.currentPlayer).toBe("p2");
    expect(r.state.phase).toBe("REINFORCE");
    expect(r.state.turn).toBe(2);
    expect(r.state.round).toBe(0);
    expect(r.events[0]).toEqual({ type: "TURN_STARTED", player: "p2", turn: 2, deadline: 120500 });
    expect(r.privateEvents).toEqual([]);
  });

  it("END_PHASE desde FORTIFY de otro jugador → NOT_YOUR_TURN", () => {
    expect(error(partida(), "p2", FIN)).toBe("NOT_YOUR_TURN");
  });

  it("END_PHASE desde ATTACK con conquista pendiente → PENDING_CONQUEST_MOVE", () => {
    const s = con(partida({ fase: "ATTACK" }), {
      pendingConquestMove: { from: "n1", to: "n2", min: 1, max: 4 },
    } as Partial<GameState>);
    expect(error(s, "p1", FIN)).toBe("PENDING_CONQUEST_MOVE");
  });

  it("SPEC-REG-001 CA-8: con dos conquistas en el turno, al terminarlo se roba exactamente 1 carta", () => {
    const s = estadoEnTurno({
      jugadores: 3,
      duenos: duenos("p3", { n1: "p1", n4: "p1", n2: "p2", n5: "p2", n6: "p2" }),
      ejercitos: { n1: 6, n4: 6, n2: 1, n5: 1 },
      fase: "ATTACK",
    });
    const mazo = s.deck.length;
    const primera = s.deck[0];
    let r = aplicarOk(
      s,
      "p1",
      { type: "ATTACK", from: "n1", to: "n2", dice: 3 },
      rngFijo([6, 5, 4, 1]),
    );
    r = aplicarOk(r.state, "p1", { type: "MOVE_AFTER_CONQUEST", count: 3 }, rngProhibido());
    r = aplicarOk(
      r.state,
      "p1",
      { type: "ATTACK", from: "n4", to: "n5", dice: 3 },
      rngFijo([6, 5, 4, 1]),
    );
    r = aplicarOk(r.state, "p1", { type: "MOVE_AFTER_CONQUEST", count: 3 }, rngProhibido());
    r = aplicarOk(r.state, "p1", FIN, rngProhibido()); // ATTACK → FORTIFY
    r = aplicarOk(r.state, "p1", FIN, rngProhibido()); // fin del turno
    expect(r.state.hands.p1).toEqual([primera]);
    expect(r.state.deck).toHaveLength(mazo - 1);
    expect(r.events.filter((e) => e.type === "CARD_AWARDED")).toEqual([
      { type: "CARD_AWARDED", player: "p1" },
    ]);
    expect(r.events[0]).toEqual({ type: "CARD_AWARDED", player: "p1" });
    expect(r.privateEvents).toEqual([
      { player: "p1", event: { type: "CARD_DRAWN", card: primera } },
    ]);
    expect(r.state.currentPlayer).toBe("p2");
    expect(r.state.conqueredThisTurn).toBe(false);
  });

  it("fortificar tras conquistar también roba la carta del turno", () => {
    const s = con(partida(), { conqueredThisTurn: true });
    const primera = s.deck[0];
    const r = aplicarOk(s, "p1", fortificar("n1", "n2", 1), rngProhibido());
    expect(r.state.hands.p1).toEqual([primera]);
    expect(r.events.map((e) => e.type)).toEqual([
      "ARMIES_MOVED",
      "CARD_AWARDED",
      "TURN_STARTED",
      "PHASE_CHANGED",
      "REINFORCEMENTS_GRANTED",
    ]);
  });

  it("el turno salta a los jugadores eliminados", () => {
    const s = conJugador(partida(), "p2", { eliminated: true });
    const r = aplicarOk(s, "p1", FIN, rngProhibido());
    expect(r.state.currentPlayer).toBe("p3");
    expect(r.state.round).toBe(0);
  });

  it("round sube al volver al primero de turnOrder", () => {
    const r = aplicarOk(partida({ actual: "p3" }), "p3", FIN, rngProhibido());
    expect(r.state.currentPlayer).toBe("p1");
    expect(r.state.round).toBe(1);
    expect(r.state.turn).toBe(2);
  });

  it("si el primero de turnOrder está eliminado, la ronda cierra al llegar al primero de los activos", () => {
    const s = conJugador(partida({ actual: "p3" }), "p1", { eliminated: true });
    const r = aplicarOk(s, "p3", FIN, rngProhibido());
    expect(r.state.currentPlayer).toBe("p2");
    expect(r.state.round).toBe(1);
  });

  it("con el mazo vacío, terminar el turno tras conquistar no roba carta", () => {
    const s = con(partida(), { conqueredThisTurn: true, deck: [] });
    const mano = structuredClone(s.hands.p1);
    const r = aplicarOk(s, "p1", FIN, rngProhibido());
    expect(r.events.some((e) => e.type === "CARD_AWARDED")).toBe(false);
    expect(r.privateEvents).toEqual([]);
    expect(r.state.hands.p1).toEqual(mano);
    expect(r.state.deck).toEqual([]);
    expect(r.state.currentPlayer).toBe("p2");
  });

  it("si checkRoundEnd termina la partida (turn-limit), endTurn se detiene sin empezar otro turno", () => {
    const base = partida({ actual: "p3" });
    const s = con(base, { config: { ...base.config, mode: { type: "turn-limit", rounds: 1 } } });
    const r = aplicarOk(s, "p3", FIN, rngProhibido());
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.round).toBe(1);
    expect(r.state.currentPlayer).toBe("p3");
    expect(r.state.turn).toBe(s.turn);
    // p3 tiene 10 territorios; p1, 5; p2, 3.
    expect(r.events).toEqual([{ type: "GAME_OVER", winner: "p3", reason: "turn-limit" }]);
    expect(error(r.state, "p1", FIN)).toBe("INVALID_ACTION");
  });

  it("endTurn no consume azar ni muta el estado y no toca turn (lo incrementa startTurn)", () => {
    const s = congelar(partida({ actual: "p2" }));
    const r = endTurn(s, rngProhibido(), 0);
    expect(r.state.currentPlayer).toBe("p3");
    expect(r.state.turn).toBe(s.turn + 1); // solo el +1 de startTurn
    expect(r.state.round).toBe(0);
  });
});
