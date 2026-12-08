import { describe, expect, it } from "vitest";
import type { GameEvent } from "@territorios/shared";
import { lineaRegistro, lineasRegistro } from "../../src/ui/partida/resumen";

const NOMBRES: Record<string, string> = { j1: "Ana", j2: "Beto", j3: "Carla" };
const nombrador = (yo?: string) => ({
  jugador: (id: string) => (id === "neutral" ? "Los neutrales" : (NOMBRES[id] ?? id)),
  territorio: (id: string) => `T-${id}`,
  ...(yo !== undefined ? { yo } : {}),
});

const batalla = (
  extra: Partial<Extract<GameEvent, { type: "BATTLE_RESOLVED" }>> = {},
): GameEvent => ({
  type: "BATTLE_RESOLVED",
  attacker: "j1",
  defender: "j2",
  from: "a",
  to: "b",
  attackerDice: [6],
  defenderDice: [2],
  attackerLosses: 0,
  defenderLosses: 1,
  ...extra,
});

describe("registro (pendientes de la Fase 1, D11)", () => {
  it("BATTLE_RESOLVED dice quién atacó a quién, los dados y las bajas", () => {
    expect(lineaRegistro(batalla(), nombrador())).toBe("Ana atacó a Beto: 6 – 2 (bajas: 0 y 1)");
  });

  it("con varios dados los muestra de mayor a menor, y las bajas de cada bando", () => {
    const e = batalla({
      attackerDice: [3, 6, 4],
      defenderDice: [1, 5],
      attackerLosses: 0,
      defenderLosses: 2,
    });
    expect(lineaRegistro(e, nombrador())).toBe("Ana atacó a Beto: 6, 4, 3 – 5, 1 (bajas: 0 y 2)");
  });

  it("contra neutrales dice «los neutrales» en minúscula", () => {
    expect(lineaRegistro(batalla({ defender: "neutral" }), nombrador())).toBe(
      "Ana atacó a los neutrales: 6 – 2 (bajas: 0 y 1)",
    );
  });

  it("CARD_AWARDED: a los demás les sale «Beto robó una carta»; al dueño, «Robaste una carta»", () => {
    const e: GameEvent = { type: "CARD_AWARDED", player: "j2" };
    expect(lineaRegistro(e, nombrador())).toBe("Beto robó una carta.");
    expect(lineaRegistro(e, nombrador("j1"))).toBe("Beto robó una carta.");
    expect(lineaRegistro(e, nombrador("j2"))).toBe("Robaste una carta.");
  });

  it("lineasRegistro conserva el orden de la más reciente a la más antigua", () => {
    const eventos: GameEvent[] = [
      batalla(),
      { type: "CARD_AWARDED", player: "j3" },
      batalla({ attacker: "j2", defender: "j3", attackerDice: [4], defenderDice: [4] }),
    ];
    expect(lineasRegistro(eventos, nombrador(), 8)).toEqual([
      "Beto atacó a Carla: 4 – 4 (bajas: 0 y 1)",
      "Carla robó una carta.",
      "Ana atacó a Beto: 6 – 2 (bajas: 0 y 1)",
    ]);
  });
});
