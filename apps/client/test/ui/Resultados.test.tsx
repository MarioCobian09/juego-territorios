import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Resultados } from "../../src/ui/Resultados";
import { useApp, type DatosPartida } from "../../src/estado/app";
import { construirConfig } from "../../src/sesion/local/preparacion";
import type { Sesion } from "../../src/sesion/tipos";
import { crearVista } from "../flujo/vistas";

const partida: DatosPartida = {
  mapa: "prueba",
  jugadores: [
    { id: "p1", nombre: "Ana", color: "red", bot: false },
    { id: "p2", nombre: "Luis", color: "blue", bot: true },
  ],
  config: construirConfig({
    mapa: "prueba",
    preset: "recommended",
    modo: { type: "world-conquest" },
    jugadores: 2,
  }),
};

function sesionFalsa(reason: "world-conquest" | "mission" | "headquarters" | "turn-limit"): Sesion {
  const vista = crearVista({
    status: "GAME_OVER",
    phase: null,
    acciones: [],
    territorios: { a: ["p1", 5], b: ["p1", 3], c: ["p2", 2], d: ["neutral", 1] },
  });
  return {
    vista: () => vista,
    enviar: () => ({ ok: false, error: "INVALID_ACTION" }),
    suscribir: () => () => {},
    eventos: () => [{ type: "GAME_OVER", winner: "p1", reason }],
    quienDecide: () => [],
  };
}

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "resultados", sesion: sesionFalsa("world-conquest"), partida });
});

describe("Resultados", () => {
  it("muestra el ganador y el motivo de GAME_OVER", () => {
    render(<Resultados />);
    expect(screen.getByText(/ganó: conquistó el mundo/)).toHaveTextContent("Ana");
  });

  it("el motivo cambia según GAME_OVER (misión)", () => {
    useApp.setState({ sesion: sesionFalsa("mission") });
    render(<Resultados />);
    expect(screen.getByText(/ganó: cumplió su misión secreta/)).toBeInTheDocument();
  });

  it("revela la misión de cada jugador cuando GAME_OVER las trae", () => {
    const base = sesionFalsa("mission");
    useApp.setState({
      sesion: {
        ...base,
        eventos: () => [
          {
            type: "GAME_OVER",
            winner: "p1",
            reason: "mission",
            missions: {
              p1: { id: "m1", type: "occupy-territories", count: 24 },
              p2: { id: "m2", type: "eliminate-player", target: "p1" },
            },
          },
        ],
      },
    });
    render(<Resultados />);
    expect(screen.getByRole("row", { name: /^\S* ?Ana/ })).toHaveTextContent(
      "Ocupa 24 territorios.",
    );
    expect(screen.getByRole("row", { name: /Luis/ })).toHaveTextContent("Elimina a Ana.");
  });

  it("tabla de territorios y ejércitos por jugador, sin el neutral", () => {
    render(<Resultados />);
    const fila = (n: string) => within(screen.getByRole("row", { name: new RegExp(n) }));
    expect(
      fila("Ana")
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual(["2", "8"]);
    expect(
      fila("Luis")
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual(["1", "2"]);
    expect(screen.queryByText(/neutral/i)).toBeNull();
  });

  it("tocar a un jugador lo marca y volver a tocarlo lo suelta", async () => {
    render(<Resultados />);
    const ana = screen.getByRole("button", { name: "Ana" });
    await userEvent.click(ana);
    expect(ana).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(ana);
    expect(ana).toHaveAttribute("aria-pressed", "false");
  });

  it("sin crónica no hay pestañas: quedan el mapa y el ranking", () => {
    render(<Resultados />);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getByRole("region", { name: "Mapa final" })).toBeInTheDocument();
  });

  it("«Revancha» recrea la sesión con la misma configuración y jugadores", async () => {
    render(<Resultados />);
    const antes = useApp.getState().sesion;
    await userEvent.click(screen.getByRole("button", { name: "Revancha" }));
    const s = useApp.getState();
    expect(s.pantalla).toBe("partida");
    expect(s.sesion).not.toBe(antes);
    expect(s.partida).toEqual(partida);
    const vista = s.sesion!.vista("p1").publico;
    expect(vista.config).toEqual(partida.config);
    expect(Object.values(vista.players).map((j) => j.name)).toEqual(["Ana", "Luis"]);
  });

  it("«Volver al inicio» limpia la sesión", async () => {
    const detener = vi.fn();
    useApp.setState({ sesion: { ...sesionFalsa("world-conquest"), detener } as Sesion });
    render(<Resultados />);
    await userEvent.click(screen.getByRole("button", { name: "Volver al inicio" }));
    expect(useApp.getState()).toMatchObject({ pantalla: "inicio", sesion: null, partida: null });
    expect(detener).toHaveBeenCalled();
  });
});
