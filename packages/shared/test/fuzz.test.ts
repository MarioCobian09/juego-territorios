// Fuzz estructural de applyAction (ola final de arreglos de la Fase 0): acciones y jugadores
// basura sobre estados reales alcanzados por partidas de bots en varios modos y presets.
// Asertos: nunca lanza; un rechazo deja la entrada (congelada en profundidad) intacta y no
// consume el RNG; una aceptación deja un estado que cumple los invariantes.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameMode, GameState, PlayerId, Rng } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { validActions } from "../src/engine/acciones-validas";
import { applyPreset, createGame } from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import { getMap } from "../src/maps/registro";
import { playGame } from "../src/bots/bot";
import { configBase, congelar } from "./ayudantes";

type Preset = "recommended" | "official-2016";

/** Partidas de las que se toman estados: modos, presets y número de jugadores variados. */
const PARTIDAS: { modo: GameMode; preset: Preset; jugadores: number; semilla: number }[] = [
  { modo: { type: "world-conquest" }, preset: "recommended", jugadores: 2, semilla: 3 },
  { modo: { type: "world-conquest" }, preset: "official-2016", jugadores: 3, semilla: 5 },
  { modo: { type: "secret-missions" }, preset: "official-2016", jugadores: 4, semilla: 7 },
  {
    modo: { type: "headquarters", short: true },
    preset: "official-2016",
    jugadores: 3,
    semilla: 9,
  },
  {
    modo: { type: "headquarters", short: false },
    preset: "recommended",
    jugadores: 4,
    semilla: 11,
  },
  { modo: { type: "turn-limit", rounds: 4 }, preset: "official-2016", jugadores: 2, semilla: 13 },
];

/** Cuántos estados se guardan como máximo por partida. */
const POR_PARTIDA = 14;

/** Estados reales: LOBBY, preparación, turnos (con conquista o defensa pendientes) y GAME_OVER. */
function recolectarEstados(): GameState[] {
  const estados: GameState[] = [];
  for (const p of PARTIDAS) {
    // «recommended» ya coloca por turnos; estas pruebas lo siguen usando para cubrir también la colocación
    // simultánea, que el motor conserva (ADR-0029).
    const base: GameConfig = applyPreset(
      configBase({ mode: p.modo, maxPlayers: p.jugadores as GameConfig["maxPlayers"] }),
      p.preset,
    );
    const config: GameConfig =
      p.preset === "recommended" ? { ...base, initialPlacement: "simultaneous" } : base;
    const ids = Array.from({ length: p.jugadores }, (_, i) => `p${i + 1}`);
    estados.push(
      createGame(
        config,
        ids.map((id) => ({ id, name: id })),
        p.semilla,
      ),
    );
    const todos: GameState[] = [];
    const fin = playGame(config, p.jugadores, p.semilla, 600, {
      alAplicar: (s) => todos.push(s),
    });
    // Muestra repartida a lo largo de la partida, más los estados con algo pendiente.
    const paso = Math.max(1, Math.floor(todos.length / POR_PARTIDA));
    for (let i = 0; i < todos.length; i += paso) estados.push(todos[i] as GameState);
    const pendientes = todos.filter((s) => s.pendingConquestMove || s.pendingDefense);
    estados.push(...pendientes.slice(0, 3));
    estados.push(fin.state);
  }
  return estados.map((s) => congelar(structuredClone(s)));
}

/** RNG que registra si se consumió. */
function rngEspia(semilla: number): { rng: Rng; usado: () => boolean } {
  const base = createRng(semilla);
  let usado = false;
  const marcar = () => {
    usado = true;
  };
  return {
    rng: {
      int: (n) => (marcar(), base.int(n)),
      die: () => (marcar(), base.die()),
      shuffle: (xs) => (marcar(), base.shuffle(xs)),
      getState: () => base.getState(),
    },
    usado: () => usado,
  };
}

