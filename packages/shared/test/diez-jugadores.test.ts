// Partidas de 7 a 10 jugadores en los mapas inventados (ADR-0034, SPEC-MAP-007).
import { describe, expect, it } from "vitest";
import { applyPreset, createGame, validateConfig } from "../src/engine/partida";
import { getMap } from "../src/maps/registro";
import { playGame } from "../src/bots/bot";
import type { GameConfig, GameMode } from "../src/protocol/tipos";
import { configBase } from "./ayudantes";

const config = (mapId: string, n: number, mode: GameMode): GameConfig =>
  configBase({ mapId, mode, maxPlayers: n as GameConfig["maxPlayers"] });
const jugadores = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `j${i + 1}`, name: `J${i + 1}` }));

describe("partidas de hasta 10", () => {
  it("cada mapa inventado admite hasta su tope y ni uno más", () => {
    for (const [id, tope] of [
      ["archipielago", 10],
      ["pangea", 8],
      ["corona", 8],
    ] as const) {
      expect(getMap(id)?.players.max).toBe(tope);
      expect(validateConfig(config(id, tope, { type: "world-conquest" }), tope)).toBeNull();
      expect(validateConfig(config(id, tope + 1, { type: "world-conquest" }))).toBe(
        "INVALID_CONFIG",
      );
    }
  });

  it("los 10 jugadores salen con colores distintos", () => {
    const s = createGame(config("archipielago", 10, { type: "world-conquest" }), jugadores(10), 3);
    expect(new Set(Object.values(s.players).map((p) => p.color)).size).toBe(10);
  });

  it.each([
    ["archipielago", 10, { type: "world-conquest" }],
    ["archipielago", 10, { type: "secret-missions" }],
    ["archipielago", 10, { type: "headquarters", short: true }],
    ["archipielago", 10, { type: "turn-limit", rounds: 5 }],
    ["pangea", 8, { type: "secret-missions" }],
    ["corona", 8, { type: "world-conquest" }],
    ["japon", 4, { type: "secret-missions" }],
    ["norteamerica", 4, { type: "secret-missions" }],
    ["britanicas", 4, { type: "secret-missions" }],
  ] as [string, number, GameMode][])("%s con %i bots termina (%o)", (mapa, n, modo) => {
    // Con las reglas recomendadas (canjes crecientes), que son las de la sala: con las fijas, 10 bots se alargan mucho.
    const r = playGame(applyPreset(config(mapa, n, modo), "recommended"), n, 7);
    expect(r.state.status).toBe("GAME_OVER");
  });
});
