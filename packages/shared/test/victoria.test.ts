// Pruebas de los modos de juego y las condiciones de victoria (SPEC-REG-003): regla común,
// misiones secretas, cuartel general y límite de rondas.
import { describe, expect, it } from "vitest";
import type {
  Action,
  GameConfig,
  GameEvent,
  GameMode,
  GameState,
  Mission,
  PlayerId,
  PrivateEvent,
  Rng,
  TerritoryId,
} from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { createGame, toPublicState, validateConfig } from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import { RITMO_NORMAL, duracionInicio } from "../src/engine/presentacion";
import { getMap } from "../src/maps/registro";
import {
  checkRoundEnd,
  checkVictory,
  hqTarget,
  missionProgress,
  repartirMisiones,
} from "../src/engine/victoria";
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

const SECRETAS: GameMode = { type: "secret-missions" };

const OCUPAR_10: Mission = { id: "p-ocupar-10", type: "occupy-territories", count: 10 };
const NORTE_SUR: Mission = {
  id: "p-norte-sur",
  type: "conquer-continents",
  continents: ["norte", "sur"],
};
const ESTE_1: Mission = {
  id: "p-este-1",
  type: "conquer-continents",
  continents: ["este"],
  plusAny: 1,
};
const FORTIFICAR_8: Mission = {
  id: "p-fortificar-8",
  type: "occupy-fortified",
  count: 8,
  minArmies: 2,
};

function eliminar(target: PlayerId): Mission {
  return { id: `eliminar-${target}`, type: "eliminate-player", target };
}

/** Copia del estado con campos cambiados. */
function con(s: GameState, cambios: Partial<GameState>): GameState {
  return { ...structuredClone(s), ...cambios };
}

/** Copia del estado con jugadores marcados como eliminados. */
function conEliminados(s: GameState, ...ps: PlayerId[]): GameState {
  const c = structuredClone(s);
  for (const p of ps)
    c.players[p] = { ...(c.players[p] as GameState["players"][string]), eliminated: true };
  return c;
}

function atacar(from: TerritoryId, to: TerritoryId, dice: 1 | 2 | 3): Action {
  return { type: "ATTACK", from, to, dice };
}

function elegirHq(territory: unknown): Action {
  return { type: "CHOOSE_HQ", territory } as Action;
}

/** Código de error de una acción rechazada; comprueba que el estado (congelado) no cambia y que no se consume azar. */
function error(state: GameState, p: PlayerId, a: Action): string | null {
  const antes = structuredClone(state);
  const r = applyAction(congelar(state), p, a, rngProhibido());
  expect(state).toEqual(antes);
  return r.ok ? null : r.error;
}

/** RNG cuyo shuffle devuelve los elementos en el orden de los índices dados (el resto, igual que rngFijo). */
function rngConOrden(orden: number[]): Rng {
  const base = rngFijo([]);
  return {
    ...base,
    shuffle: <T>(xs: readonly T[]): T[] => orden.map((i) => xs[i] as T),
  };
}

// --- Partidas completas desde el lobby ---

/** Ejércitos propios que el jugador aún puede colocar en la colocación simultánea. */
function pendientesOcultos(state: GameState, p: PlayerId): number {
  const oculto = state.setup?.hidden[p] ?? {};
  let puestos = 0;
  for (const [t, c] of Object.entries(oculto)) {
    if (state.territories[t]?.owner === p) puestos += c;
  }
  return (state.players[p]?.armiesToPlace ?? 0) - puestos;
}

/**
 * Crea una partida de `n` jugadores (a, b, c, …) con el modo dado, la empieza y completa la
 * colocación simultánea. Devuelve el estado al salir de SETUP_PLACE y todos los eventos.
 */
function prepararPartida(
  n: number,
  mode: GameMode,
  semilla = 7,
  now = 0,
  colocarTrasCapital = false,
) {
  const jugadores = Array.from({ length: n }, (_, i) => ({
    id: String.fromCharCode(97 + i),
    name: `Jugador ${i + 1}`,
  }));
  const rng = createRng(semilla);
  let s = createGame(
    configBase({ maxPlayers: n as GameConfig["maxPlayers"], mode }),
    jugadores,
    semilla,
  );
  const eventos: GameEvent[] = [];
  const privados: { player: PlayerId; event: PrivateEvent }[] = [];
  const paso = (p: PlayerId, a: Action) => {
    const r = aplicarOk(s, p, a, rng, now);
    s = r.state;
    eventos.push(...r.events);
    privados.push(...r.privateEvents);
  };
  for (const j of jugadores.slice(1)) paso(j.id, { type: "SET_READY", ready: true });
  paso("a", { type: "START_GAME" });
  // En Cuartel General la capital se elige antes de colocar.
  if (s.status === "SETUP_HQ" && colocarTrasCapital) {
    for (const p of s.turnOrder) {
      const t = Object.keys(s.territories).find((x) => s.territories[x]?.owner === p);
      paso(p, { type: "CHOOSE_HQ", territory: t as string });
    }
  }
  while (s.status === "SETUP_PLACE") {
    for (const p of s.turnOrder) {
      const propios = pendientesOcultos(s, p);
      const territorio = Object.keys(s.territories).find((t) => s.territories[t]?.owner === p);
      if (propios > 0 && territorio)
        paso(p, { type: "PLACE", territory: territorio, count: propios });
      paso(p, { type: "CONFIRM_PLACEMENT" });
    }
  }
  return { state: s, eventos, privados };
}

