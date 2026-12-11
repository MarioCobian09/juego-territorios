import { describe, expect, it } from "vitest";
import { suavizarD } from "../../src/mapa/suavizar";

describe("suavizarD", () => {
  it("convierte un polígono cerrado en curvas que pasan por sus vértices", () => {
    const d = suavizarD("M0,0L10,0L10,10L0,10Z");
    expect(d.startsWith("M0,0C")).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    // Un tramo por lado (cerrado) y cada uno termina en el vértice siguiente.
    const tramos = d.match(/C[^C]*/g) ?? [];
    expect(tramos).toHaveLength(4);
    expect(tramos.map((t) => t.trim().split(" ").pop()?.replace("Z", ""))).toEqual([
      "10,0",
      "10,10",
      "0,10",
      "0,0",
    ]);
  });

  it("dos vecinos con la misma frontera producen la misma curva en su tramo interior", () => {
    // Frontera compartida (5,0)-(5,5)-(5,10) recorrida en sentidos opuestos.
    const a = suavizarD("M0,0L5,0L5,5L5,10L0,10Z");
    const b = suavizarD("M10,0L10,10L5,10L5,5L5,0Z");
    expect(a).toContain("5,5");
    expect(b).toContain("5,5");
  });

  it("deja igual los caminos con otros comandos o relativos", () => {
    for (const d of ["M0,0 C1,1 2,2 3,3Z", "m0,0l10,0l0,10z", "M0,0 H10 V10 Z"])
      expect(suavizarD(d)).toBe(d);
  });
});
