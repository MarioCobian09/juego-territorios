import { describe, expect, it } from "vitest";
import { COLORES, conColor, infoColor } from "../../src/ui/colores";

describe("colores de jugador (ADR-0038)", () => {
  it("hay diez, con nombre, variable y emblema distintos", () => {
    for (const campo of ["id", "nombre", "css", "emblema"] as const)
      expect(new Set(COLORES.map((c) => c[campo])).size).toBe(10);
  });

  it("sobre el blanco y el amarillo el texto pasa a oscuro y sin sombra", () => {
    const de = (id: Parameters<typeof infoColor>[0]) =>
      conColor(infoColor(id).css) as Record<string, string>;
    expect(de("lime")["--sombra"]).toBe("none");
    expect(de("lime")["--sobre"]).toMatch(/^#/);
    expect(de("gold")["--sombra"]).toBe("none");
    expect(de("brown")["--sobre"]).toBe("initial");
    expect(de("red")["--c"]).toBe("var(--jugador-1)");
  });
});
