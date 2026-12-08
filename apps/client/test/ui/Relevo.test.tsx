import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Relevo, relevo } from "../../src/ui/Relevo";

/** Imita lo que hará la pantalla de partida: nada de la partida se renderiza hasta el relevo. */
function Contenedor({ onListo }: { onListo?: () => void }) {
  const [listo, setListo] = useState(false);
  return (
    <>
      {listo ? (
        <div>
          <p>Mis cartas: Infantería</p>
          <p>Misión: conquistar Asia</p>
          <button type="button">Atacar</button>
        </div>
      ) : (
        <Relevo
          jugador={{ nombre: "Ana", color: "red" }}
          onListo={() => {
            onListo?.();
            setListo(true);
          }}
        />
      )}
    </>
  );
}

describe("Relevo", () => {
  it("SPEC-UX-001 CA-6: hasta pulsar «Soy Ana» no se ven cartas, misión ni controles", async () => {
    render(<Contenedor />);
    expect(
      screen.getByRole("heading", { name: /Pasa el dispositivo a .*Ana/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Mis cartas/)).toBeNull();
    expect(screen.queryByText(/Misión/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Atacar" })).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Soy Ana" }));
    expect(screen.getByText(/Mis cartas/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("SPEC-UX-001 CA-2: el relevo es modal y no hay controles de acción mientras está", () => {
    render(<Contenedor />);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    expect(screen.queryByRole("button", { name: /Atacar|Terminar|Confirmar/ })).toBeNull();
  });

  it("llama a onListo una sola vez al pulsar el botón", async () => {
    const onListo = vi.fn();
    render(<Relevo jugador={{ nombre: "Luis", color: "blue" }} onListo={onListo} />);
    expect(onListo).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Soy Luis" }));
    expect(onListo).toHaveBeenCalledTimes(1);
  });

  it("ignora los toques durante ~300 ms tras mostrarse (un toque rezagado no lo confirma)", async () => {
    relevo.retardoMs = 300;
    try {
      const onListo = vi.fn();
      render(<Relevo jugador={{ nombre: "Luis", color: "blue" }} onListo={onListo} />);
      await userEvent.click(screen.getByRole("button", { name: "Soy Luis" }));
      expect(onListo).not.toHaveBeenCalled();
      await new Promise((r) => setTimeout(r, 350));
      await userEvent.click(screen.getByRole("button", { name: "Soy Luis" }));
      expect(onListo).toHaveBeenCalledTimes(1);
    } finally {
      relevo.retardoMs = 0;
    }
  });
});
