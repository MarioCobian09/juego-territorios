// Resultados de una partida en línea: «Revancha» solo para el anfitrión y «Volver al inicio»
// libera el asiento (SPEC-UX-001 §8).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { useApp } from "../../src/estado/app";
import { guardarAsiento, leerAsiento } from "../../src/net/identidad";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { Resultados } from "../../src/ui/Resultados";
import { ServidorFalso } from "../sesion/servidor-falso";

const CONFIG: GameConfig = applyPreset(
  {
    preset: "recommended",
    mapId: "prueba",
    maxPlayers: 6,
    mode: { type: "world-conquest" },
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "recommended",
);

function terminada(yo: string | null) {
  const s = new ServidorFalso({
    config: CONFIG,
    jugadores: 3,
    semilla: 2,
    nombres: ["Ana", "Beto", "Carla"],
  });
  const sesion = new SesionRemota({ conectar: s.puente(yo) });
  s.mutarPublico((st) => ({ ...st, status: "GAME_OVER" }));
  s.inyectarEventos([{ type: "GAME_OVER", winner: "j2", reason: "world-conquest" }]);
  useApp.getState().usarSalaEnLinea("ABC234", { nombre: "X", sesion });
  expect(useApp.getState().entrarAPartidaEnLinea()).toBe(true);
  expect(useApp.getState().pantalla).toBe("resultados");
  return { s, sesion };
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useApp.setState({ pantalla: "inicio", sesion: null, partida: null, sala: null });
});

describe("Resultados en línea", () => {
  it("muestra el ganador por su nombre", () => {
    terminada("j1");
    render(<Resultados />);
    expect(screen.getByText(/ganó: conquistó el mundo/)).toHaveTextContent("Beto");
  });

  it("el anfitrión tiene «Revancha» y crea la sala nueva", async () => {
    terminada("j1");
    const revancha = vi.fn(async () => null);
    useApp.setState({ revanchaEnLinea: revancha });
    render(<Resultados />);
    await userEvent.click(screen.getByRole("button", { name: "Revancha" }));
    expect(revancha).toHaveBeenCalledTimes(1);
  });

  it("si la revancha falla, muestra el motivo y deja volver a intentar", async () => {
    terminada("j1");
    useApp.setState({ revanchaEnLinea: async () => "No se pudo crear la sala." });
    render(<Resultados />);
    await userEvent.click(screen.getByRole("button", { name: "Revancha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo crear la sala.");
    expect(screen.getByRole("button", { name: "Revancha" })).toBeEnabled();
  });

  it("un jugador que no es anfitrión no puede crear la revancha y se le explica", () => {
    terminada("j2");
    render(<Resultados />);
    expect(screen.queryByRole("button", { name: "Revancha" })).toBeNull();
    expect(
      screen.getByText(
        "Si el anfitrión crea una revancha, te pasará un enlace nuevo para volver a entrar.",
      ),
    ).toBeInTheDocument();
  });

  it("un espectador no ve «Revancha» ni el texto de espera", () => {
    terminada(null);
    render(<Resultados />);
    expect(screen.queryByRole("button", { name: "Revancha" })).toBeNull();
    expect(screen.queryByText(/revancha, te pasará/)).toBeNull();
  });

  it("«Volver al inicio» sale de la sala: cierra la sesión y borra el asiento", async () => {
    const { sesion } = terminada("j2");
    guardarAsiento("ABC234", { token: "t", nombre: "Beto" });
    const cerrar = vi.spyOn(sesion, "cerrar");
    render(<Resultados />);
    await userEvent.click(screen.getByRole("button", { name: "Volver al inicio" }));
    expect(cerrar).toHaveBeenCalled();
    expect(leerAsiento("ABC234")).toBeNull();
    expect(useApp.getState().pantalla).toBe("inicio");
    expect(window.location.search).toBe("");
  });
});
