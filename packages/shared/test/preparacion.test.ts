import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameState, PlayerId, TerritoryId } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { ownedBy } from "../src/engine/consultas";
import { createGame, toPublicState } from "../src/engine/partida";
import { reinforcementsFor } from "../src/engine/refuerzo";
import { createRng } from "../src/engine/rng";
import { aplicarOk, configBase, congelar, rngFijo } from "./ayudantes";

const TABLA: Record<number, number> = { 2: 40, 3: 35, 4: 30, 5: 25, 6: 25 };

/** Crea la partida con `n` jugadores (a, b, c, …), los marca listos y aplica START_GAME. */
function iniciar(n: number, cambios: Partial<GameConfig> = {}, semilla = 7) {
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
  return aplicarOk(s, "a", { type: "START_GAME" }, createRng(semilla));
}

/** Código de error de una acción rechazada (o null si se acepta); el estado va congelado. */
function error(state: GameState, p: PlayerId, a: Action): string | null {
  const antes = structuredClone(state);
  const r = applyAction(congelar(state), p, a, rngFijo([]));
  expect(state).toEqual(antes);
  return r.ok ? null : r.error;
}

function cuenta(state: GameState, dueno: PlayerId | "neutral"): number {
  return ownedBy(state, dueno).length;
}

function ejercitosDe(state: GameState, dueno: PlayerId | "neutral"): number {
  return ownedBy(state, dueno).reduce((s, t) => s + (state.territories[t]?.armies ?? 0), 0);
}

function primero(state: GameState, dueno: PlayerId | "neutral"): TerritoryId {
  const t = ownedBy(state, dueno)[0];
  if (t === undefined) throw new Error(`sin territorios de ${dueno}`);
  return t;
}

/** Ejércitos propios que el jugador aún puede colocar en la colocación simultánea. */
function pendientesOcultos(state: GameState, p: PlayerId): number {
  const oculto = state.setup?.hidden[p] ?? {};
  let puestos = 0;
  for (const [t, c] of Object.entries(oculto)) {
    if (state.territories[t]?.owner === p) puestos += c;
  }
  return (state.players[p]?.armiesToPlace ?? 0) - puestos;
}

/** Completa la colocación con acciones válidas hasta salir de SETUP_PLACE. */
function completarColocacion(inicial: GameState) {
  let s = inicial;
  const eventos: { type: string }[] = [];
  const paso = (p: PlayerId, a: Action) => {
    const r = aplicarOk(s, p, a, rngFijo([]));
    s = r.state;
    eventos.push(...r.events);
  };
  let vueltas = 0;
  while (s.status === "SETUP_PLACE") {
    if (++vueltas > 1000) throw new Error("la colocación no termina");
    const setup = s.setup;
    if (!setup) throw new Error("falta setup");
    if (s.config.initialPlacement === "simultaneous") {
      for (const p of s.turnOrder) {
        const propios = pendientesOcultos(s, p);
        if (propios > 0) paso(p, { type: "PLACE", territory: primero(s, p), count: propios });
        const parte = s.setup?.neutralShare?.[p] ?? 0;
        for (let i = 0; i < parte; i++) {
          paso(p, { type: "PLACE_NEUTRAL", territory: primero(s, "neutral") });
        }
        paso(p, { type: "CONFIRM_PLACEMENT" });
      }
    } else {
      const p = s.currentPlayer as PlayerId;
      const dos = s.turnOrder.length === 2;
      const count = dos ? Math.min(2, s.players[p]?.armiesToPlace ?? 0) : 1;
      const debeNeutral = dos && setup.neutralToPlace > 0;
      // Alterna el orden (neutral antes o después de los propios) para probar ambos.
      if (debeNeutral && s.turn % 2 === 0 && vueltas % 2 === 0) {
        paso(p, { type: "PLACE_NEUTRAL", territory: primero(s, "neutral") });
        paso(p, { type: "PLACE", territory: primero(s, p), count });
      } else {
        paso(p, { type: "PLACE", territory: primero(s, p), count });
        if (debeNeutral) paso(p, { type: "PLACE_NEUTRAL", territory: primero(s, "neutral") });
      }
    }
  }
  return { state: s, eventos };
}