const TIPOS: Action["type"][] = [
  "SET_READY",
  "PICK_COLOR",
  "UPDATE_CONFIG",
  "START_GAME",
  "CLAIM",
  "PLACE",
  "PLACE_NEUTRAL",
  "CONFIRM_PLACEMENT",
  "CHOOSE_HQ",
  "DEFEND",
  "TRADE_CARDS",
  "ATTACK",
  "AUTO_ATTACK",
  "MOVE_AFTER_CONQUEST",
  "FORTIFY",
  "END_PHASE",
];

const CAMPOS = [
  "territory",
  "from",
  "to",
  "count",
  "dice",
  "stopAt",
  "cardIds",
  "bonusTerritory",
  "ready",
  "color",
  "config",
] as const;

/** Valores basura (o casi válidos) para cualquier campo de una acción. */
const basura: fc.Arbitrary<unknown> = fc.oneof(
  fc.constantFrom<unknown>(
    "__proto__",
    "constructor",
    "toString",
    "neutral",
    "",
    "zz",
    "n1",
    "s6",
    "e3",
    "c-n1",
    "comodin-1",
    "red",
    NaN,
    Infinity,
    -Infinity,
    -1,
    0,
    1,
    2,
    3,
    1.5,
    1e308,
    null,
    undefined,
    true,
    false,
    [],
    {},
    ["c-n1", "c-n1", "c-n1"],
    ["c-n1", "c-n2", "c-n3"],
    ["comodin-1", "comodin-2", "c-s1"],
    { maxPlayers: 2 },
    { mode: { type: "turn-limit", rounds: 1e12 } },
    { turnTimerSeconds: Infinity },
    JSON.parse('{"__proto__": {"contaminado": true}}') as unknown,
  ),
  fc.integer({ min: -5, max: 50 }),
  fc.string({ maxLength: 6 }),
  fc.array(fc.constantFrom<unknown>("c-n1", "c-n2", "c-s1", "comodin-1", 7, null), {
    maxLength: 4,
  }),
  fc.anything(),
);

/** Jugadores: los reales (según el estado) o basura. */
const jugador: fc.Arbitrary<unknown> = fc.oneof(
  fc.constantFrom<unknown>("p1", "p2", "p3", "p4"),
  fc.constantFrom<unknown>("neutral", "__proto__", "constructor", "", "zz", null, undefined, 7),
);

type Accion =
  | { tipo: "cualquiera"; valor: unknown }
  | { tipo: "armada"; type: unknown; campos: Partial<Record<(typeof CAMPOS)[number], unknown>> }
  | { tipo: "mutada"; i: number; campo: (typeof CAMPOS)[number]; valor: unknown };

const accion: fc.Arbitrary<Accion> = fc.oneof(
  fc.record({ tipo: fc.constant("cualquiera" as const), valor: fc.anything() }),
  fc.record({
    tipo: fc.constant("armada" as const),
    type: fc.oneof(fc.constantFrom<unknown>(...TIPOS), basura),
    campos: fc.dictionary(fc.constantFrom(...CAMPOS), basura, { maxKeys: 4 }) as fc.Arbitrary<
      Partial<Record<(typeof CAMPOS)[number], unknown>>
    >,
  }),
  fc.record({
    tipo: fc.constant("mutada" as const),
    i: fc.nat(),
    campo: fc.constantFrom(...CAMPOS),
    valor: basura,
  }),
);

/** Construye la acción concreta para un estado y un jugador. */
function concretar(s: GameState, p: unknown, a: Accion): unknown {
  switch (a.tipo) {
    case "cualquiera":
      return a.valor;
    case "armada":
      return { type: a.type, ...a.campos };
    case "mutada": {
      // Una acción válida de algún jugador con un campo reemplazado por basura.
      const quien = typeof p === "string" && Object.hasOwn(s.players, p) ? p : s.currentPlayer;
      const validas = quien ? validActions(s, quien) : [];
      const base = validas.length > 0 ? validas[a.i % validas.length] : { type: "END_PHASE" };
      return { ...base, [a.campo]: a.valor };
    }
  }
}

