// Lugares especiales (ADR-0043 y ADR-0049): el sorteo y lo que hace cada uno.
import { describe, expect, it } from "vitest";
import type { Dinamicas, GameState, PlaceType, TerritoryId } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { validActions } from "../src/engine/acciones-validas";
import {
  actualizarEstado,
  costas,
  crearDinamicas,
  cuantosLugares,
  objetivosBlindaje,
  objetivosBomba,
} from "../src/engine/dinamicas";
import { aplicarAlTablero } from "../src/engine/cronica";
import { isAdjacent } from "../src/engine/consultas";
import { startTurn } from "../src/engine/refuerzo";
import { createRng } from "../src/engine/rng";
import { validarMensaje } from "../src/protocol/validar";
import { playGame } from "../src/bots/bot";
import { aplicarOk, configBase, estadoEnTurno, rngFijo, rngProhibido } from "./ayudantes";

const TODOS = ["n", "s", "e"].flatMap((z) => [1, 2, 3, 4, 5, 6].map((i) => `${z}${i}`));

const VACIAS: Dinamicas = {
  places: {},
  loaded: [],
  resting: [],
  struck: [],
  shields: {},
  portTargets: {},
};

/** `p1` tiene `mios`; el resto es de `p2`. */
function estado(
  mios: TerritoryId[],
  din: Partial<Dinamicas> = {},
  ejercitos: Record<TerritoryId, number> = {},
): GameState {
  const duenos = Object.fromEntries(TODOS.map((t) => [t, mios.includes(t) ? "p1" : "p2"]));
  const base = estadoEnTurno({ jugadores: 3, duenos, ejercitos, fase: "ATTACK" });
  return { ...base, dynamics: { ...VACIAS, ...din } };
}

const sinPorColocar = (s: GameState): GameState["players"] =>
  Object.fromEntries(Object.entries(s.players).map(([p, x]) => [p, { ...x, armiesToPlace: 0 }]));

describe("sorteo", () => {
  const sorteos = (mapa: string, veces: number) => {
    const s = estadoEnTurno({ mapa, duenos: {} });
    return Array.from({ length: veces }, (_, i) => ({
      s,
      lugares: crearDinamicas(s, createRng(i + 1)).places,
    }));
  };

  it("cambian el número y la mezcla: uno, dos, tres o cuatro arsenales, y a veces ninguno", () => {
    const partidas = sorteos("clasico", 300).map((x) => Object.values(x.lugares));
    const cuantos = (tipo: PlaceType) =>
      new Set(partidas.map((l) => l.filter((x) => x === tipo).length));
    expect([...new Set(partidas.map((l) => l.length))].sort()).toEqual([5, 6, 7]);
    for (const n of [1, 2, 3, 4]) expect(cuantos("arsenal")).toContain(n);
    for (const tipo of ["port", "fortress", "factory", "airport"] as const)
      expect(cuantos(tipo)).toEqual(new Set([0, 1, 2]));
    expect(cuantos("radar")).toEqual(new Set([0, 1]));
  });

  it("los puertos, en la costa; nunca hay antimisiles sin arsenales ni dos lugares pegados", () => {
    for (const mapa of ["clasico", "europa", "mexico", "pangea", "archipielago"])
      for (const { s, lugares } of sorteos(mapa, 60)) {
        const { min, max } = cuantosLugares(Object.keys(s.territories).length);
        const donde = Object.keys(lugares);
        expect(donde.length).toBeGreaterThanOrEqual(min);
        expect(donde.length).toBeLessThanOrEqual(max);
        const tipos = Object.values(lugares);
        if (tipos.includes("radar")) expect(tipos).toContain("arsenal");
        for (const t of donde) if (lugares[t] === "port") expect(costas(s)).toContain(t);
        const pegados = donde.filter((a) => donde.some((b) => isAdjacent(s, a, b)));
        // En el archipiélago casi no hay sitio: ahí alguna vez quedan juntos.
        if (mapa === "clasico") expect(pegados).toEqual([]);
      }
  });

  it("sin costas de sobra no hay puertos", () => {
    for (const { lugares } of sorteos("mexico", 60))
      expect(Object.values(lugares)).not.toContain("port");
  });
});

