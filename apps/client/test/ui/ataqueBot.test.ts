import { describe, expect, it } from "vitest";
import type { GameEvent } from "@territorios/shared";
import { ataqueBot } from "../../src/ui/partida/ataqueBot";
import { ganaDefensor } from "../../src/ui/partida/batalla/BatallaDados";

const esBot = (p: string) => p === "bot";
const tirada = (attacker: string, aL: number, dL: number): GameEvent => ({
  type: "BATTLE_RESOLVED",
  attacker,
  defender: "p1",
  from: "a",
  to: "b",
  attackerDice: [6],
  defenderDice: [5],
  attackerLosses: aL,
  defenderLosses: dL,
});

describe("ataqueBot (ADR-0029)", () => {
  it("muestra la flecha del ataque del bot y estalla quien pierde", () => {
    const r = ataqueBot(
      [{ type: "PHASE_CHANGED", phase: "ATTACK", player: "bot" }, tirada("bot", 1, 1)],
      esBot,
    );
    expect(r.flecha).toEqual({ desde: "a", hasta: "b" });
    expect(r.estallidos?.ids).toEqual(["a", "b"]);
  });

  it("la misma tirada da la misma clave; otra tirada, otra", () => {
    const e = tirada("bot", 0, 1);
    const a = ataqueBot([e], esBot).estallidos?.clave;
    expect(ataqueBot([e], esBot).estallidos?.clave).toBe(a);
    expect(ataqueBot([e, tirada("bot", 1, 0)], esBot).estallidos?.clave).not.toBe(a);
  });

  it("nada si ataca un humano, tras cambiar de fase o tras mover lo conquistado", () => {
    expect(ataqueBot([tirada("p1", 1, 0)], esBot)).toEqual({ flecha: null, estallidos: null });
    expect(
      ataqueBot(
        [tirada("bot", 1, 0), { type: "PHASE_CHANGED", phase: "FORTIFY", player: "bot" }],
        esBot,
      ),
    ).toEqual({ flecha: null, estallidos: null });
    const movido = ataqueBot(
      [
        tirada("bot", 0, 1),
        { type: "ARMIES_MOVED", from: "a", to: "b", count: 1, reason: "conquest" },
      ],
      esBot,
    );
    expect(movido.flecha).toBeNull();
  });
});

describe("ganaDefensor", () => {
  it("los empates son del defensor; gana si el atacante pierde más", () => {
    expect(ganaDefensor([4], [4])).toBe(true);
    expect(ganaDefensor([6, 2], [5, 3])).toBe(false); // 1 y 1
    expect(ganaDefensor([3, 3], [5, 3])).toBe(true);
    expect(ganaDefensor([6], [2])).toBe(false);
  });
});