// --- Regla común ---

describe("regla común: conquista mundial", () => {
  it("controlar todo gana también en modo misiones, con razón world-conquest y revelando las misiones", () => {
    const misiones = { p1: OCUPAR_10, p2: NORTE_SUR, p3: ESTE_1 };
    const base = estadoEnTurno({
      duenos: duenos("p1", { n2: "p2" }),
      ejercitos: { n1: 4, n2: 1 },
      fase: "ATTACK",
      config: { mode: SECRETAS },
    });
    // Al quedarse con todo, p1 también cumpliría su misión: la regla común se evalúa primero.
    const s = con(conEliminados(base, "p3"), {
      missions: { ...misiones, p1: NORTE_SUR, p2: OCUPAR_10 },
    });
    const r = aplicarOk(s, "p1", atacar("n1", "n2", 3), rngFijo([6, 5, 4, 1]));
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.events.at(-1)).toEqual({
      type: "GAME_OVER",
      winner: "p1",
      reason: "world-conquest",
      missions: { p1: NORTE_SUR, p2: OCUPAR_10, p3: ESTE_1 },
    });
  });

  it("controlar todos los territorios no neutrales gana aunque los demás no estén marcados como eliminados", () => {
    const s = estadoEnTurno({ duenos: duenos("p1", { n1: "neutral" }), actual: "p2" });
    const v = checkVictory(s);
    expect(v.state.status).toBe("GAME_OVER");
    expect(v.events).toEqual([{ type: "GAME_OVER", winner: "p1", reason: "world-conquest" }]);
    expect(v.state.lastWinner).toEqual({ winner: "p1", reason: "world-conquest" });
  });

  it("sin ninguna condición cumplida devuelve el mismo estado y ningún evento", () => {
    const s = estadoEnTurno({ duenos: {} });
    const v = checkVictory(s);
    expect(v.state).toBe(s);
    expect(v.events).toEqual([]);
  });
});

// --- Misiones secretas ---