describe("arsenal", () => {
  const DOS = { n1: "arsenal", n3: "arsenal" } as const;

  it("cada uno se carga al empezar el turno de su dueño y, tras usarlo, descansa un turno", () => {
    let r = startTurn(estado(["n1", "n3"], { places: DOS }), "p1", 0);
    expect(r.state.dynamics?.loaded).toEqual(["n1", "n3"]);
    expect(r.events).toContainEqual({
      type: "BOMB_GRANTED",
      player: "p1",
      territories: ["n1", "n3"],
    });
    let s: GameState = {
      ...r.state,
      phase: "ATTACK",
      territories: { ...r.state.territories, n2: { owner: "p2", armies: 7 } },
    };
    const tiro = aplicarOk(s, "p1", { type: "BOMB", territory: "n2", from: "n3" }, rngFijo([]));
    s = tiro.state;
    expect(s.territories["n2"]?.armies).toBe(4);
    expect(tiro.events).toContainEqual({
      type: "BOMB_DROPPED",
      player: "p1",
      territory: "n2",
      removed: 3,
      from: "n3",
    });
    expect(s.dynamics?.loaded).toEqual(["n1"]);
    r = startTurn(s, "p1", 0);
    expect(r.state.dynamics?.loaded).toEqual(["n1"]);
    expect(startTurn(r.state, "p1", 0).state.dynamics?.loaded).toEqual(["n1", "n3"]);
  });

  it("dos misiles no pueden caer en el mismo sitio el mismo turno", () => {
    const s = estado(["n1", "n3"], { places: DOS, loaded: ["n1", "n3"] }, { n2: 20 });
    const r = aplicarOk(s, "p1", { type: "BOMB", territory: "n2" }, rngFijo([]));
    expect(r.state.dynamics?.loaded).toEqual(["n3"]);
    expect(applyAction(r.state, "p1", { type: "BOMB", territory: "n2" }, rngFijo([]))).toEqual({
      ok: false,
      error: "INVALID_TERRITORY",
    });
    expect(startTurn(r.state, "p1", 0).state.dynamics?.struck).toEqual([]);
  });

  it("solo alcanza enemigos vecinos con 2 o más ejércitos, y desde un arsenal propio listo", () => {
    const din = { places: { ...DOS, s1: "arsenal" as const }, loaded: ["n1", "s1"] };
    const s = estado(["n1"], din, { n2: 3, e6: 9 });
    expect(objetivosBomba(s, "p1")).toEqual(["n2"]);
    for (const accion of [
      { type: "BOMB", territory: "e6" },
      { type: "BOMB", territory: "n2", from: "s1" },
      { type: "BOMB", territory: "n2", from: "n3" },
    ] as const)
      expect(applyAction(s, "p1", accion, rngFijo([]))).toEqual({
        ok: false,
        error: "INVALID_TERRITORY",
      });
    expect(validActions(s, "p1")).toContainEqual({ type: "BOMB", territory: "n2" });
  });

  it("quien conquista un arsenal no se queda el misil: lo carga en su próximo turno", () => {
    const s = estado(["n1"], { places: { n2: "arsenal" }, loaded: ["n2"] }, { n1: 5 });
    const r = aplicarOk(
      s,
      "p1",
      { type: "ATTACK", from: "n1", to: "n2", dice: 1 },
      rngFijo([6, 1]),
    );
    expect(r.state.territories["n2"]?.owner).toBe("p1");
    expect(r.state.dynamics?.loaded).toEqual([]);
    expect(startTurn(r.state, "p1", 0).state.dynamics?.loaded).toEqual(["n2"]);
  });

  it("el mensaje admite el arsenal y rechaza lo demás", () => {
    const mensaje = (action: unknown) => validarMensaje({ type: "action", ref: 1, action }).ok;
    expect(mensaje({ type: "BOMB", territory: "n2" })).toBe(true);
    expect(mensaje({ type: "BOMB", territory: "n2", from: "n1" })).toBe(true);
    expect(mensaje({ type: "BOMB", territory: "n2", from: 3 })).toBe(false);
    expect(mensaje({ type: "BOMB", territory: "n2", otro: "n1" })).toBe(false);
  });
});

describe("antimisiles", () => {
  it("protege su territorio y a sus vecinos del mismo dueño", () => {
    const din = { places: { n1: "arsenal", n2: "radar" } as const, loaded: ["n1"] };
    const s = estado(["n1"], din, Object.fromEntries(TODOS.map((t) => [t, 5])));
    const vecinos = TODOS.filter((t) => isAdjacent(s, "n1", t));
    const cubiertos = vecinos.filter((t) => t === "n2" || isAdjacent(s, "n2", t));
    expect(objetivosBomba(s, "p1")).toEqual(vecinos.filter((t) => !cubiertos.includes(t)).sort());
    // Si el antimisiles es de otro, no cubre a nadie más que a los suyos.
    const ajeno = { ...s, territories: { ...s.territories, n2: { owner: "p3", armies: 5 } } };
    expect(objetivosBomba(ajeno, "p1")).toEqual(vecinos.filter((t) => t !== "n2").sort());
  });
});