/** Comprueba el estado al terminar la preparación. */
function comprobarFinal(s: GameState) {
  expect(s.status).toBe("IN_TURN");
  expect(s.phase).toBe("REINFORCE");
  expect(s.currentPlayer).toBe(s.turnOrder[0]);
  expect(s.turn).toBe(1);
  expect(s.setup).toBeNull();
  for (const t of Object.values(s.territories)) {
    expect(t.owner).not.toBeNull();
    expect(t.armies).toBeGreaterThanOrEqual(1);
  }
  // el primero recibe sus refuerzos del turno 1 (Tarea 6); los demás no tienen pendientes
  const [primero, ...resto] = s.turnOrder as [PlayerId, ...PlayerId[]];
  expect(s.players[primero]?.armiesToPlace).toBe(reinforcementsFor(s, primero).total);
  for (const p of resto) expect(s.players[p]?.armiesToPlace).toBe(0);
}

describe("reparto aleatorio", () => {
  for (const n of [3, 4, 5, 6]) {
    it(`reparte equitativamente con ${n} jugadores en mundo (diferencia máxima 1)`, () => {
      const r = iniciar(n, { mapId: "mundo" });
      const s = r.state;
      const cuentas = s.turnOrder.map((p) => cuenta(s, p));
      expect(cuentas.reduce((a, b) => a + b, 0)).toBe(45);
      expect(Math.max(...cuentas) - Math.min(...cuentas)).toBeLessThanOrEqual(1);
      // en ronda desde turnOrder[0]: los primeros reciben el sobrante
      expect(cuenta(s, s.turnOrder[0] as PlayerId)).toBe(Math.ceil(45 / n));
      for (const t of Object.values(s.territories)) expect(t.armies).toBe(1);
      for (const p of s.turnOrder) {
        expect(s.players[p]?.armiesToPlace).toBe((TABLA[n] as number) - cuenta(s, p));
      }
      const asignado = r.events.find((e) => e.type === "TERRITORIES_ASSIGNED");
      expect(asignado).toBeDefined();
      if (asignado?.type === "TERRITORIES_ASSIGNED") {
        expect(Object.keys(asignado.assignments)).toHaveLength(45);
        for (const [t, p] of Object.entries(asignado.assignments)) {
          expect(s.territories[t]?.owner).toBe(p);
        }
      }
      expect(s.status).toBe("SETUP_PLACE");
      expect(s.currentPlayer).toBeNull(); // simultánea
    });

    it(`los totales iniciales por jugador son los de la tabla con ${n} jugadores`, () => {
      const { state } = completarColocacion(iniciar(n, { mapId: "mundo" }).state);
      for (const p of state.turnOrder) expect(ejercitosDe(state, p)).toBe(TABLA[n]);
      comprobarFinal(state);
    });
  }

  it("usa initialArmies del mapa cuando lo define (prueba con 3 jugadores: 12)", () => {
    const s = iniciar(3).state;
    for (const p of s.turnOrder) {
      expect(s.players[p]?.armiesToPlace).toBe(12 - cuenta(s, p));
    }
  });

  it("con la misma semilla el reparto es el mismo", () => {
    expect(iniciar(4, { mapId: "mundo" }, 99).state).toEqual(
      iniciar(4, { mapId: "mundo" }, 99).state,
    );
  });
});

