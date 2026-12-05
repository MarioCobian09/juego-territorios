// Pruebas de propiedades (fast-check) sobre estados alcanzados jugando partidas al azar:
// SPEC-UX-003 CA-5 (acciones válidas y sugerencias siempre aceptadas), foco 1 de revisión
// (acciones del jugador equivocado), Ruling D (los rechazos no consumen azar) y tiempo agotado.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type {
  Action,
  ApplyResult,
  ErrorCode,
  GameConfig,
  GameMode,
  GameState,
  PlayerId,
  Rng,
} from "../src/index";
import {
  applyTimeout,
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
import { activePlayers } from "../src/engine/consultas";
import { mustTrade } from "../src/engine/refuerzo";
import { applyPreset, createGame } from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import { configBase, congelar, rngProhibido } from "./ayudantes";

type Preset = "recommended" | "official-2016";

interface Escenario {
  semilla: number;
  preset: Preset;
  modo: GameMode;
  jugadores: number;
  pasos: number;
}

const MODOS: GameMode[] = [
  { type: "world-conquest" },
  { type: "secret-missions" },
  { type: "headquarters", short: false },
  { type: "headquarters", short: true },
  { type: "turn-limit", rounds: 2 },
  { type: "turn-limit", rounds: 5 },
];

/** Escenarios: los dos presets, los cuatro modos, 3–4 jugadores (y 2 donde se permite), mapa `prueba`. */
const escenario: fc.Arbitrary<Escenario> = fc
  .record({
    semilla: fc.integer({ min: 0, max: 0x7fff_ffff }),
    preset: fc.constantFrom<Preset>("recommended", "official-2016"),
    modo: fc.constantFrom(...MODOS),
    jugadores: fc.integer({ min: 2, max: 4 }),
    pasos: fc.integer({ min: 0, max: 400 }),
  })
  .map((e) => {
    const admiteDos = e.modo.type === "world-conquest" || e.modo.type === "turn-limit";
    return { ...e, jugadores: e.jugadores === 2 && !admiteDos ? 3 : e.jugadores };
  });

function aceptado(r: ApplyResult, detalle: string): Extract<ApplyResult, { ok: true }> {
  if (!r.ok) throw new Error(`rechazada con ${r.error}: ${detalle}`);
  return r;
}

/**
 * Juega `pasos` acciones elegidas al azar (con el RNG de la semilla) entre las de
 * `validActions` de todos los jugadores; de vez en cuando aplica el tiempo agotado.
 * Cada acción elegida debe aceptarse. Llama a `visitar` con uno de cada `CADA` estados intermedios.
 */
type Opcion = readonly [PlayerId, Action];

/**
 * Elige una opción al azar: primero un tipo de acción y después una acción de ese tipo (así
 * los turnos avanzan). Los canjes opcionales se descartan 3 de cada 4 veces, para que
 * aparezcan manos de 5 o más cartas y canjes obligatorios.
 */
function elegir(s: GameState, opciones: readonly Opcion[], rng: Rng): Opcion {
  const obligatorio = s.currentPlayer !== null && mustTrade(s, s.currentPlayer);
  let candidatas = opciones;
  if (!obligatorio && rng.int(4) !== 0) {
    const sinCanje = opciones.filter(([, a]) => a.type !== "TRADE_CARDS");
    if (sinCanje.length > 0) candidatas = sinCanje;
  }
  const tiposDisponibles = [...new Set(candidatas.map(([, a]) => a.type))];
  const tipo = tiposDisponibles[rng.int(tiposDisponibles.length)];
  const delTipo = candidatas.filter(([, a]) => a.type === tipo);
  return delTipo[rng.int(delTipo.length)] as Opcion;
}

/** Cada cuántos pasos se comprueba también un estado intermedio. */
const CADA = 5;

function jugar(e: Escenario, visitar: (s: GameState) => void): GameState {
  const rng = createRng(e.semilla);
  const ids = Array.from({ length: e.jugadores }, (_, i) => `j${i + 1}`);
  const config: GameConfig = applyPreset(
    configBase({ mode: e.modo, maxPlayers: e.jugadores as GameConfig["maxPlayers"] }),
    e.preset,
  );
  let s = createGame(
    config,
    ids.map((id) => ({ id, name: id })),
    e.semilla,
  );
  for (const id of ids.slice(1)) {
    s = aceptado(applyAction(s, id, { type: "SET_READY", ready: true }, rng), "SET_READY").state;
  }
  s = aceptado(applyAction(s, "j1", { type: "START_GAME" }, rng), "START_GAME").state;

  for (let i = 0; i < e.pasos && s.status !== "GAME_OVER"; i++) {
    if (i % CADA === CADA - 1) visitar(s);
    const now = i * 1000;
    if (rng.int(25) === 0) {
      s = aceptado(applyTimeout(s, rng, now), `applyTimeout en ${s.status}`).state;
      continue;
    }
    const actual = s;
    const opciones = ids.flatMap((p) => validActions(actual, p).map((a) => [p, a] as const));
    if (opciones.length === 0) throw new Error(`nadie tiene acciones en ${s.status}`);
    const [p, a] = elegir(actual, opciones, rng);
    s = aceptado(applyAction(s, p, a, rng, now), `${p} ${JSON.stringify(a)} en ${s.status}`).state;
  }
  return s;
}

/** Aplica sobre el estado congelado y exige que se acepte. */
function acepta(s: GameState, p: PlayerId, a: Action): GameState {
  const r = applyAction(s, p, a, createRng(11), 0);
  if (!r.ok) throw new Error(`${p} ${JSON.stringify(a)} rechazada con ${r.error} en ${s.status}`);
  return r.state;
}

/** CA-5: toda acción de validActions se acepta. */
function comprobarAcciones(s: GameState): void {
  for (const p of Object.keys(s.players)) {
    for (const a of validActions(s, p)) acepta(s, p, a);
  }
  if (s.status !== "GAME_OVER") {
    const alguien = Object.keys(s.players).some((p) => validActions(s, p).length > 0);
    expect(alguien, `nadie puede actuar en ${s.status}`).toBe(true);
  }
}

/** CA-5: toda sugerencia aplicable se acepta. */
function comprobarSugerencias(s: GameState): void {
  if (s.status === "SETUP_CLAIM" && s.currentPlayer) {
    const t = suggestDraftTerritory(s, s.currentPlayer);
    expect(t).not.toBeNull();
    acepta(s, s.currentPlayer, { type: "CLAIM", territory: t as string });
  }
  if (s.status === "SETUP_HQ") {
    for (const p of s.turnOrder) {
      if (Object.hasOwn(s.pendingHqChoices, p)) continue;
      acepta(s, p, { type: "CHOOSE_HQ", territory: suggestHq(s, p) as string });
    }
  }
  if (s.status !== "IN_TURN" || s.pendingDefense || !s.currentPlayer) return;
  const p = s.currentPlayer;
  const acciones = validActions(s, p);

  if (s.pendingConquestMove) {
    acepta(s, p, { type: "MOVE_AFTER_CONQUEST", count: suggestConquestMove(s) as number });
    return;
  }
  if (acciones.some((a) => a.type === "TRADE_CARDS")) {
    const g = suggestTrade(s, p);
    expect(g).not.toBeNull();
    const cardIds = g as [string, string, string];
    acepta(s, p, { type: "TRADE_CARDS", cardIds });
    const bono = suggestBonusTerritory(s, p, cardIds);
    if (bono !== null) acepta(s, p, { type: "TRADE_CARDS", cardIds, bonusTerritory: bono });
  }
  if (acciones.some((a) => a.type === "PLACE")) {
    let r = s;
    let total = 0;
    for (const x of suggestReinforcements(s, p)) {
      expect(s.territories[x.territory]?.owner).toBe(p);
      total += x.count;
      r = acepta(r, p, { type: "PLACE", territory: x.territory, count: x.count });
    }
    expect(total).toBe(s.players[p]?.armiesToPlace);
  }
  for (const a of acciones) {
    if (a.type === "ATTACK") {
      const dice = suggestAttackDice(s, a.from);
      expect(dice).not.toBeNull();
      acepta(s, p, { ...a, dice: dice as 1 | 2 | 3 });
    }
    if (a.type === "FORTIFY") {
      const count = suggestFortifyCount(s, a.from);
      expect(count).not.toBeNull();
      acepta(s, p, { ...a, count: count as number });
    }
  }
}

const ERRORES_DE_TURNO: readonly ErrorCode[] = ["NOT_YOUR_TURN", "WRONG_PHASE"];

/**
 * Foco 1: una acción válida del jugador en turno (o del defensor), hecha por otro jugador,
 * se rechaza con NOT_YOUR_TURN o WRONG_PHASE, sin cambiar el estado ni consumir azar (Ruling D).
 */
function comprobarJugadorEquivocado(s: GameState): void {
  let duenoDelTurno: PlayerId | null = null;
  if (s.status === "IN_TURN" && s.pendingDefense && s.pendingAttack) {
    const d = s.territories[s.pendingAttack.to]?.owner;
    duenoDelTurno = typeof d === "string" && d !== "neutral" ? d : null;
  } else if (s.status === "IN_TURN" || s.status === "SETUP_CLAIM") {
    duenoDelTurno = s.currentPlayer;
  } else if (s.status === "SETUP_PLACE" && s.config.initialPlacement === "one-by-one") {
    duenoDelTurno = s.currentPlayer;
  }
  if (duenoDelTurno === null) return;
  const otros = activePlayers(s).filter((q) => q !== duenoDelTurno);
  for (const a of validActions(s, duenoDelTurno)) {
    for (const q of otros) {
      const r = applyAction(s, q, a, rngProhibido(), 0);
      expect(r.ok, `${q} ${JSON.stringify(a)} debió rechazarse`).toBe(false);
      if (!r.ok) expect(ERRORES_DE_TURNO).toContain(r.error);
    }
  }
}

/** applyTimeout deja un estado en el que la partida sigue (o terminó) y la siguiente acción se acepta. */
function comprobarTiempo(s: GameState): void {
  const r = applyTimeout(s, createRng(13), 0);
  if (s.status === "LOBBY") {
    expect(r).toEqual({ ok: false, error: "WRONG_PHASE" });
    return;
  }
  if (s.status === "GAME_OVER") {
    expect(r).toEqual({ ok: false, error: "INVALID_ACTION" });
    return;
  }
  const ok = aceptado(r, `applyTimeout en ${s.status}`);
  expect(ok.events[0]?.type).toBe("TURN_TIMED_OUT");
  const t = ok.state;
  if (s.status === "IN_TURN" && !s.pendingDefense && t.status === "IN_TURN") {
    // Terminó el turno del jugador actual, con todos sus refuerzos colocados (CA-14).
    expect(t.turn).toBe(s.turn + 1);
    expect(t.currentPlayer).not.toBe(s.currentPlayer);
    expect(t.players[s.currentPlayer as PlayerId]?.armiesToPlace).toBe(0);
  }
  if (t.status === "GAME_OVER") return;
  const siguiente = Object.keys(t.players).find((p) => validActions(t, p).length > 0);
  expect(siguiente, `nadie puede actuar tras applyTimeout en ${t.status}`).toBeDefined();
  acepta(t, siguiente as PlayerId, validActions(t, siguiente as PlayerId)[0] as Action);
}

/** Situación de un estado, para comprobar que los recorridos las cubren. */
function situacion(s: GameState): string {
  if (s.status !== "IN_TURN") return s.status;
  if (s.pendingDefense) return "defensa";
  if (s.pendingConquestMove) return "conquista";
  if (s.currentPlayer && mustTrade(s, s.currentPlayer)) return "canje";
  return `IN_TURN/${s.phase}`;
}

/** Todas las comprobaciones sobre un estado alcanzado (congelado en profundidad). */
function comprobarTodo(s: GameState, vistas: Set<string>): void {
  vistas.add(situacion(s));
  const antes = structuredClone(s);
  congelar(s);
  comprobarAcciones(s);
  comprobarSugerencias(s);
  comprobarJugadorEquivocado(s);
  comprobarTiempo(s);
  expect(s).toEqual(antes);
}

describe("propiedades sobre partidas jugadas al azar (mapa prueba)", () => {
  it("SPEC-UX-003 CA-5: toda acción de validActions y toda sugerencia aplicable se aceptan; foco 1; tiempo agotado", () => {
    const vistas = new Set<string>();
    fc.assert(
      fc.property(escenario, (e) => {
        const final = jugar(e, (s) => comprobarTodo(s, vistas));
        comprobarTodo(final, vistas);
      }),
      { numRuns: 300, seed: 20261205 },
    );
    // Los recorridos cubren la preparación, cada situación del turno y el final.
    for (const x of [
      "SETUP_CLAIM",
      "SETUP_PLACE",
      "SETUP_HQ",
      "IN_TURN/REINFORCE",
      "IN_TURN/ATTACK",
      "IN_TURN/FORTIFY",
      "defensa",
      "conquista",
      "canje",
      "GAME_OVER",
    ]) {
      expect(vistas, x).toContain(x);
    }
  }, 60_000);
});
