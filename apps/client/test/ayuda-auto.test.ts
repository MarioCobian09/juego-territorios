// Ayuda de desarrollo `?auto=1` (documentada en el README): solo actúa si se pide en la dirección.
import { afterEach, describe, expect, it } from "vitest";
import { semillaAleatoria } from "../src/estado/app";

const fijar = (busqueda: string) => window.history.replaceState(null, "", `/${busqueda}`);

describe("ayuda de desarrollo ?auto=1", () => {
  afterEach(() => fijar(""));

  it("sin parámetros la semilla es aleatoria", () => {
    const a = semillaAleatoria();
    const b = semillaAleatoria();
    expect(Number.isInteger(a)).toBe(true);
    expect(a === b && a === 7).toBe(false);
  });

  it("?semilla=N sin auto=1 se ignora", () => {
    fijar("?semilla=7");
    const s = Array.from({ length: 5 }, semillaAleatoria);
    expect(s.every((x) => x === 7)).toBe(false);
  });

  it("?auto=1&semilla=7 fija la semilla; sin semilla sigue aleatoria", () => {
    fijar("?auto=1&semilla=7");
    expect(semillaAleatoria()).toBe(7);
    fijar("?auto=1");
    const s = Array.from({ length: 5 }, semillaAleatoria);
    expect(s.every((x) => x === s[0])).toBe(false);
  });
});
