import { describe, expect, it } from "vitest";
import {
  ALFABETO_CODIGO,
  LONGITUD_CODIGO,
  esCodigoValido,
  generarCodigo,
} from "../src/rooms/codigo";

describe("generarCodigo (D5)", () => {
  it("el alfabeto es el de D5: 31 símbolos sin ambiguos", () => {
    expect(ALFABETO_CODIGO).toBe("23456789ABCDEFGHJKMNPQRSTUVWXYZ");
    expect(ALFABETO_CODIGO).toHaveLength(31);
    for (const c of "01ILO") expect(ALFABETO_CODIGO).not.toContain(c);
    expect(new Set(ALFABETO_CODIGO).size).toBe(31);
  });

  it("1000 códigos generados son únicos y solo usan el alfabeto", () => {
    const usados = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const codigo = generarCodigo((c) => usados.has(c));
      expect(codigo).toHaveLength(LONGITUD_CODIGO);
      for (const ch of codigo) expect(ALFABETO_CODIGO).toContain(ch);
      expect(usados.has(codigo)).toBe(false);
      usados.add(codigo);
    }
    expect(usados.size).toBe(1000);
  });

  it("usa todo el alfabeto (no hay posiciones ni símbolos que nunca salgan)", () => {
    const vistos = new Set<string>();
    for (let i = 0; i < 2000; i++) for (const ch of generarCodigo(() => false)) vistos.add(ch);
    expect(vistos.size).toBe(31);
  });

  it("vuelve a intentarlo si el código ya existe y respeta `existe`", () => {
    let llamadas = 0;
    const codigo = generarCodigo(() => ++llamadas < 5);
    expect(llamadas).toBe(5);
    expect(esCodigoValido(codigo)).toBe(true);
  });

  it("lanza si no queda ningún código libre", () => {
    expect(() => generarCodigo(() => true)).toThrow();
  });

  it("esCodigoValido acepta solo 6 símbolos del alfabeto", () => {
    expect(esCodigoValido("ZZZZZZ")).toBe(true);
    expect(esCodigoValido("234ABC")).toBe(true);
    for (const malo of [
      "",
      "ABC12",
      "ABC2345",
      "abc234",
      "ABCO34",
      "ABC 34",
      "ABC-34",
      "ABCI34",
      5,
      null,
      undefined,
    ]) {
      expect(esCodigoValido(malo)).toBe(false);
    }
  });
});
