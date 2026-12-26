// Lo que se cuenta con palabras en Reinos: batallas, jugadas de los rivales y consejos (ADR-0051).
import { describe, expect, it } from "vitest";
import type { TiradaReino, Tropa } from "@territorios/shared";
import { finDeBatalla, leerTirada } from "../../../src/ui/reinos/cronica";
import { contar } from "../../../src/ui/reinos/guia";
import { leccionSuceso } from "../../../src/ui/reinos/lecciones";

const tropa = (t: Partial<Tropa>): Tropa => ({
  lacayo: 0,
  arquero: 0,
  caballeria: 0,
  asedio: 0,
  ...t,
});
const bandos = { atacante: { nombre: "Ana", yo: false }, defensor: { nombre: "Luis", yo: true } };
const tirada: TiradaReino = {
  rango: "arquero",
  atacante: [5, 6],
  defensor: [1],
  bajasAtacante: 0,
  bajasDefensor: 2,
  quedaAtacante: tropa({ arquero: 2 }),
  quedaDefensor: tropa({}),
  repite: false,
};
const batalla = {
  tipo: "BATALLA",
  territorio: "francia",
  desde: "suabia",
  atacante: "a",
  defensor: "b",
  tropasAtacante: tropa({ arquero: 2 }),
  tropasDefensor: tropa({ lacayo: 2 }),
  castillo: false,
  tiradas: [tirada],
  ganador: "a",
  oro: 0,
} as const;

describe("explicar Reinos", () => {
  it("una tirada dice quién dispara, con qué acierta y quién cae", () => {
    const x = leerTirada(tirada, bandos);
    expect(x.titulo).toMatch(/arqueros/);
    expect(x.regla).toMatch(/5 o 6/);
    expect(x.resultado).toBe("Tú pierdes 2.");
    expect(leerTirada({ ...tirada, bajasDefensor: 0 }, bandos).resultado).toBe("Nadie cae.");
  });
  it("el final dice quién gana y qué pasa con la tierra", () => {
    expect(finDeBatalla({ ...batalla, tiradas: [] }, bandos, "París")).toBe(
      "Ana gana y se queda con París.",
    );
    expect(finDeBatalla({ ...batalla, tiradas: [], ganador: "b" }, bandos, "París")).toMatch(
      /Resististe/,
    );
    expect(finDeBatalla({ ...batalla, tiradas: [], ganador: null }, bandos, "París")).toMatch(
      /libre/,
    );
  });
  it("lo que compra un rival se cuenta con cantidades y lugar", () => {
    const texto = contar({
      tipo: "COMPRA",
      jugador: "a",
      compras: [
        { que: "arquero", territorio: "francia", cantidad: 3 },
        { que: "caballeria", territorio: "francia", cantidad: 1 },
      ],
      corona: true,
      gasto: 19,
    });
    expect(texto).toBe("Compra 3 arqueros, 1 jinete y 1 corona para París. Paga 19 monedas.");
  });
  it("la primera batalla se explica; ocupar tierra libre no detiene nada", () => {
    expect(leccionSuceso({ ...batalla, tiradas: [] })?.filas).toHaveLength(4);
    expect(leccionSuceso(null)).toBeNull();
  });
});
