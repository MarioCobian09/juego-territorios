// El barco que sale del puerto va por el agua (ADR-0046).
import { describe, expect, it } from "vitest";
import { rutaPorMar, trazoSuave } from "../../src/mapa/rutaMar";

const ALTO = 600;
const entre = (v: number, a: number, b: number) => v >= a && v <= b;

/** ¿Toca tierra la línea que une los puntos? */
function pisaTierra(
  puntos: readonly (readonly [number, number])[],
  esTierra: (x: number, y: number) => boolean,
): boolean {
  return puntos.slice(1).some((b, i) => {
    const a = puntos[i]!;
    return Array.from({ length: 40 }, (_, j) => j / 40).some((t) =>
      esTierra(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t),
    );
  });
}

describe("ruta por mar", () => {
  it("en mar abierto va directa y empieza y acaba en el agua", () => {
    const esTierra = (x: number) => x < 150 || x > 700;
    const r = rutaPorMar([100, 300], [750, 300], esTierra, ALTO)!;
    expect(r).not.toBeNull();
    expect(esTierra(r[0]![0])).toBe(false);
    expect(esTierra(r.at(-1)![0])).toBe(false);
    expect(r[0]![0]).toBeLessThan(200);
    expect(r.at(-1)![0]).toBeGreaterThan(650);
    expect(Math.max(...r.map((p) => Math.abs(p[1] - 300)))).toBeLessThan(20);
  });

  it("rodea la tierra que se cruza en su camino", () => {
    const esTierra = (x: number, y: number) =>
      x < 150 || x > 700 || (entre(x, 380, 460) && y < 450);
    const r = rutaPorMar([100, 200], [750, 200], esTierra, ALTO)!;
    expect(Math.max(...r.map((p) => p[1]))).toBeGreaterThan(440);
    expect(pisaTierra(r, esTierra)).toBe(false);
  });

  it("sin agua cerca no hay barco", () => {
    expect(rutaPorMar([100, 300], [700, 300], () => true, ALTO)).toBeNull();
    // Hay mar, pero muy lejos de los dos.
    expect(rutaPorMar([100, 300], [700, 300], (_, y) => y > 40, ALTO)).toBeNull();
  });

  it("el trazo pasa por el primer y el último punto", () => {
    const d = trazoSuave([
      [0, 0],
      [10, 5],
      [20, 0],
    ]);
    expect(d.startsWith("M0,0")).toBe(true);
    expect(d.endsWith("L20,0") || d.endsWith("20,0")).toBe(true);
  });
});