describe("2 jugadores con neutral", () => {
  it("reparte clasico en 14/14/15 con el neutral en 15 y 1 ejército en cada uno", () => {
    const s = iniciar(2, { mapId: "clasico", initialPlacement: "one-by-one" }).state;
    const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
    expect(cuenta(s, p1)).toBe(14);
    expect(cuenta(s, p2)).toBe(14);
    expect(cuenta(s, "neutral")).toBe(15);
    for (const t of Object.values(s.territories)) expect(t.armies).toBe(1);
    expect(s.players[p1]?.armiesToPlace).toBe(26);
    expect(s.setup?.neutralToPlace).toBe(25);
  });

  it("el reparto es aleatorio en 3 partes aunque la configuración pida draft", () => {
    const s = iniciar(2, { mapId: "clasico", territoryDistribution: "draft" }).state;
    expect(s.status).toBe("SETUP_PLACE");
    expect(cuenta(s, "neutral")).toBe(15);
  });

  it("uno por uno: al final el neutral tiene 40 ejércitos y cada jugador 40", () => {
    const { state } = completarColocacion(
      iniciar(2, { mapId: "clasico", initialPlacement: "one-by-one" }).state,
    );
    expect(ejercitosDe(state, "neutral")).toBe(40);
    for (const p of state.turnOrder) expect(ejercitosDe(state, p)).toBe(40);
    comprobarFinal(state);
  });

  it("simultánea: al final el neutral tiene 40 ejércitos y cada jugador 40", () => {
    const { state } = completarColocacion(iniciar(2, { mapId: "clasico" }).state);
    expect(ejercitosDe(state, "neutral")).toBe(40);
    for (const p of state.turnOrder) expect(ejercitosDe(state, p)).toBe(40);
    comprobarFinal(state);
  });

  it("uno por uno: coloca todos sus propios y su parte de neutrales de una vez; luego pasa el turno", () => {
    const s = iniciar(2, { mapId: "clasico", initialPlacement: "one-by-one" }).state;
    const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
    const n = s.players[p1]?.armiesToPlace as number;
    const parte = s.setup?.neutralShare[p1] as number;
    expect(s.currentPlayer).toBe(p1);
    expect(error(s, p1, { type: "PLACE", territory: primero(s, p1), count: n + 1 })).toBe(
      "INVALID_COUNT",
    );
    const a = aplicarOk(s, p1, { type: "PLACE", territory: primero(s, p1), count: n }, rngFijo([]));
    // faltan sus neutrales: sigue siendo su turno y no puede colocar más propios
    expect(a.state.currentPlayer).toBe(p1);
    expect(error(a.state, p1, { type: "PLACE", territory: primero(s, p1), count: 1 })).toBe(
      "INVALID_COUNT",
    );
    expect(error(a.state, p2, { type: "PLACE", territory: primero(s, p2), count: 1 })).toBe(
      "NOT_YOUR_TURN",
    );
    let r = a;
    for (let k = 0; k < parte; k++) {
      expect(r.state.currentPlayer).toBe(p1);
      r = aplicarOk(
        r.state,
        p1,
        { type: "PLACE_NEUTRAL", territory: primero(s, "neutral") },
        rngFijo([]),
      );
    }
    expect(r.state.currentPlayer).toBe(p2);
    expect(r.state.territories[primero(s, p1)]?.armies).toBe(1 + n);
    expect(r.state.territories[primero(s, "neutral")]?.armies).toBe(1 + parte);
  });

  it("uno por uno: el neutral puede ir antes que los propios; uno de más se rechaza", () => {
    const s = iniciar(2, { mapId: "clasico", initialPlacement: "one-by-one" }).state;
    const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
    const n = primero(s, "neutral");
    const parte = s.setup?.neutralShare[p1] as number;
    expect(error(s, p2, { type: "PLACE_NEUTRAL", territory: n })).toBe("NOT_YOUR_TURN");
    expect(error(s, p1, { type: "PLACE_NEUTRAL", territory: primero(s, p1) })).toBe("NOT_OWNER");
    expect(error(s, p1, { type: "PLACE_NEUTRAL", territory: "no-existe" })).toBe(
      "INVALID_TERRITORY",
    );
    let r = aplicarOk(s, p1, { type: "PLACE_NEUTRAL", territory: n }, rngFijo([]));
    for (let k = 1; k < parte; k++) {
      r = aplicarOk(r.state, p1, { type: "PLACE_NEUTRAL", territory: n }, rngFijo([]));
    }
    expect(r.state.currentPlayer).toBe(p1);
    expect(error(r.state, p1, { type: "PLACE_NEUTRAL", territory: n })).toBe("WRONG_PHASE");
    const todos = s.players[p1]?.armiesToPlace as number;
    const b = aplicarOk(
      r.state,
      p1,
      { type: "PLACE", territory: primero(s, p1), count: todos },
      rngFijo([]),
    );
    expect(b.state.currentPlayer).toBe(p2);
  });

  it("uno por uno: si los jugadores terminan y quedan neutrales, el sistema los reparte en orden de id", () => {
    const base = iniciar(2, { mapId: "prueba", initialPlacement: "one-by-one" }).state;
    const [p1, p2] = base.turnOrder as [PlayerId, PlayerId];
    // Estado ajustado: a cada jugador le queda 1 propio y 1 neutral por colocar; al neutral, 5 en total.
    const s = structuredClone(base);
    (s.players[p1] as { armiesToPlace: number }).armiesToPlace = 1;
    (s.players[p2] as { armiesToPlace: number }).armiesToPlace = 1;
    if (s.setup) {
      s.setup.neutralToPlace = 5;
      s.setup.neutralShare = { [p1]: 1, [p2]: 1 };
    }
    const neutrales = ownedBy(s, "neutral").sort();
    const n0 = neutrales[0] as TerritoryId;

    let r = aplicarOk(s, p1, { type: "PLACE", territory: primero(s, p1), count: 1 }, rngFijo([]));
    r = aplicarOk(r.state, p1, { type: "PLACE_NEUTRAL", territory: n0 }, rngFijo([]));
    r = aplicarOk(r.state, p2, { type: "PLACE", territory: primero(s, p2), count: 1 }, rngFijo([]));
    r = aplicarOk(r.state, p2, { type: "PLACE_NEUTRAL", territory: n0 }, rngFijo([]));
    // quedan 3 neutrales: van uno a uno a los neutrales en orden de id
    const final = r.state;
    expect(final.territories[n0]?.armies).toBe(4);
    expect(final.territories[neutrales[1] as TerritoryId]?.armies).toBe(2);
    expect(final.territories[neutrales[2] as TerritoryId]?.armies).toBe(2);
    expect(ejercitosDe(final, "neutral")).toBe(ejercitosDe(base, "neutral") + 5);
    comprobarFinal(final);
  });

  it("simultánea: cada jugador coloca su parte de neutrales (el primero la mitad redondeada hacia arriba)", () => {
    const s = iniciar(2, { mapId: "clasico" }).state;
    const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
    expect(s.currentPlayer).toBeNull();
    expect(s.setup?.neutralShare).toEqual({ [p1]: 13, [p2]: 12 });
    const n = primero(s, "neutral");
    const a = aplicarOk(s, p2, { type: "PLACE_NEUTRAL", territory: n }, rngFijo([]));
    // oculto hasta revelar: el estado público no cambia
    expect(toPublicState(a.state)).toEqual(toPublicState(s));
    expect(a.events).toEqual([]);
    expect(a.state.setup?.hidden[p2]).toEqual({ [n]: 1 });
    // con sus propios colocados pero sin su parte de neutrales no puede confirmar
    const b = aplicarOk(
      a.state,
      p2,
      { type: "PLACE", territory: primero(s, p2), count: 26 },
      rngFijo([]),
    );
    expect(error(b.state, p2, { type: "CONFIRM_PLACEMENT" })).toBe("INVALID_COUNT");
    let c = b.state;
    for (let i = 0; i < 11; i++) {
      c = aplicarOk(c, p2, { type: "PLACE_NEUTRAL", territory: n }, rngFijo([])).state;
    }
    expect(error(c, p2, { type: "PLACE_NEUTRAL", territory: n })).toBe("WRONG_PHASE");
    expect(error(b.state, p2, { type: "PLACE_NEUTRAL", territory: primero(s, p2) })).toBe(
      "NOT_OWNER",
    );
    const d = aplicarOk(c, p2, { type: "CONFIRM_PLACEMENT" }, rngFijo([]));
    expect(d.state.setup?.confirmed).toEqual([p2]);
    expect(d.state.status).toBe("SETUP_PLACE");
  });
});