describe("puerto", () => {
  it("desde cada uno se ataca una costa lejana, un solo destino por turno", () => {
    const base = estadoEnTurno({ mapa: "clasico", jugadores: 3, duenos: {}, fase: "ATTACK" });
    const [puerto, ...otras] = [...costas(base)].sort() as [string, ...string[]];
    const segundo = otras.at(-1) as string;
    const territories = Object.fromEntries(
      Object.keys(base.territories).map((t) => [
        t,
        { owner: t === puerto || t === segundo ? "p1" : "p2", armies: 10 },
      ]),
    );
    const s: GameState = {
      ...base,
      territories,
      dynamics: { ...VACIAS, places: { [puerto]: "port", [segundo]: "port" } },
    };
    const [a, b] = otras.filter(
      (t) => t !== segundo && !isAdjacent(s, puerto, t) && !isAdjacent(s, segundo, t),
    ) as [string, string];
    const atacar = (from: string, to: string) => ({ type: "ATTACK", from, to, dice: 1 }) as const;
    const r = aplicarOk(s, "p1", atacar(puerto, a), rngFijo([1, 6, 6]));
    expect(r.state.dynamics?.portTargets).toEqual({ [puerto]: a });
    expect(applyAction(r.state, "p1", atacar(puerto, b), rngFijo([]))).toEqual({
      ok: false,
      error: "NOT_ADJACENT",
    });
    // El otro puerto elige el suyo.
    const dos = aplicarOk(r.state, "p1", atacar(segundo, b), rngFijo([1, 6, 6]));
    expect(dos.state.dynamics?.portTargets).toEqual({ [puerto]: a, [segundo]: b });
    expect(startTurn(dos.state, "p1", 0).state.dynamics?.portTargets).toEqual({});
  });
});

describe("fortaleza", () => {
  const F = { n1: "fortress", n3: "fortress" } as const;

  it("lo que protege no se puede atacar ni bombardear hasta que vuelve a tocarle a su dueño", () => {
    const sin = estado(["n1"], { places: { s1: "fortress" }, loaded: ["s1"] });
    expect(applyAction(sin, "p1", { type: "SHIELD", territory: "n1" }, rngFijo([]))).toEqual({
      ok: false,
      error: "INVALID_ACTION",
    });
    const din = { places: { n1: "fortress", n3: "arsenal" } as const, loaded: ["n1", "n3"] };
    const r = aplicarOk(
      estado(["n1", "n2", "n4"], din),
      "p1",
      { type: "SHIELD", territory: "n2" },
      rngFijo([]),
    );
    expect(r.events).toEqual([
      { type: "SHIELD_RAISED", player: "p1", territory: "n2", from: "n1" },
    ]);
    const s = r.state;
    expect(s.dynamics?.shields).toEqual({ n1: "n2" });
    expect(objetivosBlindaje(s, "p1")).toEqual([]);
    const turnoP2: GameState = {
      ...s,
      currentPlayer: "p2",
      territories: {
        ...Object.fromEntries(TODOS.map((t) => [t, { owner: "p2", armies: 5 }])),
        n2: { owner: "p1", armies: 4 },
        n4: { owner: "p1", armies: 4 },
      },
    };
    const contra = (to: string) =>
      validActions(turnoP2, "p2").filter(
        (a) => ("to" in a && a.to === to) || (a.type === "BOMB" && a.territory === to),
      );
    expect(contra("n2")).toEqual([]);
    expect(contra("n4").map((a) => a.type)).toEqual(expect.arrayContaining(["ATTACK", "BOMB"]));
    for (const accion of [
      { type: "ATTACK", from: "n3", to: "n2", dice: 1 },
      { type: "AUTO_ATTACK", from: "n3", to: "n2", stopAt: 1 },
      { type: "BOMB", territory: "n2" },
    ] as const)
      expect(applyAction(turnoP2, "p2", accion, rngProhibido())).toEqual({
        ok: false,
        error: "INVALID_TERRITORY",
      });
  });

  it("va un turno sí y otro no: nadie puede quedarse protegido para siempre", () => {
    let s = startTurn(estado(["n1", "n2"], { places: { n1: "fortress" } }), "p1", 0).state;
    expect(s.dynamics?.loaded).toEqual(["n1"]);
    s = aplicarOk(
      { ...s, phase: "ATTACK", territories: s.territories, players: sinPorColocar(s) },
      "p1",
      { type: "SHIELD", territory: "n1" },
      rngFijo([]),
    ).state;
    expect(s.dynamics).toMatchObject({ loaded: [], resting: ["n1"], shields: { n1: "n1" } });
    s = startTurn(s, "p1", 0).state;
    expect(s.dynamics).toMatchObject({ loaded: [], resting: [], shields: {} });
    expect(startTurn(s, "p1", 0).state.dynamics?.loaded).toEqual(["n1"]);
  });

  it("con dos se protegen dos territorios distintos", () => {
    let s = estado(["n1", "n2", "n3"], { places: F, loaded: ["n1", "n3"] });
    s = aplicarOk(s, "p1", { type: "SHIELD", territory: "n2" }, rngFijo([])).state;
    expect(objetivosBlindaje(s, "p1")).toEqual(["n1", "n3"]);
    s = aplicarOk(s, "p1", { type: "SHIELD", territory: "n1" }, rngFijo([])).state;
    expect(s.dynamics?.shields).toEqual({ n1: "n2", n3: "n1" });
    expect(objetivosBlindaje(s, "p1")).toEqual([]);
  });

  it("si cae la fortaleza, cae su blindaje", () => {
    const s = estado(["n2"], { places: { n1: "fortress" }, shields: { n1: "n4" } }, { n2: 5 });
    const r = aplicarOk(
      s,
      "p1",
      { type: "ATTACK", from: "n2", to: "n1", dice: 1 },
      rngFijo([6, 1]),
    );
    expect(r.state.territories["n1"]?.owner).toBe("p1");
    expect(r.state.dynamics?.shields).toEqual({});
  });
});