describe("misiones secretas: victoria", () => {
  /**
   * Mapa clásico, 3 jugadores. p1 tiene América del Norte, América del Sur, Europa, Magreb,
   * Egipto y África Occidental (23); p2 el resto de África y Oceanía; p3 Asia.
   */
  function clasico23(): GameState {
    const p1 = [
      ...["alaska", "artico", "groenlandia", "canada-oeste", "ontario", "canada-este"],
      ...["eeuu-oeste", "eeuu-este", "mexico"],
      ...["norte-andino", "andes-centrales", "brasil", "cono-sur"],
      ...["islandia", "islas-britanicas", "escandinavia", "europa-occidental"],
      ...["europa-central", "europa-sur", "europa-oriental"],
      ...["magreb", "egipto", "africa-occidental"],
    ];
    const p2 = [
      ...["africa-central", "africa-oriental", "africa-austral", "madagascar"],
      ...[
        "insulindia",
        "nueva-guinea",
        "australia-occidental",
        "australia-oriental",
        "nueva-zelanda",
      ],
    ];
    const p3 = [
      ...["medio-oriente", "asia-central", "urales", "siberia", "siberia-oriental"],
      ...["lejano-oriente", "mongolia", "china", "japon", "india", "sudeste-asiatico"],
    ];
    const d: Record<TerritoryId, Dueno> = {};
    for (const t of p1) d[t] = "p1";
    for (const t of p2) d[t] = "p2";
    for (const t of p3) d[t] = "p3";
    const s = estadoEnTurno({
      mapa: "clasico",
      duenos: d,
      ejercitos: { "africa-occidental": 4 },
      fase: "ATTACK",
      config: { mode: SECRETAS },
    });
    return con(s, {
      missions: {
        p1: { id: "c-ocupar-24", type: "occupy-territories", count: 24 },
        p2: { id: "c-an-af", type: "conquer-continents", continents: ["america-norte", "africa"] },
        p3: { id: "c-eu-af", type: "conquer-continents", continents: ["europa", "africa"] },
      },
    });
  }

  it("SPEC-REG-003 CA-1: con occupy-territories 24, al conquistar el territorio 24 la partida termina en ese momento", () => {
    const s = clasico23();
    expect(checkVictory(s).events).toEqual([]); // con 23 no gana
    const r = aplicarOk(
      s,
      "p1",
      atacar("africa-occidental", "africa-central", 3),
      rngFijo([6, 5, 4, 1]),
    );
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.lastWinner).toEqual({ winner: "p1", reason: "mission" });
    expect(r.events.slice(-2)).toEqual([
      {
        type: "ARMIES_MOVED",
        from: "africa-occidental",
        to: "africa-central",
        count: 1,
        reason: "conquest",
      },
      { type: "GAME_OVER", winner: "p1", reason: "mission", missions: s.missions },
    ]);
  });

  it("foco 4: la conquista que cumple la misión deja GAME_OVER sin pendientes y la siguiente acción → INVALID_ACTION", () => {
    const r = aplicarOk(
      clasico23(),
      "p1",
      atacar("africa-occidental", "africa-central", 3),
      rngFijo([6, 5, 4, 1]),
    );
    expect(r.state.pendingConquestMove).toBeNull();
    expect(r.state.pendingAttack).toBeNull();
    expect(r.state.pendingDefense).toBeNull();
    expect(Object.values(r.state.territories).every((t) => t.armies >= 1)).toBe(true);
    expect(error(r.state, "p1", { type: "MOVE_AFTER_CONQUEST", count: 3 })).toBe("INVALID_ACTION");
    expect(error(r.state, "p1", { type: "END_PHASE" })).toBe("INVALID_ACTION");
    expect(error(r.state, "p2", { type: "END_PHASE" })).toBe("INVALID_ACTION");
  });

  it("foco 4: también termina si la conquista llega por DEFEND (defender-chooses)", () => {
    const s = con(clasico23(), {});
    s.config = { ...s.config, defenderDice: "defender-chooses" };
    const pedido = aplicarOk(
      s,
      "p1",
      atacar("africa-occidental", "africa-central", 3),
      rngProhibido(),
    );
    expect(pedido.state.pendingAttack).not.toBeNull();
    const r = aplicarOk(pedido.state, "p2", { type: "DEFEND", dice: 1 }, rngFijo([6, 5, 4, 1]));
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.lastWinner).toEqual({ winner: "p1", reason: "mission" });
    expect(r.state.pendingConquestMove).toBeNull();
    expect(error(r.state, "p1", { type: "END_PHASE" })).toBe("INVALID_ACTION");
  });

  it("SPEC-REG-003 CA-2: si B elimina a C en su turno y la misión de A es eliminar a C, A gana en ese momento", () => {
    const base = estadoEnTurno({
      duenos: duenos("p1", { s2: "p2", n1: "p2", s1: "p3" }),
      ejercitos: { s2: 4, s1: 1 },
      fase: "ATTACK",
      actual: "p2",
      config: { mode: SECRETAS },
    });
    const s = con(base, { missions: { p1: eliminar("p3"), p2: OCUPAR_10, p3: NORTE_SUR } });
    const r = aplicarOk(s, "p2", atacar("s2", "s1", 3), rngFijo([6, 5, 4, 1]));
    expect(r.events.some((e) => e.type === "PLAYER_ELIMINATED" && e.player === "p3")).toBe(true);
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.events.at(-1)).toEqual({
      type: "GAME_OVER",
      winner: "p1",
      reason: "mission",
      missions: { p1: eliminar("p3"), p2: OCUPAR_10, p3: NORTE_SUR },
    });
  });

  it("si cumplen varios a la vez gana el jugador activo; si no está entre ellos, el primero en turnOrder", () => {
    const base = conEliminados(
      estadoEnTurno({ jugadores: 4, duenos: {}, config: { mode: SECRETAS } }),
      "p4",
    );
    const misiones = {
      p1: eliminar("p4"),
      p2: { id: "uno", type: "occupy-territories", count: 1 } as Mission,
      p3: NORTE_SUR,
      p4: OCUPAR_10,
    };
    const conP2 = checkVictory(con(base, { missions: misiones, currentPlayer: "p2" }));
    expect(conP2.state.lastWinner).toEqual({ winner: "p2", reason: "mission" });
    const conP3 = checkVictory(con(base, { missions: misiones, currentPlayer: "p3" }));
    expect(conP3.state.lastWinner).toEqual({ winner: "p1", reason: "mission" });
  });

  it("un jugador eliminado no gana aunque su misión esté cumplida", () => {
    const base = conEliminados(
      estadoEnTurno({ duenos: {}, config: { mode: SECRETAS } }),
      "p2",
      "p3",
    );
    // Solo queda p1 activo: gana por la regla común, no p2 por su misión.
    const s = con(base, { missions: { p1: NORTE_SUR, p2: eliminar("p3"), p3: OCUPAR_10 } });
    expect(checkVictory(s).state.lastWinner).toEqual({ winner: "p1", reason: "world-conquest" });

    const cuatro = conEliminados(
      estadoEnTurno({ jugadores: 4, duenos: {}, config: { mode: SECRETAS } }),
      "p2",
      "p3",
    );
    const s4 = con(cuatro, {
      missions: { p1: NORTE_SUR, p2: eliminar("p3"), p3: OCUPAR_10, p4: ESTE_1 },
    });
    expect(checkVictory(s4).events).toEqual([]);
  });

  it("occupy-fortified se evalúa con el mínimo de la conquista ya movido", () => {
    // p1: n1…n6, s1 y s2 con 2 → 8 con 2+ antes de mover (n3 es el origen).
    // Al conquistar e1 con 1 dado se mueve 1: n3 queda con 1 y e1 con 1 → 7.
    const base = estadoEnTurno({
      duenos: duenos("p2", {
        n1: "p1",
        n2: "p1",
        n3: "p1",
        n4: "p1",
        n5: "p1",
        n6: "p1",
        s1: "p1",
        s2: "p1",
        s3: "p3",
      }),
      ejercitos: { n1: 2, n2: 2, n3: 2, n4: 2, n5: 2, n6: 2, s1: 2, s2: 2, e1: 1 },
      fase: "ATTACK",
      config: { mode: SECRETAS },
    });
    const s = con(base, { missions: { p1: FORTIFICAR_8, p2: NORTE_SUR, p3: ESTE_1 } });
    const r = aplicarOk(s, "p1", atacar("n3", "e1", 1), rngFijo([6, 1]));
    expect(r.state.status).toBe("IN_TURN");
    expect(r.state.pendingConquestMove).not.toBeNull();
    expect(missionProgress(r.state, "p1")?.complete).toBe(false);
  });

  it("GAME_OVER no lleva misiones fuera del modo misiones", () => {
    const s = conEliminados(estadoEnTurno({ duenos: {} }), "p2", "p3");
    expect(checkVictory(s).events).toEqual([
      { type: "GAME_OVER", winner: "p1", reason: "world-conquest" },
    ]);
  });
});