describe("draft", () => {
  const cfg: Partial<GameConfig> = {
    territoryDistribution: "draft",
    initialPlacement: "one-by-one",
  };

  it("empieza en SETUP_CLAIM con el primero del orden", () => {
    const r = iniciar(3, cfg);
    expect(r.state.status).toBe("SETUP_CLAIM");
    expect(r.state.currentPlayer).toBe(r.state.turnOrder[0]);
    expect(Object.values(r.state.territories).every((t) => t.owner === null)).toBe(true);
    expect(r.events.some((e) => e.type === "TERRITORIES_ASSIGNED")).toBe(false);
    for (const p of r.state.turnOrder) expect(r.state.players[p]?.armiesToPlace).toBe(12);
  });

  it("CLAIM fuera de turno → NOT_YOUR_TURN; sobre un territorio ocupado → INVALID_TERRITORY", () => {
    const s = iniciar(3, cfg).state;
    const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
    expect(error(s, p2, { type: "CLAIM", territory: "n1" })).toBe("NOT_YOUR_TURN");
    expect(error(s, p1, { type: "CLAIM", territory: "no-existe" })).toBe("INVALID_TERRITORY");
    const a = aplicarOk(s, p1, { type: "CLAIM", territory: "n1" }, rngFijo([]));
    expect(a.state.territories.n1).toEqual({ owner: p1, armies: 1 });
    expect(a.state.players[p1]?.armiesToPlace).toBe(11);
    expect(a.state.currentPlayer).toBe(p2);
    expect(a.events).toEqual([{ type: "ARMIES_PLACED", player: p1, territory: "n1", count: 1 }]);
    expect(error(a.state, p2, { type: "CLAIM", territory: "n1" })).toBe("INVALID_TERRITORY");
    expect(error(a.state, p2, { type: "PLACE", territory: "n1", count: 1 })).toBe("WRONG_PHASE");
  });

  it("al no quedar territorios libres pasa a SETUP_PLACE y luego termina en IN_TURN", () => {
    let s = iniciar(3, cfg).state;
    while (s.status === "SETUP_CLAIM") {
      const libre = Object.keys(s.territories).find((t) => s.territories[t]?.owner === null);
      s = aplicarOk(
        s,
        s.currentPlayer as PlayerId,
        { type: "CLAIM", territory: libre as TerritoryId },
        rngFijo([]),
      ).state;
    }
    expect(s.status).toBe("SETUP_PLACE");
    expect(s.currentPlayer).toBe(s.turnOrder[0]);
    for (const p of s.turnOrder) expect(cuenta(s, p)).toBe(6);
    const { state } = completarColocacion(s);
    for (const p of state.turnOrder) expect(ejercitosDe(state, p)).toBe(12);
    comprobarFinal(state);
  });
});

