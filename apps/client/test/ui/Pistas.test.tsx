// Pistas de la primera partida: una por fase, una sola vez por navegador.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { Paso } from "../../src/flujo/tipos";
import { Pistas } from "../../src/ui/partida/Pistas";

const ataque = { tipo: "ataque-menu" } as Paso;
const mover = { tipo: "mover-pregunta" } as Paso;

beforeEach(() => localStorage.clear());

describe("Pistas", () => {
  it("se ve una vez por fase y no vuelve en otra partida", async () => {
    const { rerender, unmount } = render(<Pistas paso={ataque} />);
    expect(screen.getByText(/En empate gana quien defiende/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Vale" }));
    expect(screen.queryByLabelText("Pista")).toBeNull();
    rerender(<Pistas paso={mover} />);
    expect(screen.getByLabelText("Pista")).toBeInTheDocument();
    unmount();
    render(<Pistas paso={ataque} />);
    expect(screen.queryByLabelText("Pista")).toBeNull();
  });

  it("«No mostrar pistas» las apaga todas", async () => {
    const { rerender } = render(<Pistas paso={ataque} />);
    await userEvent.click(screen.getByRole("button", { name: "No mostrar pistas" }));
    rerender(<Pistas paso={mover} />);
    expect(screen.queryByLabelText("Pista")).toBeNull();
  });
});
