import { describe, expect, it } from "vitest";
import { tramosFlecha } from "../../src/mapa/flechas";
import { cajaDe } from "../../src/ui/partida/cartas/siluetasCartas";

describe("tramosFlecha", () => {
  it("una flecha normal es un solo tramo con punta", () => {
    expect(tramosFlecha([100, 50], [300, 80], 1000)).toEqual([
      { a: [100, 50], b: [300, 80], punta: true },
    ]);
  });

  it("si el camino corto cruza el borde (Alaska → Kamchatka) se parte en dos", () => {
    expect(tramosFlecha([40, 100], [960, 110], 1000)).toEqual([
      { a: [40, 100], b: [-40, 110], punta: false },
      { a: [1040, 100], b: [960, 110], punta: true },
    ]);
  });
});

describe("cajaDe", () => {
  it("mide la caja de un trazado", () => {
    expect(cajaDe("M10,20L30,5L25,40Z")).toEqual([10, 5, 20, 35]);
  });
});