describe("misiones secretas: reparto", () => {
  it("SPEC-REG-003 CA-3: ningún jugador recibe una misión para eliminarse a sí mismo (3 a 6 jugadores, varias semillas)", () => {
    for (let n = 3; n <= 6; n++) {
      for (let semilla = 1; semilla <= 15; semilla++) {
        const { state, privados } = prepararPartida(n, SECRETAS, semilla);
        expect(state.status).toBe("IN_TURN");
        const misiones = state.missions;
        if (!misiones) throw new Error("sin misiones");
        expect(Object.keys(misiones).sort()).toEqual([...state.turnOrder].sort());
        const ids = Object.values(misiones).map((m) => m.id);
        expect(new Set(ids).size).toBe(n);
        for (const [p, m] of Object.entries(misiones)) {
          if (m.type === "eliminate-player") {
            expect(m.target).not.toBe(p);
            expect(state.turnOrder).toContain(m.target);
          }
          const asignadas = privados.filter(
            (e) => e.player === p && e.event.type === "MISSION_ASSIGNED",
          );
          expect(asignadas).toEqual([
            { player: p, event: { type: "MISSION_ASSIGNED", mission: m } },
          ]);
        }
      }
    }
  });

  it("el pozo es el de mapa + un eliminar por jugador; se baraja y cada uno toma la primera que no sea la suya", () => {
    // Pozo: [p-norte-sur, p-este-1, p-ocupar-10, p-fortificar-8, eliminar-a, eliminar-b, eliminar-c].
    // Orden barajado: eliminar-a, eliminar-b, eliminar-c, p-ocupar-10, …
    const mapa = [NORTE_SUR, ESTE_1, OCUPAR_10, FORTIFICAR_8];
    const pozo = [...mapa, eliminar("a"), eliminar("b"), eliminar("c")];
    const r = repartirMisiones(pozo, ["a", "b", "c"], rngConOrden([4, 5, 6, 2, 0, 1, 3]));
    expect(r).toEqual({ a: eliminar("b"), b: eliminar("a"), c: OCUPAR_10 });
  });

  it("si al último solo le queda la suya, intercambia con el jugador anterior", () => {
    const pozo = [eliminar("a"), eliminar("b"), eliminar("c")];
    const r = repartirMisiones(pozo, ["a", "b", "c"], rngConOrden([0, 1, 2]));
    // a toma eliminar-b; b toma eliminar-a; a c solo le queda eliminar-c → cambia con b.
    expect(r).toEqual({ a: eliminar("b"), b: eliminar("c"), c: eliminar("a") });
  });

  it("finishSetup reparte con rng.shuffle en orden de turno y emite MISSION_ASSIGNED a cada uno", () => {
    const { state, privados, eventos } = prepararPartida(3, SECRETAS, 3);
    const asignadas = privados.filter((e) => e.event.type === "MISSION_ASSIGNED");
    expect(asignadas.map((e) => e.player)).toEqual(state.turnOrder);
    expect(eventos.some((e) => e.type === "TURN_STARTED")).toBe(true);
    // Las misiones del estado son copias, no los objetos del mapa.
    const delMapa = getMap("prueba")?.missions ?? [];
    for (const m of Object.values(state.missions ?? {})) {
      expect(delMapa.some((x) => x === m)).toBe(false);
    }
    // El evento MISSION_ASSIGNED lleva una copia: no comparte la referencia con el estado.
    for (const e of asignadas) {
      if (e.event.type !== "MISSION_ASSIGNED") continue;
      const delEstado = state.missions?.[e.player];
      expect(e.event.mission).toEqual(delEstado);
      expect(e.event.mission).not.toBe(delEstado);
    }
  });

  it("SPEC-REG-003 CA-4: un espectador no recibe información de las misiones antes de GAME_OVER", () => {
    const { state, eventos } = prepararPartida(4, SECRETAS, 11);
    const misiones = state.missions;
    if (!misiones) throw new Error("sin misiones");
    const publico = JSON.stringify(toPublicState(state));
    const publicos = JSON.stringify(eventos);
    // (config.mode.type sí contiene la palabra "secret-missions": se busca la clave.)
    expect(publico).not.toMatch(/"missions"\s*:/);
    expect(publicos).not.toMatch(/"missions"\s*:/);
    expect(publicos).not.toContain("MISSION");
    for (const m of Object.values(misiones)) {
      expect(publico).not.toContain(m.id);
      expect(publicos).not.toContain(m.id);
    }
    // Al terminar sí se revelan.
    const fin = checkVictory(conEliminados(state, ...state.turnOrder.slice(1)));
    expect(fin.events.at(-1)).toMatchObject({ type: "GAME_OVER", missions: misiones });
  });

  it("en conquista mundial no se reparten misiones", () => {
    const { state, privados } = prepararPartida(3, { type: "world-conquest" }, 3);
    expect(state.missions).toBeNull();
    expect(privados.filter((e) => e.event.type === "MISSION_ASSIGNED")).toEqual([]);
  });
});

