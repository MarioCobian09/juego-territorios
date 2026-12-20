import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { panoramaDe } from "../../src/sesion/comun/panorama";
import { crearSesionLocal } from "../../src/sesion/local/SesionLocal";
import { construirConfig } from "../../src/sesion/local/preparacion";
import { PanelEstadisticas } from "../../src/ui/partida/PanelEstadisticas";

const sesion = () =>
  crearSesionLocal({
    mapa: "clasico",
    semilla: 3,
    config: construirConfig({
      mapa: "clasico",
      preset: "recommended",
      modo: { type: "world-conquest" },
      jugadores: 3,
      colocacion: "automatic",
    }),
    jugadores: ["a", "b", "c"].map((id, i) => ({
      id,
      nombre: `J${id}`,
      color: (["red", "blue", "green"] as const)[i]!,
      bot: false,
    })),
  });

describe("panorama de la partida", () => {
  it("cuenta territorios, ejércitos y el refuerzo que vendría", () => {
    const publico = sesion().vista("a").publico;
    const filas = panoramaDe(publico);
    expect(filas.reduce((n, f) => n + f.territorios, 0)).toBe(
      Object.keys(publico.territories).length,
    );
    for (const f of filas) expect(f.refuerzo).toBeGreaterThanOrEqual(3);
    expect(filas.map((f) => f.ejercitos).every((n) => n > 0)).toBe(true);
  });
});

describe("la ventana de estadísticas", () => {
  it("muestra una fila por jugador; sin crónica, dice que las batallas no están", () => {
    const publico = sesion().vista("a").publico;
    const { rerender } = render(
      <PanelEstadisticas publico={publico} eventos={null} alCerrar={() => {}} />,
    );
    const ventana = screen.getByRole("dialog", { name: "Estadísticas" });
    expect(within(ventana).getByText("Ja")).toBeTruthy();
    expect(ventana).toHaveTextContent("Las batallas no están disponibles");
    rerender(<PanelEstadisticas publico={publico} eventos={[]} alCerrar={() => {}} />);
    expect(screen.getByRole("columnheader", { name: "Conquistas" })).toBeTruthy();
  });
});
