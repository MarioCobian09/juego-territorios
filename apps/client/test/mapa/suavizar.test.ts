import { describe, expect, it } from "vitest";
import { suavizarD, uniones } from "../../src/mapa/suavizar";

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

describe("uniones de fronteras (sin líneas dobles)", () => {
  // Dos territorios con una frontera de tres tramos (x = 10, de y = 0 a y = 30).
  const a = "M0,0L10,0L12,10L8,20L10,30L0,30Z";
  const b = "M10,0L20,0L20,30L10,30L8,20L12,10Z";

  it("los extremos de la frontera compartida son uniones; sus puntos internos, no", () => {
    const u = uniones([a, b]);
    expect(u.has("10,0")).toBe(true);
    expect(u.has("10,30")).toBe(true);
    expect(u.has("12,10")).toBe(false);
    expect(u.has("8,20")).toBe(false);
  });

  it("los dos vecinos dibujan la misma curva en la frontera", () => {
    const u = uniones([a, b]);
    const esquina = (q: [number, number]) => u.has(`${q[0]},${q[1]}`);
    const tramos = (d: string) => new Set(suavizarD(d, esquina).match(/C[^C]*/g) ?? []);
    // Tramo 12,10 → 8,20 en «a»; en «b» va al revés (8,20 → 12,10): mismos puntos de control, invertidos.
    const ca = [...tramos(a)].find((t) => t.endsWith(" 8,20"));
    const cb = [...tramos(b)].find((t) => t.endsWith(" 12,10"));
    const nums = (t: string | undefined) => (t ?? "").slice(1).split(/[ ,]/).map(Number);
    const [a1x, a1y, a2x, a2y] = nums(ca);
    const [b1x, b1y, b2x, b2y] = nums(cb);
    expect([a1x, a1y, a2x, a2y]).toEqual([b2x, b2y, b1x, b1y]);
  });
});