describe("missionProgress", () => {
  it("es null fuera del modo misiones o si el jugador no tiene misión", () => {
    const s = estadoEnTurno({ duenos: {} });
    expect(missionProgress(con(s, { missions: { p1: OCUPAR_10 } }), "p1")).toBeNull();
    const m = estadoEnTurno({ duenos: {}, config: { mode: SECRETAS } });
    expect(missionProgress(m, "p1")).toBeNull();
    expect(missionProgress(con(m, { missions: { p2: OCUPAR_10 } }), "p1")).toBeNull();
  });

  it("conquer-continents: una parte por continente; Norte ✔ es current === target", () => {
    const base = estadoEnTurno({
      duenos: duenos("p2", {
        n1: "p1",
        n2: "p1",
        n3: "p1",
        n4: "p1",
        n5: "p1",
        n6: "p1",
        s1: "p1",
        s2: "p1",
        s3: "p1",
        s4: "p1",
        s5: "p1",
      }),
      config: { mode: SECRETAS },
    });
    const s = con(base, { missions: { p1: NORTE_SUR, p2: OCUPAR_10, p3: ESTE_1 } });
    expect(missionProgress(s, "p1")).toEqual({
      missionId: "p-norte-sur",
      complete: false,
      parts: [
        { label: "Norte", current: 6, target: 6 },
        { label: "Sur", current: 5, target: 6 },
      ],
    });
  });

  it("conquer-continents con plusAny: el continente listado no cuenta dos veces", () => {
    const soloEste = con(
      estadoEnTurno({
        duenos: duenos("p2", { e1: "p1", e2: "p1", e3: "p1", e4: "p1", e5: "p1", e6: "p1" }),
        config: { mode: SECRETAS },
      }),
      { missions: { p1: ESTE_1, p2: eliminar("p3"), p3: OCUPAR_10 } },
    );
    expect(missionProgress(soloEste, "p1")).toEqual({
      missionId: "p-este-1",
      complete: false,
      parts: [
        { label: "Este", current: 6, target: 6 },
        { label: "Continentes adicionales", current: 0, target: 1 },
      ],
    });
    expect(checkVictory(soloEste).events).toEqual([]);

    const conNorte = con(
      estadoEnTurno({
        duenos: duenos("p1", { s1: "p2", s2: "p3" }),
        config: { mode: SECRETAS },
      }),
      { missions: { p1: ESTE_1, p2: OCUPAR_10, p3: NORTE_SUR } },
    );
    expect(missionProgress(conNorte, "p1")).toEqual({
      missionId: "p-este-1",
      complete: true,
      parts: [
        { label: "Este", current: 6, target: 6 },
        { label: "Continentes adicionales", current: 1, target: 1 },
      ],
    });
    expect(checkVictory(conNorte).state.lastWinner).toEqual({ winner: "p1", reason: "mission" });
  });

  it("occupy-fortified cuenta los territorios con minArmies o más", () => {
    const base = estadoEnTurno({
      duenos: duenos("p2", { n1: "p1", n2: "p1", n3: "p1" }),
      ejercitos: { n1: 2, n2: 5, n3: 1 },
      config: { mode: SECRETAS },
    });
    const s = con(base, { missions: { p1: FORTIFICAR_8, p2: NORTE_SUR, p3: ESTE_1 } });
    expect(missionProgress(s, "p1")).toEqual({
      missionId: "p-fortificar-8",
      complete: false,
      parts: [{ label: "Territorios con 2+ ejércitos", current: 2, target: 8 }],
    });
  });

  it("occupy-territories y eliminate-player", () => {
    const base = estadoEnTurno({
      duenos: duenos("p2", { n1: "p1", n2: "p1" }),
      config: { mode: SECRETAS },
    });
    const s = con(base, { missions: { p1: OCUPAR_10, p2: eliminar("p3"), p3: NORTE_SUR } });
    expect(missionProgress(s, "p1")).toEqual({
      missionId: "p-ocupar-10",
      complete: false,
      parts: [{ label: "Territorios", current: 2, target: 10 }],
    });
    expect(missionProgress(s, "p2")).toEqual({
      missionId: "eliminar-p3",
      complete: false,
      parts: [{ label: "Eliminar a Jugador 3", current: 0, target: 1 }],
    });
    expect(missionProgress(conEliminados(s, "p3"), "p2")?.parts[0]?.current).toBe(1);
    expect(missionProgress(conEliminados(s, "p3"), "p2")?.complete).toBe(true);
  });
});

