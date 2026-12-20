import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Vista } from "../../src/sesion/tipos";
import { Dinamicas } from "../../src/ui/partida/Dinamicas";
import type { Nombres } from "../../src/ui/partida/textos";

const vista = (acciones: unknown[]) =>
  ({
    acciones,
    publico: { territories: { a: { armies: 2 }, b: { armies: 7 } } },
  }) as unknown as Vista;
const nombres = { territorio: (t: string) => `T-${t}` } as unknown as Nombres;

describe("Dinamicas", () => {
  it("sin jugadas posibles no hay botones", () => {
    render(<Dinamicas vista={vista([])} nombres={nombres} alElegir={() => {}} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("blindar: abre la lista y envía el territorio elegido", async () => {
    const user = userEvent.setup();
    const alElegir = vi.fn();
    render(
      <Dinamicas
        vista={vista([
          { type: "SHIELD", territory: "a" },
          { type: "SHIELD", territory: "b" },
        ])}
        nombres={nombres}
        alElegir={alElegir}
      />,
    );
    expect(screen.queryByRole("button", { name: "Bomba" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Blindar" }));
    await user.click(screen.getByRole("button", { name: /T-b/ }));
    expect(alElegir).toHaveBeenCalledWith({ type: "SHIELD", territory: "b" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
