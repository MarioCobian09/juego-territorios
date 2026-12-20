import { describe, expect, it } from "vitest";
import { construirVista } from "../../src/sesion/comun/vista";
import { construirConfig } from "../../src/sesion/local/preparacion";
import { crearSesionLocal } from "../../src/sesion/local/SesionLocal";

describe("mi capital mientras coloco", () => {
  it("la ve solo quien la eligió", () => {
    const sesion = crearSesionLocal({
      config: construirConfig({
        mapa: "clasico",
        preset: "recommended",
        modo: { type: "headquarters", short: false },
        jugadores: 3,
      }),
      jugadores: ["a", "b", "c"].map((id, i) => ({
        id,
        nombre: id,
        color: (["red", "blue", "green"] as const)[i]!,
        bot: false,
      })),
      mapa: "clasico",
      semilla: 5,
    });
    const eleccion = sesion.vista("a").acciones.find((x) => x.type === "CHOOSE_HQ");
    expect(eleccion).toBeDefined();
    expect(sesion.enviar("a", eleccion!).ok).toBe(true);
    const estado = sesion.estadoParaGuardar();
    expect(construirVista(estado, "a", 0).capital).toBe(estado.pendingHqChoices.a);
    expect(construirVista(estado, "b", 0).capital).toBeUndefined();
  });
});