/** Invariantes de un estado aceptado. */
function comprobarInvariantes(antes: GameState, s: GameState, rng: Rng): void {
  const mapa = getMap(s.config.mapId);
  expect(mapa).toBeDefined();
  expect(s.rngState).toEqual(rng.getState());
  expect(Object.keys(s.territories).sort()).toEqual(
    (mapa?.territories ?? []).map((t) => t.id).sort(),
  );
  for (const [t, x] of Object.entries(s.territories)) {
    expect(Number.isInteger(x.armies), `${t} con ejércitos no enteros`).toBe(true);
    expect(x.armies, `${t} con ejércitos negativos`).toBeGreaterThanOrEqual(0);
    if (s.status !== "IN_TURN" && s.status !== "GAME_OVER") continue;
    expect(x.owner, `${t} sin dueño`).not.toBeNull();
    if (x.owner !== "neutral") expect(Object.hasOwn(s.players, x.owner as string)).toBe(true);
    if (t === s.pendingConquestMove?.to) expect(x.armies).toBe(0);
    else expect(x.armies, `${t} sin ejércitos`).toBeGreaterThanOrEqual(1);
  }
  for (const [id, j] of Object.entries(s.players)) {
    expect(Number.isInteger(j.armiesToPlace) && j.armiesToPlace >= 0, id).toBe(true);
    if (j.eliminated) {
      expect(Object.values(s.territories).some((x) => x.owner === id)).toBe(false);
    }
  }
  if (s.status !== "LOBBY") {
    // Conservación del mazo: no se crean ni se pierden cartas, ni hay repetidas.
    const total = (g: GameState) => [...g.deck, ...Object.values(g.hands).flat()].map((c) => c.id);
    const ids = total(s);
    expect(new Set(ids).size).toBe(ids.length);
    if (antes.status !== "LOBBY") {
      const retiradas = (g: GameState) => (g.headquarters ? Object.keys(g.headquarters).length : 0);
      expect(ids.length + retiradas(s)).toBe(total(antes).length + retiradas(antes));
    }
  }
  if (s.currentPlayer !== null) {
    expect(Object.hasOwn(s.players, s.currentPlayer)).toBe(true);
    if (s.status === "IN_TURN") expect(s.players[s.currentPlayer]?.eliminated).toBe(false);
  }
  expect(Object.prototype).not.toHaveProperty("contaminado");
}

describe("fuzz estructural de applyAction (ola final de arreglos)", () => {
  const estados = recolectarEstados();
  const fotos = estados.map((s) => JSON.stringify(s));

  it("con acciones y jugadores basura nunca lanza; un rechazo no muta ni consume azar; una aceptación cumple los invariantes", () => {
    const vistos = new Set<string>();
    fc.assert(
      fc.property(fc.nat(), jugador, accion, fc.nat(), (i, p, a, semilla) => {
        const k = i % estados.length;
        const s = estados[k] as GameState;
        const act = concretar(s, p, a);
        const espia = rngEspia(semilla);
        const r = applyAction(s, p as PlayerId, act as Action, espia.rng, 1000);
        expect(JSON.stringify(s)).toBe(fotos[k]);
        if (!r.ok) {
          vistos.add(`rechazo:${r.error}`);
          expect(espia.usado(), `rechazo ${r.error} consumió azar`).toBe(false);
          return;
        }
        vistos.add(`ok:${s.status}`);
        comprobarInvariantes(s, r.state, espia.rng);
      }),
      { numRuns: 20000, seed: 20261205 },
    );
    // Hubo rechazos de varios tipos y también aceptaciones.
    expect([...vistos].filter((v) => v.startsWith("rechazo:")).length).toBeGreaterThan(10);
    expect(vistos).toContain("ok:IN_TURN");
  }, 30_000);
});
