import { describe, expect, it } from "vitest";
import { accion, arrancar, estadoCompleto, montar } from "./ayudas";

describe("tiempo por turno en vivo", () => {
  it("en la preparación el plazo vuelve a contar desde ahora", () => {
    const m = montar({ config: { turnTimerSeconds: 60, initialPlacement: "simultaneous" } });
    arrancar(m, 3);
    const antes = estadoCompleto(m).turnDeadline as number;
    m.nucleo.recibir("c1", accion(90, { type: "SET_TURN_TIMER", seconds: 300 }));
    const despues = estadoCompleto(m).turnDeadline as number;
    expect(estadoCompleto(m).config.turnTimerSeconds).toBe(300);
    expect(despues).toBeGreaterThan(antes);
    m.nucleo.recibir("c1", accion(91, { type: "SET_TURN_TIMER", seconds: null }));
    expect(estadoCompleto(m).turnDeadline).toBeNull();
  });
});