// --- Cuartel General ---

describe("cuartel general", () => {
  it("hqTarget sigue la tabla de §4.2", () => {
    expect([3, 4, 5, 6].map((n) => hqTarget(n, false))).toEqual([2, 3, 4, 5]);
    expect([3, 4, 5, 6].map((n) => hqTarget(n, true))).toEqual([2, 2, 3, 3]);
  });

  /** 4 jugadores; cuarteles p1 n1, p2 n2, p3 n3, p4 n4. p1 tiene n2 y n3; p4 tiene n1 y n4. */
  function cuarteles(short: boolean): GameState {
    const s = estadoEnTurno({
      jugadores: 4,
      duenos: duenos("p3", { n1: "p4", n2: "p1", n3: "p1", n4: "p4", n5: "p2", n6: "p2" }),
      ejercitos: { n2: 4, n1: 1 },
      fase: "ATTACK",
      config: { mode: { type: "headquarters", short } },
    });
    return con(s, { headquarters: { p1: "n1", p2: "n2", p3: "n3", p4: "n4" } });
  }

  it("SPEC-REG-003 CA-5: en modo corto con 4 jugadores, 2 cuarteles enemigos sin el propio no dan la victoria", () => {
    const s = cuarteles(true);
    const v = checkVictory(s);
    expect(v.events).toEqual([]);
    expect(v.state).toBe(s);
  });

  it("SPEC-REG-003 CA-6: recuperar el propio cuartel con 2 enemigos ya controlados (corto, 4 jugadores) da la victoria de inmediato", () => {
    const r = aplicarOk(cuarteles(true), "p1", atacar("n2", "n1", 3), rngFijo([6, 5, 4, 1]));
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.lastWinner).toEqual({ winner: "p1", reason: "headquarters" });
    expect(r.events.at(-1)).toEqual({ type: "GAME_OVER", winner: "p1", reason: "headquarters" });
    expect(r.state.pendingConquestMove).toBeNull();
  });

  it("en modo normal con 4 jugadores hacen falta los 3 cuarteles enemigos", () => {
    const r = aplicarOk(cuarteles(false), "p1", atacar("n2", "n1", 3), rngFijo([6, 5, 4, 1]));
    expect(r.state.status).toBe("IN_TURN");
  });

  /** Estado en SETUP_HQ: 4 jugadores en rueda (p1 n1, p2 n2, p3 n3, p4 n4, …). */
  function enSetupHq(): GameState {
    const s = estadoEnTurno({
      jugadores: 4,
      duenos: {},
      config: { mode: { type: "headquarters", short: true } },
    });
    return con(s, { status: "SETUP_HQ", currentPlayer: null, phase: null, turn: 0 });
  }

  it("en cuartel general se elige la capital antes de colocar, sin empezar el turno", () => {
    const { state, eventos } = prepararPartida(3, { type: "headquarters", short: false }, 5);
    expect(state.status).toBe("SETUP_HQ");
    expect(state.currentPlayer).toBeNull();
    expect(state.setup).not.toBeNull();
    expect(state.headquarters).toBeNull();
    expect(eventos.some((e) => e.type === "TURN_STARTED")).toBe(false);
  });

  it("CHOOSE_HQ: fuera de SETUP_HQ o repetido → WRONG_PHASE; inexistente → INVALID_TERRITORY; ajeno → NOT_OWNER", () => {
    const enTurno = estadoEnTurno({
      jugadores: 4,
      duenos: {},
      config: { mode: { type: "headquarters", short: true } },
    });
    expect(error(enTurno, "p1", elegirHq("n1"))).toBe("WRONG_PHASE");
    const s = enSetupHq();
    expect(error(s, "p1", elegirHq("zz"))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", elegirHq(42))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", elegirHq("__proto__"))).toBe("INVALID_TERRITORY");
    expect(error(s, "p1", elegirHq("n2"))).toBe("NOT_OWNER");
    const elegido = aplicarOk(s, "p1", elegirHq("n1"), rngProhibido()).state;
    expect(error(elegido, "p1", elegirHq("n5"))).toBe("WRONG_PHASE");
  });

  it("la elección es secreta hasta que eligen todos", () => {
    const r = aplicarOk(enSetupHq(), "p1", elegirHq("n1"), rngProhibido());
    expect(r.events).toEqual([]);
    expect(r.privateEvents).toEqual([]);
    expect(r.state.pendingHqChoices).toEqual({ p1: "n1" });
    expect(r.state.status).toBe("SETUP_HQ");
    expect(toPublicState(r.state).headquarters).toBeNull();
    expect(JSON.stringify(toPublicState(r.state))).not.toContain("pendingHqChoices");
  });

  it("al elegir todos: HQ_REVEALED, headquarters público, sin las cartas de los cuarteles y empieza el turno 1", () => {
    let s = enSetupHq();
    const mazoAntes = s.deck.length;
    const ultimo = { p1: "n1", p3: "n3", p4: "n4" };
    for (const [p, t] of Object.entries(ultimo))
      s = aplicarOk(s, p, elegirHq(t), rngProhibido()).state;
    const r = aplicarOk(s, "p2", elegirHq("n2"), rngProhibido(), 5000);
    const hq = { p1: "n1", p2: "n2", p3: "n3", p4: "n4" };
    expect(r.events[0]).toEqual({ type: "HQ_REVEALED", headquarters: hq });
    expect(r.events[1]).toEqual({
      type: "TURN_STARTED",
      player: "p1",
      turn: 1,
      deadline: 5000 + 120_000 + Math.round(duracionInicio(r.state) * RITMO_NORMAL),
    });
    expect(r.state.status).toBe("IN_TURN");
    expect(r.state.currentPlayer).toBe("p1");
    expect(r.state.phase).toBe("REINFORCE");
    expect(r.state.headquarters).toEqual(hq);
    expect(toPublicState(r.state).headquarters).toEqual(hq);
    expect(r.state.deck).toHaveLength(mazoAntes - 4);
    for (const t of Object.values(hq)) {
      expect(r.state.deck.some((c) => c.id === `c-${t}`)).toBe(false);
    }
  });

  it("partida completa: capital, ejércitos y turno 1 con las capitales a la vista", () => {
    const { state, eventos } = prepararPartida(3, { type: "headquarters", short: false }, 9, 0, true);
    expect(state.status).toBe("IN_TURN");
    expect(state.currentPlayer).toBe(state.turnOrder[0]);
    expect(eventos.some((e) => e.type === "HQ_REVEALED")).toBe(true);
    expect(Object.keys(state.headquarters ?? {}).sort()).toEqual([...state.turnOrder].sort());
  });
});