describe("colocación uno por uno (más de 2 jugadores)", () => {
  const cfg: Partial<GameConfig> = { initialPlacement: "one-by-one" };

  it("coloca todos sus ejércitos de una vez (más es INVALID_COUNT); fuera de turno → NOT_YOUR_TURN", () => {
    const s = iniciar(3, cfg).state;
    const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
    const n = s.players[p1]?.armiesToPlace as number;
    expect(s.currentPlayer).toBe(p1);
    expect(error(s, p1, { type: "PLACE", territory: primero(s, p1), count: n + 1 })).toBe(
      "INVALID_COUNT",
    );
    expect(error(s, p2, { type: "PLACE", territory: primero(s, p2), count: 1 })).toBe(
      "NOT_YOUR_TURN",
    );
    expect(error(s, p1, { type: "PLACE_NEUTRAL", territory: primero(s, p1) })).toBe("WRONG_PHASE");
    expect(error(s, p1, { type: "CONFIRM_PLACEMENT" })).toBe("WRONG_PHASE");
    // En varias veces: el turno pasa solo al colocar el último.
    const a = aplicarOk(s, p1, { type: "PLACE", territory: primero(s, p1), count: 1 }, rngFijo([]));
    expect(a.state.currentPlayer).toBe(p1);
    const b = aplicarOk(
      a.state,
      p1,
      { type: "PLACE", territory: primero(s, p1), count: n - 1 },
      rngFijo([]),
    );
    expect(b.state.currentPlayer).toBe(p2);
    expect(b.state.territories[primero(s, p1)]?.armies).toBe(1 + n);
  });

  it("se salta a quien ya no tiene ejércitos pendientes", () => {
    const base = iniciar(3, cfg).state;
    const [p1, p2, p3] = base.turnOrder as [PlayerId, PlayerId, PlayerId];
    const s = structuredClone(base);
    (s.players[p2] as { armiesToPlace: number }).armiesToPlace = 0;
    const n = s.players[p1]?.armiesToPlace as number;
    const a = aplicarOk(s, p1, { type: "PLACE", territory: primero(s, p1), count: n }, rngFijo([]));
    expect(a.state.currentPlayer).toBe(p3);
  });
});

