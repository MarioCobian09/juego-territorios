// Pruebas hostiles del motor con cantidades extremas (Fase 2, Tarea 4): `count` y `stopAt`
// negativos, cero, fraccionarios, no numéricos y 2^53−1 se rechazan sin lanzar, sin consumir
// el RNG y sin tocar el estado de entrada (congelado en profundidad).
import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameState, Rng } from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { validActions } from "../src/engine/acciones-validas";
import { applyPreset } from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import { playGame } from "../src/bots/bot";
import { configBase, congelar, rngProhibido } from "./ayudantes";

const EXTREMOS: unknown[] = [
  -1,
  -(2 ** 53 - 1),
  0,
  0.5,
  1.5,
  2 ** 53 - 1,
  2 ** 53,
  Number.MAX_VALUE,
  -0,
  NaN,
  Infinity,
  -Infinity,
  "1",
  null,
  undefined,
  true,
  [1],
  { valueOf: () => 1 },
];

function estados(): GameState[] {
  const salida: GameState[] = [];
  for (const [semilla, jugadores, preset] of [
    [3, 3, "recommended"],
    [5, 4, "official-2016"],
  ] as const) {
    const config: GameConfig = applyPreset(
      configBase({ maxPlayers: jugadores as GameConfig["maxPlayers"] }),
      preset,
    );
    const todos: GameState[] = [];
    playGame(config, jugadores, semilla, 600, { alAplicar: (s) => todos.push(s) });
    const paso = Math.max(1, Math.floor(todos.length / 40));
    for (let i = 0; i < todos.length; i += paso) salida.push(todos[i] as GameState);
    salida.push(...todos.filter((s) => s.pendingConquestMove).slice(0, 3));
  }
  return salida.map((s) => congelar(structuredClone(s)));
}

function conCampo(a: Action, campo: "count" | "stopAt", valor: unknown): Action {
  return { ...a, [campo]: valor } as unknown as Action;
}

describe("motor: count y stopAt hostiles", () => {
  const todos = estados();

  it("hay estados con acciones que llevan count o stopAt", () => {
    const tipos = new Set<string>();
    for (const s of todos)
      for (const p of Object.keys(s.players)) for (const a of validActions(s, p)) tipos.add(a.type);
    for (const t of ["PLACE", "FORTIFY", "MOVE_AFTER_CONQUEST", "AUTO_ATTACK"]) {
      expect(tipos.has(t), t).toBe(true);
    }
  });

  it("todo valor extremo se rechaza sin lanzar, sin consumir RNG y sin tocar la entrada", () => {
    const antes = JSON.stringify(todos);
    let probadas = 0;
    for (const s of todos) {
      for (const p of Object.keys(s.players)) {
        for (const base of validActions(s, p)) {
          const campo =
            base.type === "AUTO_ATTACK"
              ? "stopAt"
              : base.type === "PLACE" ||
                  base.type === "FORTIFY" ||
                  base.type === "MOVE_AFTER_CONQUEST"
                ? "count"
                : null;
          if (campo === null) continue;
          for (const v of EXTREMOS) {
            const a = conCampo(base, campo, v);
            let r;
            expect(
              () => {
                r = applyAction(s, p, a, rngProhibido(), 1000);
              },
              `${base.type}.${campo}=${String(v)}`,
            ).not.toThrow();
            expect(r, `${base.type}.${campo}=${String(v)}`).toMatchObject({ ok: false });
            probadas++;
          }
        }
      }
    }
    expect(probadas).toBeGreaterThan(500);
    expect(JSON.stringify(todos)).toBe(antes);
  });

  it("un rechazo con valor extremo deja el rngState exacto (con RNG real)", () => {
    const s = todos.find((e) => e.pendingConquestMove) as GameState;
    const jugador = s.currentPlayer as string;
    const rng: Rng = createRng(1);
    const antes = JSON.stringify(rng.getState());
    for (const v of [-1, 2 ** 53 - 1, NaN]) {
      for (const base of validActions(s, jugador)) {
        if (base.type !== "MOVE_AFTER_CONQUEST") continue;
        const r = applyAction(s, jugador, conCampo(base, "count", v), rng, 1);
        expect(r.ok).toBe(false);
      }
    }
    expect(JSON.stringify(rng.getState())).toBe(antes);
  });
});
