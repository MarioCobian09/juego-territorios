import { describe, expect, it } from "vitest";
import { createGame, type GameState } from "@territorios/shared";
import { ajustarDefensa } from "../src/rooms/defensa";
import { configuracionPorDefecto } from "../src/http/salas";

function conJugadores(bots: boolean[], defenderDice?: "auto-max"): GameState {
  const config = { ...configuracionPorDefecto(), ...(defenderDice ? { defenderDice } : {}) };
  const e = createGame(config, [], 1);
  const players = Object.fromEntries(
    bots.map((isBot, i) => [`j${i + 1}`, { isBot }]),
  ) as unknown as GameState["players"];
  return { ...e, players };
}

describe("dados del defensor en línea (ADR-0029)", () => {
  it("las salas nacen con el defensor eligiendo", () => {
    expect(configuracionPorDefecto().defenderDice).toBe("defender-chooses");
  });
  it("con dos humanos, cada defensor elige", () => {
    expect(ajustarDefensa(conJugadores([false, false, true])).config.defenderDice).toBe(
      "defender-chooses",
    );
  });
  it("con un humano y bots, el máximo automático", () => {
    expect(ajustarDefensa(conJugadores([false, true, true])).config.defenderDice).toBe("auto-max");
  });
  it("respeta el máximo automático fijado a mano", () => {
    expect(ajustarDefensa(conJugadores([false, false], "auto-max")).config.defenderDice).toBe(
      "auto-max",
    );
  });
});