describe("colocación simultánea", () => {
  it("otro jugador no ve las colocaciones antes de la revelación", () => {
    const s = iniciar(3).state;
    const [p1] = s.turnOrder as [PlayerId];
    const t = primero(s, p1);
    const a = aplicarOk(s, p1, { type: "PLACE", territory: t, count: 2 }, rngFijo([]));
    expect(a.events).toEqual([]);
    expect(toPublicState(a.state)).toEqual(toPublicState(s));
    expect(a.state.territories[t]?.armies).toBe(1);
    expect(a.state.setup?.hidden[p1]).toEqual({ [t]: 2 });
  });

  it("cualquier jugador puede colocar; CONFIRM_PLACEMENT con pendientes → INVALID_COUNT", () => {
    const s = iniciar(3).state;
    const [, , p3] = s.turnOrder as [PlayerId, PlayerId, PlayerId];
    expect(error(s, p3, { type: "CONFIRM_PLACEMENT" })).toBe("INVALID_COUNT");
    const pend = pendientesOcultos(s, p3);
    expect(error(s, p3, { type: "PLACE", territory: primero(s, p3), count: pend + 1 })).toBe(
      "INVALID_COUNT",
    );
    const a = aplicarOk(
      s,
      p3,
      { type: "PLACE", territory: primero(s, p3), count: pend - 1 },
      rngFijo([]),
    );
    expect(error(a.state, p3, { type: "PLACE", territory: primero(s, p3), count: 2 })).toBe(
      "INVALID_COUNT",
    );
    expect(error(a.state, p3, { type: "CONFIRM_PLACEMENT" })).toBe("INVALID_COUNT");
    expect(error(s, p3, { type: "PLACE_NEUTRAL", territory: primero(s, p3) })).toBe("WRONG_PHASE");
  });

  it("al confirmar todos se revelan las colocaciones con ARMIES_PLACED y empieza el turno 1", () => {
    const s = iniciar(3).state;
    const [p1, p2, p3] = s.turnOrder as [PlayerId, PlayerId, PlayerId];
    let r = aplicarOk(
      s,
      p1,
      { type: "PLACE", territory: primero(s, p1), count: pendientesOcultos(s, p1) },
      rngFijo([]),
    );
    r = aplicarOk(r.state, p1, { type: "CONFIRM_PLACEMENT" }, rngFijo([]));
    expect(r.events).toEqual([]);
    expect(error(r.state, p1, { type: "CONFIRM_PLACEMENT" })).toBe("WRONG_PHASE");
    expect(error(r.state, p1, { type: "PLACE", territory: primero(s, p1), count: 1 })).toBe(
      "WRONG_PHASE",
    );
    for (const p of [p2, p3]) {
      r = aplicarOk(
        r.state,
        p,
        { type: "PLACE", territory: primero(s, p), count: pendientesOcultos(s, p) },
        rngFijo([]),
      );
    }
    r = aplicarOk(r.state, p3, { type: "CONFIRM_PLACEMENT" }, rngFijo([]));
    expect(r.state.status).toBe("SETUP_PLACE");
    r = aplicarOk(r.state, p2, { type: "CONFIRM_PLACEMENT" }, rngFijo([]));
    const colocados = r.events.filter((e) => e.type === "ARMIES_PLACED");
    expect(colocados).toHaveLength(3);
    expect(colocados).toContainEqual({
      type: "ARMIES_PLACED",
      player: p1,
      territory: primero(s, p1),
      count: pendientesOcultos(s, p1),
    });
    for (const p of [p1, p2, p3]) expect(ejercitosDe(r.state, p)).toBe(12);
    comprobarFinal(r.state);
  });
});

