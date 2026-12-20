import { describe, expect, it } from "vitest";
import { construirConfig } from "../../src/sesion/local/preparacion";
import {
  motivoMapa,
  opcionesQueAplican,
  pasosDeInicio,
  preparacionDe,
} from "../../src/sesion/comun/opcionesPartida";

const config = (extra: Partial<Parameters<typeof construirConfig>[0]> = {}) =>
  construirConfig({
    mapa: "clasico",
    preset: "recommended",
    modo: { type: "world-conquest" },
    jugadores: 3,
    ...extra,
  });

describe("qué opciones sirven", () => {
  it("elegir territorios no existe con 2 jugadores; la capital solo en Cuartel General", () => {
    expect(opcionesQueAplican("world-conquest", 2).territorios).toBe(false);
    expect(opcionesQueAplican("world-conquest", 3).territorios).toBe(true);
    expect(opcionesQueAplican("world-conquest", 3).capital).toBe(false);
    expect(opcionesQueAplican("headquarters", 3).capital).toBe(true);
  });

  it("en Reinos no hay nada que preparar", () => {
    expect(Object.values(opcionesQueAplican("reinos", 4))).toEqual([false, false, false, false]);
  });
});

describe("así empezará", () => {
  it("misiones: misión, territorios, ejércitos y turno 1", () => {
    const c = config({ modo: { type: "secret-missions" }, colocacion: "simultaneous" });
    expect(pasosDeInicio(c, 3)).toEqual([
      "Cada quien recibe su misión secreta",
      "Los territorios se reparten al azar",
      "Colocan sus ejércitos a la vez, en secreto",
      "Empieza el primer turno",
    ]);
  });

  it("cuartel: la capital va antes de los ejércitos y se revela al final", () => {
    const c = config({ modo: { type: "headquarters", short: false }, reparto: "draft" });
    expect(pasosDeInicio(c, 3)).toEqual([
      "Eligen territorios por turnos",
      "Cada quien elige su capital en secreto",
      "Colocan sus ejércitos por turnos",
      "Se revelan las capitales",
      "Empieza el primer turno",
    ]);
  });

  it("con todo automático no hay nada que hacer antes de jugar", () => {
    const c = config({ colocacion: "automatic" });
    expect(pasosDeInicio(c, 2)).toEqual([
      "Los territorios se reparten al azar",
      "Los ejércitos se ponen solos",
      "Empieza el primer turno",
    ]);
  });
});

describe("Rápida, Clásica o a mi manera", () => {
  it("se reconoce por lo que de verdad está puesto", () => {
    expect(preparacionDe(config())).toBe("recommended");
    expect(preparacionDe(config({ preset: "official-2016" }))).toBe("official-2016");
    expect(preparacionDe(config({ colocacion: "simultaneous" }))).toBe("propia");
    expect(
      preparacionDe(config({ modo: { type: "headquarters", short: false }, capital: "automatic" })),
    ).toBe("propia");
  });
});

describe("mapas", () => {
  const mapa = { jugadoresMax: 4 };
  it("dice por qué uno no sirve", () => {
    expect(motivoMapa({ id: "clasico", ...mapa }, "world-conquest", 5)).toBe(
      "No caben 5 jugadores.",
    );
    expect(motivoMapa({ id: "clasico", ...mapa }, "reinos", 3)).toBe("Reinos se juega en Europa.");
    expect(motivoMapa({ id: "clasico", ...mapa }, "world-conquest", 4)).toBeNull();
  });
});
