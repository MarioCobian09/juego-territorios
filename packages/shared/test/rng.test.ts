import { describe, expect, it } from "vitest";
import { createRng, restoreRng } from "../src/engine/rng";
import { rngFijo } from "./ayudantes";

describe("PRNG sfc32 con semilla", () => {
  it("la misma semilla produce las mismas 1000 tiradas", () => {
    const a = createRng(12345);
    const b = createRng(12345);
    const tiradasA = Array.from({ length: 1000 }, () => a.die());
    const tiradasB = Array.from({ length: 1000 }, () => b.die());
    expect(tiradasA).toEqual(tiradasB);
  });

  it("semillas distintas producen secuencias distintas", () => {
    const a = createRng(1);
    const b = createRng(2);
    const tiradasA = Array.from({ length: 50 }, () => a.die());
    const tiradasB = Array.from({ length: 50 }, () => b.die());
    expect(tiradasA).not.toEqual(tiradasB);
  });

  it("restoreRng(r.getState()) continúa la misma secuencia", () => {
    const r = createRng(42);
    for (let i = 0; i < 37; i++) r.die();
    const copia = restoreRng(r.getState());
    const siguientesR = Array.from({ length: 200 }, () => r.int(1000));
    const siguientesCopia = Array.from({ length: 200 }, () => copia.int(1000));
    expect(siguientesCopia).toEqual(siguientesR);
  });

  it("getState devuelve una copia que no cambia al seguir tirando", () => {
    const r = createRng(7);
    const estado = r.getState();
    const antes = [...estado];
    r.die();
    expect(estado).toEqual(antes);
  });

  it("60 000 dados con semilla 1: cada cara sale entre 9 500 y 10 500 veces", () => {
    const r = createRng(1);
    const conteo = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 60_000; i++) {
      const cara = r.die();
      expect(cara).toBeGreaterThanOrEqual(1);
      expect(cara).toBeLessThanOrEqual(6);
      conteo[cara - 1]! += 1;
    }
    for (const veces of conteo) {
      expect(veces).toBeGreaterThanOrEqual(9_500);
      expect(veces).toBeLessThanOrEqual(10_500);
    }
  });

  it("shuffle no muta la entrada y devuelve una permutación", () => {
    const r = createRng(99);
    const original = Array.from({ length: 20 }, (_, i) => i);
    const copiaOriginal = [...original];
    const mezclado = r.shuffle(original);
    expect(original).toEqual(copiaOriginal);
    expect(mezclado).not.toBe(original);
    expect([...mezclado].sort((x, y) => x - y)).toEqual(copiaOriginal);
    expect(mezclado).not.toEqual(copiaOriginal);
  });

  it("int(1) === 0", () => {
    const r = createRng(5);
    for (let i = 0; i < 100; i++) expect(r.int(1)).toBe(0);
  });

  it("int(n) devuelve enteros en [0, n)", () => {
    const r = createRng(2024);
    for (let i = 0; i < 1000; i++) {
      const x = r.int(7);
      expect(Number.isInteger(x)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(7);
    }
  });
});

describe("rngFijo (ayudante de pruebas)", () => {
  it("die() devuelve los valores en orden y lanza si se agotan", () => {
    const r = rngFijo([6, 1, 3]);
    expect([r.die(), r.die(), r.die()]).toEqual([6, 1, 3]);
    expect(() => r.die()).toThrow();
  });

  it("int(n) devuelve resto % n y shuffle conserva el orden en una copia", () => {
    const r = rngFijo([], 7);
    expect(r.int(5)).toBe(2);
    const xs = [3, 1, 2];
    const ys = r.shuffle(xs);
    expect(ys).toEqual([3, 1, 2]);
    expect(ys).not.toBe(xs);
  });
});