describe("entradas inválidas en PLACE", () => {
  for (const placement of ["simultaneous", "one-by-one"] as const) {
    it(`count 0, −1, 1.5 o NaN, territorio ajeno o inexistente → error (${placement})`, () => {
      const s = iniciar(3, { initialPlacement: placement }).state;
      const [p1, p2] = s.turnOrder as [PlayerId, PlayerId];
      const t = primero(s, p1);
      for (const count of [0, -1, 1.5, Number.NaN]) {
        expect(error(s, p1, { type: "PLACE", territory: t, count })).toBe("INVALID_COUNT");
      }
      expect(error(s, p1, { type: "PLACE", territory: "x", count: "1" } as unknown as Action)).toBe(
        "INVALID_TERRITORY",
      );
      expect(error(s, p1, { type: "PLACE", territory: t, count: "1" } as unknown as Action)).toBe(
        "INVALID_COUNT",
      );
      expect(error(s, p1, { type: "PLACE", territory: primero(s, p2), count: 1 })).toBe(
        "NOT_OWNER",
      );
      expect(error(s, p1, { type: "PLACE", territory: "no-existe", count: 1 })).toBe(
        "INVALID_TERRITORY",
      );
      expect(error(s, p1, { type: "PLACE", territory: "toString", count: 1 })).toBe(
        "INVALID_TERRITORY",
      );
      expect(error(s, p1, { type: "CLAIM", territory: t })).toBe("WRONG_PHASE");
    });
  }

  it("las acciones de preparación en el lobby → WRONG_PHASE", () => {
    const s = createGame(
      configBase(),
      [
        { id: "a", name: "Ana" },
        { id: "b", name: "Beto" },
      ],
      1,
    );
    expect(error(s, "a", { type: "CLAIM", territory: "n1" })).toBe("WRONG_PHASE");
    expect(error(s, "a", { type: "PLACE", territory: "n1", count: 1 })).toBe("WRONG_PHASE");
    expect(error(s, "a", { type: "PLACE_NEUTRAL", territory: "n1" })).toBe("WRONG_PHASE");
    expect(error(s, "a", { type: "CONFIRM_PLACEMENT" })).toBe("WRONG_PHASE");
  });
});

describe("colocación inicial automática (ADR-0029)", () => {
  for (const n of [2, 3, 4]) {
    it(`con ${n} jugadores START_GAME deja los iniciales colocados y la partida en juego`, () => {
      const turnos = iniciar(n, { initialPlacement: "one-by-one" }).state;
      const auto = iniciar(n, { initialPlacement: "automatic" });
      expect(auto.state.status).toBe("IN_TURN");
      expect(auto.events.some((e) => e.type === "ARMIES_PLACED")).toBe(true);
      for (const p of turnos.turnOrder) {
        // Lo que por turnos habría que colocar (ejércitos en el mapa + pendientes) queda ya en el mapa.
        const esperado =
          ownedBy(turnos, p).reduce((a, t) => a + (turnos.territories[t]?.armies ?? 0), 0) +
          (turnos.players[p]?.armiesToPlace ?? 0);
        const puesto = ownedBy(auto.state, p).reduce(
          (a, t) => a + (auto.state.territories[t]?.armies ?? 0),
          0,
        );
        expect(puesto).toBe(esperado);
      }
    });
  }
});

