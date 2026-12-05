// Estadísticas de la calibración (Tarea 12): percentiles, controles de continente y CA-5.
import { describe, expect, it } from "vitest";
import type { GameState } from "../src/index";
import { getMap } from "../src/index";
import { evaluarCa5, media, percentil, RastreadorContinentes } from "../scripts/estadisticas";

type Territorios = GameState["territories"];

/** Territorios a partir de un dueño por id (1 ejército cada uno). */
function terr(duenos: Record<string, string>): Territorios {
  return Object.fromEntries(Object.entries(duenos).map(([t, o]) => [t, { owner: o, armies: 1 }]));
}

describe("calibración: estadísticas", () => {
  it("media y percentiles por rango más cercano", () => {
    expect(media([])).toBe(0);
    expect(media([1, 2, 3, 6])).toBe(3);
    const xs = [15, 20, 35, 40, 50];
    expect(percentil(xs, 50)).toBe(35);
    expect(percentil(xs, 90)).toBe(50);
    expect(percentil(xs, 0)).toBe(15);
    expect(percentil([7, 1, 9, 3], 50)).toBe(3); // ordena una copia
    expect(Number.isNaN(percentil([], 50))).toBe(true);
    expect(() => percentil(xs, 101)).toThrow(RangeError);
  });

  it("los controles de continente se miden en turnos sobre una secuencia sintética", () => {
    const r = new RastreadorContinentes({ norte: ["a", "b"], sur: ["c"] });
    r.observar(terr({ a: "p1", b: "p2", c: "p1" }), 1); // p1 toma sur en el turno 1
    r.observar(terr({ a: "p1", b: "p1", c: "p1" }), 3); // p1 completa norte en el turno 3
    r.observar(terr({ a: "p1", b: "p1", c: "p1" }), 4); // sin cambios: sigue abierto
    r.observar(terr({ a: "p2", b: "p1", c: "p1" }), 6); // p1 pierde norte en el turno 6
    r.observar(terr({ a: "p2", b: "p1", c: "p2" }), 7); // sur pasa directo de p1 a p2
    r.cerrar(9); // sur sigue de p2 al final
    expect(r.controles).toEqual([
      {
        continente: "norte",
        jugador: "p1",
        desde: 3,
        hasta: 6,
        duracion: 3,
        vigenteAlFinal: false,
      },
      { continente: "sur", jugador: "p1", desde: 1, hasta: 7, duracion: 6, vigenteAlFinal: false },
      { continente: "sur", jugador: "p2", desde: 7, hasta: 9, duracion: 2, vigenteAlFinal: true },
    ]);
  });

  it("el rastreador toma los continentes del mapa", () => {
    const mapa = getMap("mundo");
    if (!mapa) throw new Error("falta el mapa mundo");
    const r = RastreadorContinentes.deMapa(mapa);
    const todos = Object.fromEntries(mapa.territories.map((t) => [t.id, "p1"]));
    r.observar(terr(todos), 1);
    r.cerrar(2);
    expect(r.controles.map((c) => c.continente).sort()).toEqual(
      mapa.continents.map((c) => c.id).sort(),
    );
  });

  it("CA-5: ningún continente por encima del doble del promedio", () => {
    expect(evaluarCa5({ a: 2, b: 4, c: 3, d: null })).toEqual({
      promedio: 3,
      limite: 6,
      exceden: [],
      cumple: true,
    });
    const no = evaluarCa5({ a: 1, b: 1, c: 1, d: 9 });
    expect(no.cumple).toBe(false);
    expect(no.exceden).toEqual(["d"]);
  });
});
