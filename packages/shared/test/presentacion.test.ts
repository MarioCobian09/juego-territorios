// La presentación del principio (ADR-0050): qué se enseña, cuánto dura y quién la espera.
import { describe, expect, it } from "vitest";
import type { Dinamicas, GameEvent, GameState } from "../src/index";
import {
  ESPERA,
  RITMO_NORMAL,
  duracionInicio,
  escenasDeInicio,
  esperaDeBot,
  recienEmpezada,
} from "../src/engine/presentacion";
import { reinforcementsFor, startTurn } from "../src/engine/refuerzo";
import { aplicarOk, estadoEnTurno, rngFijo } from "./ayudantes";

const DIN: Dinamicas = {
  places: { n1: "port", s1: "arsenal", s2: "arsenal", e1: "factory" },
  loaded: [],
  resting: [],
  struck: [],
  shields: {},
  portTargets: {},
};

function empezada(cambios: Partial<GameState> = {}): GameState {
  const base = { ...estadoEnTurno({ jugadores: 4, duenos: {} }), turn: 0, ...cambios };
  return startTurn(base, "p1", 0).state;
}

describe("escenas", () => {
  it("jugadores en orden de turno, luego las capitales y cada tipo de lugar una vez", () => {
    const s = empezada({ dynamics: DIN, headquarters: { p1: "n1", p2: "n2" } });
    expect(escenasDeInicio(s).map((e) => ("lugar" in e ? e.lugar : e.tipo))).toEqual([
      ...["jugador", "jugador", "jugador", "jugador"],
      "capitales",
      ...["arsenal", "port", "factory"],
    ]);
  });

  it("es corta, también con diez jugadores y de todo", () => {
    expect(duracionInicio(empezada())).toBeLessThan(3000);
    const lleno = {
      ...DIN,
      places: { ...DIN.places, n2: "airport", n3: "radar", n4: "fortress" } as const,
    };
    const s = empezada({ dynamics: lleno, headquarters: { p1: "n1" } });
    const diez = Array.from({ length: 10 }, (_, i) => `p${i + 1}`);
    const territories = Object.fromEntries(
      Object.keys(s.territories).map((t, i) => [t, { owner: diez[i % 10]!, armies: 1 }]),
    );
    expect(duracionInicio({ ...s, turnOrder: diez, territories })).toBeLessThan(8000);
  });
});

describe("quién la espera", () => {
  it("el bot que empieza, hasta su primera jugada; después, nadie", () => {
    const s = empezada({ dynamics: DIN });
    expect(recienEmpezada(s)).toBe(true);
    expect(esperaDeBot(s, [])).toBe(duracionInicio(s));
    const r = aplicarOk(s, "p1", { type: "PLACE", territory: "n1", count: 1 }, rngFijo([]));
    expect(esperaDeBot(r.state, r.events)).toBe(0);
    expect(recienEmpezada({ ...s, turn: 2 })).toBe(false);
  });

  it("espera a que se vean el aviso de turno, lo que recibe y sus misiles, uno tras otro", () => {
    const base = estadoEnTurno({
      duenos: { n1: "p1", n2: "p2" },
      ejercitos: { n2: 7 },
      fase: "REINFORCE",
    });
    const s: GameState = {
      ...base,
      turn: 5,
      dynamics: { ...DIN, places: { n1: "arsenal" }, loaded: ["n1"] },
    };
    expect(esperaDeBot(s, [])).toBe(0);
    const turno = { type: "TURN_STARTED", player: "p1", turn: 5, deadline: null } as const;
    const recibe: GameEvent = { type: "BOMB_GRANTED", player: "p1", territories: ["n1"] };
    expect(esperaDeBot(s, [turno])).toBe(ESPERA.TURN_STARTED);
    expect(esperaDeBot(s, [turno, recibe])).toBeGreaterThan(ESPERA.TURN_STARTED ?? 0);
    const r = aplicarOk(
      { ...s, phase: "ATTACK" },
      "p1",
      { type: "BOMB", territory: "n2" },
      rngFijo([]),
    );
    expect(esperaDeBot(r.state, r.events)).toBe(ESPERA.BOMB_DROPPED);
  });

  it("tras conquistar o mover tropas espera a que se vea; tras una tirada sin más, no", () => {
    const s: GameState = { ...estadoEnTurno({ duenos: {} }), turn: 5, phase: "ATTACK" };
    const mueve = (reason: "conquest" | "fortify") =>
      ({ type: "ARMIES_MOVED", from: "n1", to: "n2", count: 1, reason }) as const;
    expect(esperaDeBot(s, [mueve("conquest")])).toBe(0);
    expect(esperaDeBot(s, [mueve("fortify")])).toBeGreaterThan(0);
    const conquista = { type: "TERRITORY_CONQUERED", territory: "n1", by: "p1", from: "p2" };
    expect(esperaDeBot(s, [conquista as GameEvent])).toBeGreaterThan(0);
  });

  it("no gasta el tiempo del primer turno", () => {
    const base = estadoEnTurno({ duenos: {}, config: { turnTimerSeconds: 60 } });
    const uno = startTurn({ ...base, turn: 0 }, "p1", 1000).state;
    expect(uno.turnDeadline).toBe(61_000 + Math.round(duracionInicio(uno) * RITMO_NORMAL));
    expect(startTurn(uno, "p2", 1000).state.turnDeadline).toBe(61_000);
    expect(uno.players["p1"]?.armiesToPlace).toBe(reinforcementsFor(uno, "p1").total);
  });
});
