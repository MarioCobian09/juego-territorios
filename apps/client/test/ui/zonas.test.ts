import { describe, expect, it } from "vitest";
import { estadoPorZonas } from "../../src/ui/partida/zonas";

const zonas = [
  { id: "n", nombre: "Norte", bono: 3, color: "#111", territorios: [{ id: "a", nombre: "A" }] },
  { id: "s", nombre: "Sur", bono: 2, color: null, territorios: [{ id: "b", nombre: "B" }] },
];
const estado = {
  a: { color: "red", ejercitos: 1, emblema: "●", resaltado: "atenuado" as const },
  b: { color: "blue", ejercitos: 2, emblema: "▲" },
};

describe("vista de zonas", () => {
  it("pinta cada territorio con el color de su zona y conserva el del dueño en la insignia", () => {
    const r = estadoPorZonas(estado, zonas, null);
    expect(r["a"]).toMatchObject({ relleno: "#111", color: "red" });
    expect(r["a"]?.resaltado).toBeUndefined();
    expect(r["b"]?.relleno).toBeTruthy();
  });
  it("con una zona elegida, el resto se apaga", () => {
    const r = estadoPorZonas(estado, zonas, "n");
    expect(r["a"]?.resaltado).toBe("destino");
    expect(r["b"]?.resaltado).toBe("atenuado");
  });
});
