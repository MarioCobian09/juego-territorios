import { describe, expect, it } from "vitest";
import type { GameEvent } from "@territorios/shared";
import { destacados, evolucion } from "../../src/ui/resultados/datos";

const turno = (turn: number, player: string): GameEvent => ({
  type: "TURN_STARTED",
  turn,
  player,
  deadline: null,
});
const conquista = (territory: string, by: string): GameEvent => ({
  type: "TERRITORY_CONQUERED",
  territory,
  by,
  from: "a",
});

const EVENTOS: GameEvent[] = [
  {
    type: "TERRITORIES_ASSIGNED",
    assignments: { a: "p1", b: "p2", c: "p2", d: "p2", e: "p2" },
  } as GameEvent,
  turno(1, "p1"),
  conquista("b", "p1"),
  conquista("c", "p1"),
  turno(2, "p2"),
  conquista("d", "p1"),
  conquista("e", "p1"),
  { type: "PLAYER_ELIMINATED", player: "p2", by: "p1", cardsTransferred: 0 },
  { type: "GAME_OVER", winner: "p1", reason: "world-conquest" },
];
const NOMBRES: Record<string, string> = { p1: "Ana", p2: "Luis" };

describe("cuentas de la pantalla final", () => {
  it("la evolución tiene un punto por turno y otro al final", () => {
    expect(evolucion(EVENTOS, ["p1", "p2"]).map((p) => [p.turno, p.territorios])).toEqual([
      [1, { p1: 1, p2: 4 }],
      [2, { p1: 3, p2: 2 }],
      [2, { p1: 5, p2: 0 }],
    ]);
  });

  it("destaca conquistas, remontada y eliminaciones; no la suerte sin tiradas", () => {
    const r = destacados(EVENTOS, ["p1", "p2"], (id) => NOMBRES[id] ?? id);
    expect(r).toEqual([
      { titulo: "Más conquistas", jugador: "p1", detalle: "4 territorios conquistados" },
      { titulo: "Mayor remontada", jugador: "p1", detalle: "De 1 a 5 territorios" },
      { titulo: "Eliminación", jugador: "p1", detalle: "Dejó fuera a Luis" },
    ]);
  });
});