describe("fábrica", () => {
  it("da 2 ejércitos al empezar el turno de su dueño, también en la repetición", () => {
    const s = estado(["n1", "n2"], { places: { n1: "factory", n2: "factory", s1: "factory" } });
    const r = startTurn(s, "p1", 0);
    expect([r.state.territories["n1"]?.armies, r.state.territories["n2"]?.armies]).toEqual([3, 3]);
    expect(r.state.territories["s1"]?.armies).toBe(1);
    const e = r.events.find((x) => x.type === "TROOPS_PRODUCED");
    expect(e).toEqual({
      type: "TROOPS_PRODUCED",
      player: "p1",
      territories: ["n1", "n2"],
      count: 2,
    });
    const tablero = aplicarAlTablero({ n1: { owner: "p1", armies: 1 } }, e!);
    expect(tablero).toEqual({ n1: { owner: "p1", armies: 3 } });
  });
});

describe("aeropuerto", () => {
  it("mueve tropas a un territorio propio que no está unido, de ida o de vuelta", () => {
    const din = { places: { n1: "airport" } as const };
    const s = { ...estado(["n1", "e6", "s6"], din, { n1: 5, e6: 5, s6: 5 }), phase: "FORTIFY" };
    const mover = (from: string, to: string) =>
      applyAction(s as GameState, "p1", { type: "FORTIFY", from, to, count: 2 }, rngFijo([]));
    for (const [from, to] of [
      ["n1", "e6"],
      ["e6", "n1"],
    ] as const) {
      const r = mover(from, to);
      expect(r.ok && r.events).toContainEqual({
        type: "ARMIES_MOVED",
        from,
        to,
        count: 2,
        reason: "fortify",
        air: true,
      });
    }
    // Entre dos que no son el aeropuerto, como siempre: hay que estar unidos.
    if (!isAdjacent(s as GameState, "e6", "s6"))
      expect(mover("e6", "s6")).toEqual({ ok: false, error: "NOT_CONNECTED" });
    expect(validActions(s as GameState, "p1")).toContainEqual({
      type: "FORTIFY",
      from: "n1",
      to: "e6",
      count: 4,
    });
  });
});

describe("partidas guardadas de antes", () => {
  it("la forma de un arsenal y un puerto se pone al día y se puede seguir", () => {
    const s = estado(["n1", "n4"]);
    const antiguo = {
      ...s,
      dynamics: {
        arsenal: "n1",
        port: "n4",
        bombs: ["p1"],
        resting: [],
        shields: { p2: "s1" },
        portTarget: "e1",
      },
    } as unknown as GameState;
    const nuevo = actualizarEstado(antiguo);
    expect(nuevo.dynamics).toEqual({
      places: { n4: "port", n1: "arsenal" },
      loaded: ["n1"],
      resting: [],
      struck: [],
      shields: { s1: "s1" },
      portTargets: { n4: "e1" },
    });
    expect(actualizarEstado(nuevo)).toBe(nuevo);
    expect(startTurn(nuevo, "p2", 0).state.dynamics?.shields).toEqual({});
  });
});

