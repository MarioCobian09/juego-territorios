// Estadísticas y repetición de una partida terminada (Fase 4).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@territorios/shared";
import { useApp } from "../../src/estado/app";
import { construirConfig } from "../../src/sesion/local/preparacion";
import { crearSesionLocal, restaurarSesionLocal } from "../../src/sesion/local/SesionLocal";
import { pedirCronica } from "../../src/net/api";
import { Repeticion } from "../../src/ui/Repeticion";
import { Resultados } from "../../src/ui/Resultados";

vi.mock("../../src/mapa/MapView", () => ({
  MapView: ({ estado }: { estado: Record<string, { ejercitos: number }> }) => (
    <div data-testid="mapa">
      {Object.values(estado).reduce((n, e) => n + e.ejercitos, 0)} ejércitos
    </div>
  ),
}));

const opciones = {
  mapa: "prueba",
  jugadores: [
    { id: "p1", nombre: "Ana", color: "red" as const, bot: true },
    { id: "p2", nombre: "Luis", color: "blue" as const, bot: true },
    { id: "p3", nombre: "Eva", color: "green" as const, bot: true },
  ],
  config: construirConfig({
    mapa: "prueba",
    preset: "recommended",
    modo: { type: "turn-limit", rounds: 10 },
    jugadores: 3,
  }),
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

async function terminada() {
  const sesion = crearSesionLocal({ ...opciones, semilla: 4 });
  await sesion.jugarBots({ sinPausa: true });
  expect(sesion.vista("p1").publico.status).toBe("GAME_OVER");
  return sesion;
}

describe("estadísticas y repetición", () => {
  it("al terminar una partida local salen las estadísticas y se puede ver la repetición", async () => {
    const sesion = await terminada();
    useApp.setState({ pantalla: "resultados", sesion, partida: opciones, sala: null });
    render(<Resultados />);
    const tabla = screen.getByRole("table", { name: "Estadísticas de la partida" });
    expect(within(tabla).getAllByRole("row")).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "Ver repetición" }));
    const visor = screen.getByRole("dialog", { name: "Repetición" });
    // Arrastrada hasta el final, el mapa es el de la partida terminada.
    const barra = within(visor).getByRole("slider");
    fireEvent.change(barra, { target: { value: barra.getAttribute("max") } });
    const total = Object.values(sesion.vista("p1").publico.territories).reduce(
      (n, t) => n + t.armies,
      0,
    );
    expect(within(visor).getByTestId("mapa")).toHaveTextContent(`${total} ejércitos`);
    await userEvent.click(within(visor).getByRole("button", { name: "Cerrar la repetición" }));
    expect(screen.queryByRole("dialog", { name: "Repetición" })).toBeNull();
  });

  it("avanza sola, se pausa y se mueve paso a paso", async () => {
    const sesion = await terminada();
    vi.useFakeTimers();
    render(
      <Repeticion
        eventos={sesion.cronica() ?? []}
        mapa="prueba"
        jugadores={sesion.vista("p1").publico.players}
        alCerrar={() => {}}
      />,
    );
    const barra = screen.getByRole<HTMLInputElement>("slider");
    const en = () => Number(barra.value);
    const inicio = en();
    expect(inicio).toBeGreaterThan(0); // la preparación queda atrás, para rebobinar
    expect(screen.getByText(/^Turno 1 ·/)).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(400));
    expect(en()).toBe(inicio + 1);
    fireEvent.click(screen.getByRole("button", { name: "Pausar" }));
    act(() => void vi.advanceTimersByTime(5000));
    expect(en()).toBe(inicio + 1);
    fireEvent.click(screen.getByRole("button", { name: "Momento anterior" }));
    expect(en()).toBe(inicio);
  });

  it("una partida recuperada no tiene la crónica completa: no se inventan estadísticas", () => {
    crearSesionLocal({ ...opciones, semilla: 4 });
    expect(restaurarSesionLocal()?.cronica()).toBeNull();
  });

  it("pedirCronica lee la del servidor y devuelve null si no hay", async () => {
    const eventos: GameEvent[] = [{ type: "TURN_STARTED", player: "j1", turn: 1, deadline: null }];
    const con = (r: Response) => ({ base: "http://x", fetch: async () => r });
    expect(await pedirCronica("ABC234", con(Response.json({ eventos })))).toEqual(eventos);
    expect(await pedirCronica("ABC234", con(new Response("", { status: 404 })))).toBeNull();
  });
});