// --- Límite de rondas ---

describe("límite de rondas", () => {
  const LIMITE: Partial<GameConfig> = { mode: { type: "turn-limit", rounds: 3 } };

  it("SPEC-REG-003 CA-7: el empate en territorios se resuelve por el total de ejércitos", () => {
    // 6 territorios cada uno (rueda); p2 tiene más ejércitos.
    const base = estadoEnTurno({
      duenos: {},
      ejercitos: { n2: 5 },
      fase: "FORTIFY",
      actual: "p3",
      config: LIMITE,
    });
    const s = con(base, { round: 2 });
    const r = aplicarOk(s, "p3", { type: "END_PHASE" }, rngProhibido());
    expect(r.state.status).toBe("GAME_OVER");
    expect(r.state.round).toBe(3);
    expect(r.state.lastWinner).toEqual({ winner: "p2", reason: "turn-limit" });
    expect(r.events.at(-1)).toEqual({ type: "GAME_OVER", winner: "p2", reason: "turn-limit" });
    expect(r.events.some((e) => e.type === "TURN_STARTED")).toBe(false);
  });

  it("gana quien tiene más territorios", () => {
    const s = con(
      estadoEnTurno({ duenos: { n1: "p3", n2: "p3" }, ejercitos: { n1: 1 }, config: LIMITE }),
      { round: 3 },
    );
    expect(checkRoundEnd(s).state.lastWinner).toEqual({ winner: "p3", reason: "turn-limit" });
  });

  it("con territorios y ejércitos empatados decide la suma de bonos de continente; después, el orden de turno", () => {
    // p2 tiene el Sur entero (bono 2); p1 y p3 se reparten Norte y Este sin completar ninguno.
    const conBono = estadoEnTurno({
      duenos: duenos("p2", {
        ...{ n1: "p1", n2: "p1", n3: "p1", e1: "p1", e2: "p1", e3: "p1" },
        ...{ n4: "p3", n5: "p3", n6: "p3", e4: "p3", e5: "p3", e6: "p3" },
      }),
      config: LIMITE,
    });
    expect(checkRoundEnd(con(conBono, { round: 3 })).state.lastWinner).toEqual({
      winner: "p2",
      reason: "turn-limit",
    });

    // Rueda: 6 territorios y 6 ejércitos cada uno, sin continentes → gana p1, primero en el orden.
    const empate = estadoEnTurno({ duenos: {}, config: LIMITE });
    expect(checkRoundEnd(con(empate, { round: 3 })).state.lastWinner).toEqual({
      winner: "p1",
      reason: "turn-limit",
    });
  });

  it("los jugadores eliminados no cuentan", () => {
    const s = conEliminados(
      estadoEnTurno({ duenos: { n1: "p3", n2: "p3" }, jugadores: 3, config: LIMITE }),
      "p3",
    );
    expect(checkRoundEnd(con(s, { round: 3 })).state.lastWinner?.winner).not.toBe("p3");
  });

  it("antes de la última ronda o en otro modo no hace nada", () => {
    const s = estadoEnTurno({ duenos: {}, config: LIMITE });
    const antes = con(s, { round: 2 });
    expect(checkRoundEnd(antes)).toEqual({ state: antes, events: [] });
    const otro = con(estadoEnTurno({ duenos: {} }), { round: 99 });
    expect(checkRoundEnd(otro)).toEqual({ state: otro, events: [] });
  });
});

describe("configuración", () => {
  it("SPEC-REG-003 CA-8: Objetivos secretos y Cuartel General no se pueden elegir con 2 jugadores", () => {
    const dos = (mode: GameMode) => configBase({ maxPlayers: 2, mode });
    expect(validateConfig(dos(SECRETAS))).toBe("INVALID_CONFIG");
    expect(validateConfig(dos({ type: "headquarters", short: false }))).toBe("INVALID_CONFIG");
    expect(validateConfig(configBase({ maxPlayers: 4, mode: SECRETAS }), 2)).toBe("INVALID_CONFIG");
    expect(validateConfig(dos({ type: "world-conquest" }))).toBeNull();
    expect(validateConfig(dos({ type: "turn-limit", rounds: 10 }))).toBeNull();
  });
});