describe("partidas enteras de bots con lugares especiales", () => {
  it("terminan y se usan todos", () => {
    const vistos = new Set<string>();
    for (const [mapId, seed] of [
      ["clasico", 1],
      ["clasico", 2],
      ["europa", 3],
      ["pangea", 4],
      ["archipielago", 5],
    ] as const) {
      const r = playGame(
        configBase({ mapId, maxPlayers: 4, dynamics: true, turnTimerSeconds: null }),
        4,
        seed,
        600,
        {
          alAplicar: (s, ev) => {
            for (const e of ev)
              vistos.add(e.type === "ARMIES_MOVED" && e.air ? "ARMIES_MOVED_AIR" : e.type);
            // Lo que dice el estado siempre cuadra con quién tiene cada lugar.
            const d = s.dynamics;
            for (const t of [...(d?.loaded ?? []), ...(d?.resting ?? [])])
              expect(["arsenal", "fortress"]).toContain(d?.places[t]);
            for (const [f, t] of Object.entries(d?.shields ?? {}))
              expect(s.territories[f]?.owner).toBe(s.territories[t]?.owner);
          },
        },
      );
      expect(r.state.dynamics).toBeDefined();
      expect(r.winner).not.toBeNull();
    }
    expect([...vistos]).toEqual(
      expect.arrayContaining([
        ...["BOMB_GRANTED", "BOMB_DROPPED", "SHIELD_RAISED", "TROOPS_PRODUCED"],
        "ARMIES_MOVED_AIR",
      ]),
    );
  }, 120_000);
});

describe("nadie se salta las reglas de los lugares especiales", () => {
  // En cada momento de partidas enteras se intentan las trampas, y se mira lo que de verdad pasó.
  it.each([
    ["clasico", 11],
    ["clasico", 12],
    ["europa", 13],
    ["pangea", 14],
    ["archipielago", 15],
  ] as const)(
    "en %s (%i): lo protegido no se ataca y sin el lugar no hay poder",
    (mapId, seed) => {
      let antes: GameState | null = null;
      const cuenta = { ataques: 0, misiles: 0, escudos: 0, trampas: 0 };
      const protegidos = (s: GameState) => Object.values(s.dynamics?.shields ?? {});
      const tiene = (s: GameState, p: string | null, tipo: PlaceType) =>
        Object.entries(s.dynamics?.places ?? {}).some(
          ([t, x]) => x === tipo && s.territories[t]?.owner === p,
        );
      playGame(
        configBase({ mapId, maxPlayers: 4, dynamics: true, turnTimerSeconds: null }),
        4,
        seed,
        600,
        {
          alAplicar: (s, ev) => {
            for (const e of ev) {
              if (!antes) break;
              if (e.type === "SHIELD_RAISED") {
                cuenta.escudos++;
                expect(tiene(antes, e.player, "fortress")).toBe(true);
              } else if (e.type === "BOMB_DROPPED") {
                cuenta.misiles++;
                expect(tiene(antes, e.player, "arsenal")).toBe(true);
                expect(protegidos(antes)).not.toContain(e.territory);
              } else if (e.type === "ATTACK_DECLARED") {
                cuenta.ataques++;
                expect(protegidos(antes)).not.toContain(e.to);
              }
            }
            antes = s;
            const p = s.currentPlayer;
            if (s.status !== "IN_TURN" || p === null) return;
            const mios = Object.keys(s.territories).filter((t) => s.territories[t]?.owner === p);
            const intentar = (a: Parameters<typeof applyAction>[2]) => {
              cuenta.trampas++;
              expect(applyAction(s, p, a, rngFijo([]), 0).ok).toBe(false);
            };
            for (const to of protegidos(s)) {
              if (s.territories[to]?.owner === p) continue;
              for (const from of mios) intentar({ type: "ATTACK", from, to, dice: 1 });
              intentar({ type: "BOMB", territory: to });
            }
            if (!tiene(s, p, "fortress") && mios[0])
              intentar({ type: "SHIELD", territory: mios[0] });
            if (!tiene(s, p, "arsenal"))
              for (const t of Object.keys(s.territories)) intentar({ type: "BOMB", territory: t });
          },
        },
      );
      expect(cuenta.ataques).toBeGreaterThan(0);
      expect(cuenta.trampas).toBeGreaterThan(100);
    },
    120_000,
  );
});
