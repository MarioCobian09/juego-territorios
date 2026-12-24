// Qué se ve en el mapa cuando pasa algo con las dinámicas (ADR-0046).
import { describe, expect, it } from "vitest";
import type { Dinamicas, GameEvent } from "@territorios/shared";
import type { Vista } from "../../src/sesion/tipos";
import { ultimaDinamica, vaPorMar } from "../../src/ui/partida/dinamicasMapa";

const turno: GameEvent = { type: "TURN_STARTED", player: "p1", turn: 3, deadline: null };
const lista: GameEvent = { type: "BOMB_GRANTED", player: "p1" };
const bomba: GameEvent = { type: "BOMB_DROPPED", player: "p1", territory: "brasil", removed: 4 };
const escudo: GameEvent = { type: "SHIELD_RAISED", player: "p1", territory: "alaska" };

function vista(din: Partial<Dinamicas> = {}, duenos: Record<string, string> = {}): Vista {
  return {
    publico: {
      config: { mapId: "clasico" },
      dynamics: { arsenal: "japon", port: "brasil", bombs: [], resting: [], shields: {}, ...din },
      territories: Object.fromEntries(
        Object.entries(duenos).map(([t, owner]) => [t, { owner, armies: 3 }]),
      ),
    },
  } as unknown as Vista;
}

describe("ultimaDinamica", () => {
  it("la bomba recibida se enseña en el arsenal", () => {
    expect(ultimaDinamica([turno, lista], vista())).toMatchObject({
      tipo: "bomba-lista",
      territorio: "japon",
    });
  });

  it("el misil sale del arsenal de quien la tira", () => {
    const d = ultimaDinamica([turno, lista, bomba], vista({}, { japon: "p1" }));
    expect(d).toMatchObject({ tipo: "bomba", territorio: "brasil", desde: "japon", quitados: 4 });
  });

  it("si ya perdió el arsenal, sale de una tierra suya junto al objetivo", () => {
    const d = ultimaDinamica([bomba], vista({}, { japon: "p2", "cono-sur": "p1" }));
    expect(d?.desde).toBe("cono-sur");
  });

  it("el blindaje, en su territorio; lo de otro turno ya no se enseña", () => {
    expect(ultimaDinamica([escudo], vista())).toMatchObject({
      tipo: "escudo",
      territorio: "alaska",
    });
    expect(ultimaDinamica([escudo, turno], vista())).toBeNull();
  });

  it("la misma jugada conserva su clave, también si llega de nuevo al reconectar", () => {
    const e = [turno, bomba];
    expect(ultimaDinamica(structuredClone(e), vista())?.clave).toBe(
      ultimaDinamica(e, vista())?.clave,
    );
    expect(ultimaDinamica([...e, escudo], vista())?.clave).not.toBe(
      ultimaDinamica(e, vista())?.clave,
    );
  });
});

describe("vaPorMar", () => {
  it("solo desde el puerto y hacia quien no es vecino", () => {
    expect(vaPorMar(vista(), "brasil", "japon")).toBe(true);
    expect(vaPorMar(vista(), "brasil", "cono-sur")).toBe(false);
    expect(vaPorMar(vista(), "japon", "brasil")).toBe(false);
  });
});
