// Efectos deducidos del registro: pintura desde el lado del ataque, tropas que viajan y canjes.
import { describe, expect, it } from "vitest";
import type { GameEvent } from "@territorios/shared";
import { entrada } from "../../src/mapa/pintura";
import { origenesDeAtaque, ultimoCanje, ultimoViaje } from "../../src/ui/partida/efectosMapa";
import { filaDe } from "../../src/ui/partida/FranjaCombate";

const batalla = (from: string, to: string): GameEvent => ({
  type: "BATTLE_RESOLVED",
  attacker: "p1",
  defender: "p2",
  from,
  to,
  attackerDice: [6],
  defenderDice: [1],
  attackerLosses: 0,
  defenderLosses: 1,
});
const turno: GameEvent = { type: "TURN_STARTED", player: "p2", turn: 2, deadline: null };
const canje: GameEvent = {
  type: "CARDS_TRADED",
  player: "p1",
  cards: ["1", "2", "3"],
  symbols: ["infantry", "cavalry", "artillery"],
  armies: 4,
  territoryBonus: null,
} as unknown as GameEvent;

describe("efectosMapa", () => {
  it("recuerda el último origen de cada territorio atacado", () => {
    expect(origenesDeAtaque([batalla("a", "c"), batalla("b", "c"), batalla("a", "d")])).toEqual({
      c: "b",
      d: "a",
    });
  });

  it("el viaje es el último movimiento y conserva su clave al crecer el registro", () => {
    const mov: GameEvent = {
      type: "ARMIES_MOVED",
      player: "p1",
      from: "a",
      to: "b",
      count: 3,
      reason: "fortify",
    } as GameEvent;
    const v = ultimoViaje([batalla("a", "b"), mov]);
    expect(v).toMatchObject({ desde: "a", hasta: "b", n: 3 });
    expect(ultimoViaje([mov, turno])?.clave).toBe(v?.clave);
    expect(ultimoViaje([mov, ...Array.from({ length: 9 }, () => turno)])).toBeNull();
  });

  it("solo hay canje que enseñar en el turno en que se hizo", () => {
    expect(ultimoCanje([canje])).toMatchObject({ jugador: "p1", ejercitos: 4 });
    expect(ultimoCanje([canje, turno])).toBeNull();
  });

  it("la pintura entra por el lado desde el que se atacó", () => {
    const caja = { x: 0, y: 0, width: 100, height: 100 } as Parameters<typeof entrada>[0];
    const izq = JSON.stringify(entrada(caja, [-50, 50]));
    const der = JSON.stringify(entrada(caja, [150, 50]));
    expect(izq).not.toBe(der);
  });
});

describe("franja de combate", () => {
  it("pone como mucho seis figuras y la de atrás resume el tamaño", () => {
    expect(filaDe(1)).toEqual(["infantry"]);
    expect(filaDe(3)).toHaveLength(3);
    expect(filaDe(6).at(-1)).toBe("cavalry");
    expect(filaDe(30)).toHaveLength(6);
    expect(filaDe(30).at(-1)).toBe("artillery");
  });
});
