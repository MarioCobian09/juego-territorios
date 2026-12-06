// Estadísticas de la calibración (Tarea 12): percentiles, controles de continente y CA-5.
import { describe, expect, it } from "vitest";
import type { GameState } from "../src/index";
import { getMap } from "../src/index";
import {
  evaluarCa5,
  leerArgumentos,
  media,
  percentil,
  RastreadorContinentes,
  resumenContinentes,
  type Control,
} from "../scripts/estadisticas";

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

describe("calibración: ola final de arreglos", () => {
  it("(d) el neutral nunca es dueño de un control de continente", () => {
    const r = new RastreadorContinentes({ norte: ["a", "b"], sur: ["c"] });
    r.observar(terr({ a: "neutral", b: "neutral", c: "p1" }), 1);
    r.observar(terr({ a: "p1", b: "p1", c: "neutral" }), 2);
    r.cerrar(4);
    expect(r.controles).toEqual([
      { continente: "sur", jugador: "p1", desde: 1, hasta: 2, duracion: 1, vigenteAlFinal: false },
      { continente: "norte", jugador: "p1", desde: 2, hasta: 4, duracion: 2, vigenteAlFinal: true },
    ]);
  });

  it("(a) el resumen por continente cuenta los vigentes y da la media con y sin ellos", () => {
    const c = (continente: string, duracion: number, vigenteAlFinal: boolean): Control => ({
      continente,
      jugador: "p1",
      desde: 0,
      hasta: duracion,
      duracion,
      vigenteAlFinal,
    });
    const rs = resumenContinentes(
      ["norte", "sur", "este"],
      [c("norte", 2, false), c("norte", 4, false), c("norte", 12, true), c("sur", 9, true)],
    );
    expect(rs).toEqual({
      norte: { veces: 3, media: 6, vigentes: 1, mediaSinVigentes: 3 },
      sur: { veces: 1, media: 9, vigentes: 1, mediaSinVigentes: null },
      este: { veces: 0, media: null, vigentes: 0, mediaSinVigentes: null },
    });
  });

  it("(e)(f)(g) argumentos: comando real, archivo solo con 2000 partidas o --salida, fecha fija", () => {
    const def = leerArgumentos([], "2026-12-07", "por-defecto");
    expect(def).toMatchObject({ partidas: 2000, salida: "por-defecto", fecha: "2026-12-07" });
    expect(def.comando).toBe("corepack pnpm calibrate");

    const pocas = leerArgumentos(["--", "--partidas", "5"], "2026-12-07", "por-defecto");
    expect(pocas).toMatchObject({ partidas: 5, salida: null });
    expect(pocas.comando).toBe("corepack pnpm calibrate --partidas 5");

    const conSalida = leerArgumentos(
      ["--partidas", "5", "--salida", "x.md"],
      "2026-12-07",
      "por-defecto",
    );
    expect(conSalida).toMatchObject({ partidas: 5, salida: "x.md" });

    const fija = leerArgumentos(
      ["--partidas", "2000", "--fecha", "2026-12-05"],
      "2026-12-07",
      "por-defecto",
    );
    expect(fija).toMatchObject({ partidas: 2000, salida: "por-defecto", fecha: "2026-12-05" });
    expect(fija.comando).toBe("corepack pnpm calibrate --partidas 2000 --fecha 2026-12-05");

    expect(() => leerArgumentos(["--fecha", "5/12/2026"], "2026-12-07", "por-defecto")).toThrow(
      RangeError,
    );
    expect(() => leerArgumentos(["--partidas", "0"], "2026-12-07", "por-defecto")).toThrow(
      RangeError,
    );
    expect(() => leerArgumentos(["--salida"], "2026-12-07", "por-defecto")).toThrow();
    expect(() => leerArgumentos(["--otra"], "2026-12-07", "por-defecto")).toThrow();
  });
});
