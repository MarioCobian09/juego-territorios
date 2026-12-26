// Qué se ve en el mapa cuando pasa algo con los lugares especiales (ADR-0046, ADR-0049).
import { describe, expect, it } from "vitest";
import type { Dinamicas, GameEvent } from "@territorios/shared";
import type { Vista } from "../../src/sesion/tipos";
import {
  lugarEn,
  ultimaDinamica,
  ultimoTraslado,
  vaPorMar,
} from "../../src/ui/partida/dinamicasMapa";

const turno = (player: string, turn: number): GameEvent => ({
  type: "TURN_STARTED",
  player,
  turn,
  deadline: null,
});
const T3 = turno("p1", 3);
const lista: GameEvent = { type: "BOMB_GRANTED", player: "p1", territories: ["japon"] };
const fabrica: GameEvent = {
  type: "TROOPS_PRODUCED",
  player: "p1",
  territories: ["china"],
  count: 2,
};
const bomba: GameEvent = {
  type: "BOMB_DROPPED",
  player: "p1",
  territory: "brasil",
  removed: 4,
  from: "japon",
};
const escudo: GameEvent = {
  type: "SHIELD_RAISED",
  player: "p1",
  territory: "alaska",
  from: "china",
};

function vista(din: Partial<Dinamicas> = {}, duenos: Record<string, string> = {}): Vista {
  return {
    yo: "p1",
    publico: {
      turn: 3,
      config: { mapId: "clasico" },
      dynamics: {
        places: { japon: "arsenal", brasil: "port", china: "factory" },
        loaded: [],
        resting: [],
        struck: [],
        shields: {},
        portTargets: {},
        ...din,
      },
      territories: Object.fromEntries(
        Object.entries(duenos).map(([t, owner]) => [t, { owner, armies: 3 }]),
      ),
    },
  } as unknown as Vista;
}

describe("ultimaDinamica", () => {
  it("al empezar el turno se ven juntos los misiles que llegan y lo que dan las fábricas", () => {
    expect(ultimaDinamica([T3, lista, fabrica], vista())).toMatchObject({
      tipo: "turno",
      misiles: ["japon"],
      fabricas: ["china"],
      cuantos: 2,
    });
    expect(ultimaDinamica([T3, fabrica], vista())).toMatchObject({ misiles: [] });
  });

  it("el misil sale de su arsenal y el escudo cae en su territorio", () => {
    expect(ultimaDinamica([T3, lista, bomba], vista())).toMatchObject({
      tipo: "bomba",
      territorio: "brasil",
      desde: "japon",
      quitados: 4,
    });
    expect(ultimaDinamica([T3, escudo], vista())).toMatchObject({
      tipo: "escudo",
      territorio: "alaska",
    });
  });

  it("lo de otro turno ya no se enseña", () => {
    expect(ultimaDinamica([escudo, T3], vista())).toBeNull();
  });

  it("la misma jugada conserva su clave, también si llega de nuevo al reconectar", () => {
    const e = [T3, bomba];
    expect(ultimaDinamica(structuredClone(e), vista())?.clave).toBe(
      ultimaDinamica(e, vista())?.clave,
    );
    expect(ultimaDinamica([...e, escudo], vista())?.clave).not.toBe(
      ultimaDinamica(e, vista())?.clave,
    );
  });
});

describe("ultimoTraslado", () => {
  const mueve = (from: string, to: string, air = false): GameEvent => ({
    type: "ARMIES_MOVED",
    from,
    to,
    count: 2,
    reason: "fortify",
    ...(air ? { air: true as const } : {}),
  });
  const rival = { brasil: "p2", "norte-andino": "p2", "andes-centrales": "p2", japon: "p1" };

  it("las tropas de otro van por sus territorios, justo antes de que empiece el siguiente", () => {
    const e = [turno("p2", 2), mueve("brasil", "norte-andino"), T3, lista];
    expect(ultimoTraslado(e, vista({}, rival))).toMatchObject({
      tipo: "traslado",
      desde: "brasil",
      hasta: "norte-andino",
      cuantos: 2,
      por: ["brasil", "norte-andino"],
    });
  });

  it("en avión no hay camino; las propias solo se ven si vuelan", () => {
    const vuela = [turno("p1", 2), mueve("japon", "alaska", true), T3];
    expect(ultimoTraslado(vuela, vista({}, rival))).toMatchObject({ por: null });
    expect(ultimoTraslado([mueve("japon", "china"), T3], vista({}, rival))).toBeNull();
  });

  it("lo que pasó hace más de un turno, no", () => {
    const e = [mueve("brasil", "norte-andino"), turno("p1", 2), turno("p2", 3)];
    expect(ultimoTraslado(e, vista({}, rival))).toBeNull();
  });
});

describe("lugares", () => {
  it("cada lugar del motor con su nombre de aquí", () => {
    expect(lugarEn(vista(), "china")).toBe("fabrica");
    expect(lugarEn(vista(), "alaska")).toBeNull();
  });

  it("va por mar solo desde el puerto y hacia quien no es vecino", () => {
    expect(vaPorMar(vista(), "brasil", "japon")).toBe(true);
    expect(vaPorMar(vista(), "brasil", "norte-andino")).toBe(false);
    expect(vaPorMar(vista(), "japon", "brasil")).toBe(false);
  });
});
