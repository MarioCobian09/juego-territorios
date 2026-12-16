// Crónica (Fase 4): con solo los eventos públicos se reconstruye el tablero exacto de la partida.
import { describe, expect, it } from "vitest";
import type { GameConfig, GameEvent, GameMode, GameState } from "../src/index";
import {
  applyAction,
  applyPreset,
  botAction,
  createGame,
  createRng,
  cuadrosDe,
  estadisticasDe,
  aplicarAlTablero,
  nextActors,
  restoreRng,
  type Tablero,
} from "../src/index";
import { configBase } from "./ayudantes";

function jugar(config: GameConfig, jugadores: number, semilla: number, pasos: number) {
  let estado: GameState = createGame(
    config,
    Array.from({ length: jugadores }, (_, i) => ({
      id: `p${i + 1}`,
      name: `P${i + 1}`,
      color: (["red", "blue", "green", "yellow"] as const)[i] ?? "red",
      isBot: true,
    })),
    semilla,
  );
  for (const p of Object.keys(estado.players)) {
    const r = applyAction(estado, p, { type: "SET_READY", ready: true }, createRng(1), 0);
    if (r.ok) estado = r.state;
  }
  const rng = createRng(semilla);
  const eventos: GameEvent[] = [];
  let tablero: Tablero = {};
  const anfitrion = Object.keys(estado.players)[0] as string;
  for (let i = 0; i < pasos && estado.status !== "GAME_OVER"; i++) {
    const p = estado.status === "LOBBY" ? anfitrion : (nextActors(estado)[0] as string);
    const accion =
      estado.status === "LOBBY" ? ({ type: "START_GAME" } as const) : botAction(estado, p, rng);
    const r = applyAction(estado, p, accion, restoreRng(estado.rngState), 0);
    if (!r.ok) throw new Error(`${p}: ${r.error}`);
    estado = r.state;
    eventos.push(...r.events);
    for (const e of r.events) tablero = aplicarAlTablero(tablero, e);
    // Colocando en secreto hay ejércitos que aún no son públicos; en juego todo debe cuadrar.
    if (estado.status === "IN_TURN" || estado.status === "GAME_OVER")
      expect(tablero, `paso ${i}`).toEqual(estado.territories);
  }
  return { estado, eventos };
}

const MODOS: GameMode[] = [
  { type: "world-conquest" },
  { type: "headquarters", short: false },
  { type: "turn-limit", rounds: 6 },
];

describe("crónica", () => {
  for (const [nombre, extra] of [
    ["al azar y en secreto", { initialPlacement: "simultaneous" }],
    ["al azar y por turnos", { initialPlacement: "one-by-one" }],
    ["eligiendo territorios", { territoryDistribution: "draft", initialPlacement: "one-by-one" }],
  ] as const) {
    it.each(MODOS)(`reconstruye el tablero de cada paso (${nombre}, $type)`, (mode) => {
      for (const jugadores of mode.type === "headquarters" ? [3, 4] : [2, 3]) {
        const config = { ...applyPreset(configBase({ mode }), "recommended"), ...extra };
        const { estado, eventos } = jugar(config as GameConfig, jugadores, 7 + jugadores, 900);
        expect(estado.turn).toBeGreaterThan(3);
        const cuadros = cuadrosDe(eventos);
        expect(cuadros.at(-1)?.tablero).toEqual(estado.territories);
      }
    });
  }

  it("las estadísticas cuadran entre sí", () => {
    const config = applyPreset(configBase({ mode: { type: "world-conquest" } }), "recommended");
    const { estado, eventos } = jugar(config, 3, 5, 3000);
    const ids = Object.keys(estado.players);
    const e = estadisticasDe(eventos, ids);
    const total = (f: (x: (typeof e)[string]) => number) =>
      ids.reduce((n, id) => n + f(e[id] as (typeof e)[string]), 0);
    // Sin neutrales, lo que uno destruye es lo que otro pierde, y cada conquista tiene su pérdida.
    expect(total((x) => x.conquistas)).toBeGreaterThan(5);
    expect(total((x) => x.conquistas)).toBe(total((x) => x.perdidos));
    expect(total((x) => x.bajasCausadas)).toBe(total((x) => x.bajasSufridas));
    expect(total((x) => x.ataques)).toBe(
      eventos.filter((x) => x.type === "BATTLE_RESOLVED").length,
    );
    for (const id of ids) {
      const j = e[id] as (typeof e)[string];
      const tiene = Object.values(estado.territories).filter((t) => t.owner === id).length;
      expect(j.maximoTerritorios).toBeGreaterThanOrEqual(tiene);
    }
  });
});
