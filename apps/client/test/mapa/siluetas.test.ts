import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { extraerSiluetas } from "../../src/mapa/siluetas";

describe("extraerSiluetas", () => {
  it("extrae id, continente y trazado de los territorios", () => {
    const svg = `<g><path id="a" class="territorio" data-continente="x" fill="#fff" d="M0,0L1,1Z"><title>A</title></path>
      <path d="M9,9" fill="none"/><path id="b" class="territorio" data-continente="y" d="M2,2Z"/></g>`;
    expect(extraerSiluetas(svg)).toEqual([
      { id: "a", continente: "x", d: "M0,0L1,1Z" },
      { id: "b", continente: "y", d: "M2,2Z" },
    ]);
  });

  it("ignora rutas que no son territorios o están incompletas", () => {
    expect(extraerSiluetas(`<path class="territorio" id="a" d="M0"/>`)).toEqual([]);
    expect(extraerSiluetas("")).toEqual([]);
  });

  it("encuentra todos los territorios del mapa del mundo", () => {
    const svg = readFileSync(resolve(process.cwd(), "../../assets/mapas/mundo.svg"), "utf8");
    const siluetas = extraerSiluetas(svg);
    expect(siluetas.length).toBeGreaterThanOrEqual(40);
    expect(new Set(siluetas.map((s) => s.continente)).size).toBe(7);
  });
});
