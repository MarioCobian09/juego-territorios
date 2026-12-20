import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EsperaPreparacion } from "../../src/ui/partida/EsperaPreparacion";
import { SeccionPartida } from "../../src/ui/partida/SeccionPartida";

const jugadores = [
  { id: "a", nombre: "Ana", color: "red" as const },
  { id: "b", nombre: "Luis", color: "blue" as const },
];

describe("la espera de la preparación", () => {
  it("dice quién terminó y quién falta", () => {
    render(<EsperaPreparacion jugadores={jugadores} listos={["a"]} accion="colocando" yo="a" />);
    const filas = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(filas).toEqual(["Ana (tú)✓ listo", "Luisfalta: colocando…"]);
  });
});

describe("la sección «Partida» de Ajustes", () => {
  it("cambia dados y tiempo, y termina el turno de quien juega", async () => {
    const usuario = userEvent.setup();
    const dados = vi.fn();
    const tiempo = vi.fn();
    const terminar = vi.fn();
    render(
      <SeccionPartida
        dados="auto-max"
        alCambiarDados={dados}
        tiempo={{ valor: null, alCambiar: tiempo }}
        turno={{ nombre: "Luis", deTodos: false, alTerminar: terminar }}
      />,
    );
    await usuario.selectOptions(screen.getByLabelText("Dados del defensor"), "defender-chooses");
    expect(dados).toHaveBeenCalledWith("defender-chooses");
    await usuario.selectOptions(screen.getByLabelText("Tiempo por turno"), "120");
    expect(tiempo).toHaveBeenCalledWith(120);
    await usuario.click(screen.getByRole("button", { name: "Terminar su turno" }));
    expect(terminar).toHaveBeenCalled();
  });

  it("cuando todos preparan a la vez avisa de que cierra lo de todos", () => {
    render(<SeccionPartida turno={{ nombre: "Luis", deTodos: true, alTerminar: () => {} }} />);
    expect(screen.getByRole("button", { name: "Cerrar lo que falta de todos" })).toBeTruthy();
    expect(screen.queryByLabelText("Dados del defensor")).toBeNull();
  });
});