describe("colocación inicial automática: reparto parejo", () => {
  for (const n of [3, 4, 6]) {
    it(`con ${n} jugadores ningún territorio acumula más del triple del promedio de su dueño`, () => {
      const auto = iniciar(n, { initialPlacement: "automatic" }).state;
      for (const p of auto.turnOrder) {
        const mios = ownedBy(auto, p).map((t) => auto.territories[t]?.armies ?? 0);
        const promedio = mios.reduce((a, b) => a + b, 0) / mios.length;
        expect(Math.max(...mios)).toBeLessThanOrEqual(Math.ceil(promedio * 3));
        expect(Math.min(...mios)).toBeGreaterThanOrEqual(1);
      }
    });
  }
});

describe("UNPLACE: retirar lo colocado", () => {
  for (const placement of ["one-by-one", "simultaneous"] as const) {
    it(`devuelve lo propio y lo neutral, y solo lo que puso uno mismo (${placement})`, () => {
      const s = iniciar(2, { initialPlacement: placement }).state;
      const p = s.turnOrder[0] as PlayerId;
      const rival = s.turnOrder[1] as PlayerId;
      const [t, n] = [primero(s, p), primero(s, "neutral")];
      const quitar = (territory: TerritoryId, count: number): Action => ({
        type: "UNPLACE",
        territory,
        count,
      });
      expect(error(s, p, quitar(t, 1))).toBe("INVALID_COUNT"); // aún no puso nada
      let x = aplicarOk(s, p, { type: "PLACE", territory: t, count: 3 }, rngFijo([])).state;
      x = aplicarOk(x, p, { type: "PLACE_NEUTRAL", territory: n }, rngFijo([])).state;
      for (const c of [0, -1, 1.5, 4]) expect(error(x, p, quitar(t, c))).toBe("INVALID_COUNT");
      expect(error(x, p, quitar("toString", 1))).toBe("INVALID_TERRITORY");
      expect(error(x, rival, quitar(t, 1))).toBe(
        placement === "one-by-one" ? "NOT_YOUR_TURN" : "INVALID_COUNT",
      );
      x = aplicarOk(x, p, quitar(t, 3), rngFijo([])).state;
      x = aplicarOk(x, p, quitar(n, 1), rngFijo([])).state;
      expect(x.territories).toEqual(s.territories);
      expect(x.players).toEqual(s.players);
      expect(x.setup).toEqual(s.setup);
    });
  }

  it("terminado el turno de colocación ya no se puede retirar", () => {
    const s = iniciar(3, { initialPlacement: "one-by-one" }).state;
    const p = s.currentPlayer as PlayerId;
    const t = primero(s, p);
    const count = s.players[p]?.armiesToPlace ?? 0;
    const x = aplicarOk(s, p, { type: "PLACE", territory: t, count }, rngFijo([])).state;
    expect(error(x, p, { type: "UNPLACE", territory: t, count: 1 })).toBe("NOT_YOUR_TURN");
  });
});

describe("SET_DEFENDER_DICE: el anfitrión cambia los dados del defensor en vivo", () => {
  it("solo el anfitrión, y se aplica sin tocar lo demás", () => {
    const s = iniciar(3, { initialPlacement: "automatic", defenderDice: "auto-max" }).state;
    const anfitrion = s.turnOrder.find((p) => s.players[p]?.isHost) as PlayerId;
    const otro = s.turnOrder.find((p) => p !== anfitrion) as PlayerId;
    const cambio: Action = { type: "SET_DEFENDER_DICE", mode: "defender-chooses" };
    expect(error(s, otro, cambio)).toBe("NOT_HOST");
    const x = aplicarOk(s, anfitrion, cambio, rngFijo([])).state;
    expect(x.config.defenderDice).toBe("defender-chooses");
    expect(x.config.initialPlacement).toBe("automatic");
    expect(x.territories).toEqual(s.territories);
  });
});
