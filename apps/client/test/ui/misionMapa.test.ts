import { describe, expect, it } from "vitest";
import type { Vista } from "../../src/sesion/tipos";
import { estadoMision, focoMision, misionEnMapa } from "../../src/ui/partida/mision/misionMapa";

const zona = (id: string, territorios: string[]) => ({
  id,
  nombre: id.toUpperCase(),
  bono: 2,
  color: "#123456",
  territorios: territorios.map((t) => ({ id: t, nombre: t })),
});
const zonas = [zona("n", ["n1", "n2"]), zona("s", ["s1", "s2"]), zona("e", ["e1", "e2"])];

/** Yo (j1): n1, s1 (3 ejércitos) y e1; j2: el resto. */
function vista(mision: unknown): Vista {
  const t = (owner: string, armies = 1) => ({ owner, armies });
  return {
    yo: "j1",
    mision,
    publico: {
      territories: {
        n1: t("j1"),
        n2: t("j2"),
        s1: t("j1", 3),
        s2: t("j2"),
        e1: t("j1"),
        e2: t("j2"),
      },
      players: {
        j1: { name: "Ana", color: "red", eliminated: false },
        j2: { name: "Beto", color: "blue", eliminated: false },
      },
    },
  } as unknown as Vista;
}
const estado = Object.fromEntries(
  ["n1", "n2", "s1", "s2", "e1", "e2"].map((id) => [
    id,
    { color: "red", ejercitos: 1, emblema: "●" },
  ]),
);
const encendidos = (r: ReturnType<typeof estadoMision>) =>
  Object.keys(r).filter((id) => r[id]?.resaltado !== "atenuado");
const marcados = (r: ReturnType<typeof estadoMision>) =>
  Object.keys(r).filter((id) => r[id]?.marca);

describe("misión sobre el mapa", () => {
  it("conquistar zonas: enciende solo esas, con ✓ en lo propio y quién tiene lo que falta", () => {
    const info = misionEnMapa(
      vista({ id: "m", type: "conquer-continents", continents: ["n", "s"] }),
      zonas,
    )!;
    expect(info.partes.map((p) => [p.nombre, p.hechos, p.total])).toEqual([
      ["N", 1, 2],
      ["S", 1, 2],
    ]);
    expect(info.partes[0]?.faltan).toMatchObject([{ id: "n2", dueno: "Beto" }]);
    const r = estadoMision(estado, info, null);
    expect(encendidos(r)).toEqual(["n1", "n2", "s1", "s2"]);
    expect(marcados(r)).toEqual(["n1", "s1"]);
    expect(encendidos(estadoMision(estado, info, "s"))).toEqual(["s1", "s2"]);
  });

  it("«y un continente más»: propone el más adelantado sin exigirlo", () => {
    const info = misionEnMapa(
      vista({ id: "m", type: "conquer-continents", continents: ["n", "s"], plusAny: 1 }),
      zonas,
    )!;
    expect(info.partes[2]).toMatchObject({ id: "e", opcional: true });
    expect(focoMision(info, null)).toEqual(["n1", "n2", "s1", "s2"]);
  });

  it("ocupar territorios: los propios, con el contador", () => {
    const info = misionEnMapa(vista({ id: "m", type: "occupy-territories", count: 5 }), zonas)!;
    expect(info.partes[0]).toMatchObject({ hechos: 3, total: 5 });
    expect(encendidos(estadoMision(estado, info, null))).toEqual(["n1", "s1", "e1"]);
  });

  it("fortalezas: marca solo las que ya tienen los ejércitos pedidos", () => {
    const info = misionEnMapa(
      vista({ id: "m", type: "occupy-fortified", count: 4, minArmies: 2 }),
      zonas,
    )!;
    expect(info.partes[0]).toMatchObject({ hechos: 1, total: 4 });
    expect(marcados(estadoMision(estado, info, null))).toEqual(["s1"]);
    expect(info.partes[0]?.faltan.map((f) => f.id)).toEqual(["n1", "e1"]);
  });

  it("eliminar: enciende los territorios del rival", () => {
    const info = misionEnMapa(vista({ id: "m", type: "eliminate-player", target: "j2" }), zonas)!;
    expect(encendidos(estadoMision(estado, info, null))).toEqual(["n2", "s2", "e2"]);
    expect(info.partes[0]?.nombre).toContain("Beto");
  });

  it("sin misión no hay nada que enseñar", () => {
    expect(misionEnMapa(vista(null), zonas)).toBeNull();
  });
});
