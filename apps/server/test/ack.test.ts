import { describe, expect, it } from "vitest";
import { nextActors } from "@territorios/shared";
import { accion, arrancar, connDe, estadoCompleto, jugadaDe, montar } from "./ayudas";

describe("confirmación de la jugada (ack)", () => {
  it("el private de quien jugó lleva su ref; el de los demás no", () => {
    const m = montar();
    arrancar(m, 3);
    const player = nextActors(estadoCompleto(m))[0] as string;
    const action = jugadaDe(m, connDe(player), player);
    m.nucleo.recibir(connDe(player), accion(77, action));
    expect(m.salida.ultimo(connDe(player), "private")).toMatchObject({ ack: 77 });
    const otro = player === "j1" ? "j2" : "j1";
    expect(m.salida.ultimo(connDe(otro), "private")).not.toHaveProperty("ack");
  });
});
