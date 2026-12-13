import { describe, expect, it } from "vitest";
import { continentesDelMapa } from "../../src/sesion/comun/continentes";

describe("continentesDelMapa", () => {
  it("da el bono y los territorios de cada continente del Mundo Clásico", () => {
    const c = continentesDelMapa("clasico");
    expect(c.length).toBeGreaterThanOrEqual(5);
    for (const x of c) {
      expect(x.bono).toBeGreaterThan(0);
      expect(x.territorios.length).toBeGreaterThan(0);
      expect(x.territorios.every((t) => t.nombre.length > 0)).toBe(true);
    }
  });
  it("un mapa desconocido no tiene continentes", () => {
    expect(continentesDelMapa("no-existe")).toEqual([]);
  });
});
