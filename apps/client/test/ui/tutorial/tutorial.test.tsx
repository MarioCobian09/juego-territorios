// Tutorial en el turno: lecciones por paso, se aprende al hacerlo, se salta y se recuerda.
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import type { Paso } from "../../../src/flujo/tipos";
import { colocarGlobo, quietas } from "../../../src/ui/tutorial/colocar";
import { leccionDePaso, objetivoDe } from "../../../src/ui/tutorial/lecciones";
import {
  aprender,
  memoriaTutorial,
  olvidarCache,
  repetirTutorial,
  sabeElTutorial,
  saltarTutorial,
} from "../../../src/ui/tutorial/memoria";
import { Tutorial } from "../../../src/ui/tutorial/Tutorial";

const modo = { type: "world-conquest" } as const;
const libre = { seleccion: null };
const colocar = leccionDePaso({ tipo: "refuerzo", faltan: 3 }, libre, { a: "elegible" });
const sumar = leccionDePaso({ tipo: "refuerzo", faltan: 3 }, { seleccion: "a" }, { a: "elegible" });

beforeEach(() => act(() => repetirTutorial()));

describe("lecciones", () => {
  it("en el turno de otro no hay nada que enseñar", () => {
    expect(leccionDePaso({ tipo: "espera" }, libre, {})).toBeNull();
  });
  it("colocar: tocar, sumar y finalizar", () => {
    expect(colocar?.territorios).toEqual(["a"]);
    expect(sumar?.selector).toContain("botones-circulo");
    expect(leccionDePaso({ tipo: "refuerzo", faltan: 0 }, libre, {})?.selector).toBe(
      ".hud-despues",
    );
  });
  it("sin ataques posibles señala Finalizar", () => {
    const menu = { tipo: "ataque-menu", puedeAtacar: false, puedeMover: false } as Paso;
    expect(leccionDePaso(menu, libre, {})?.id).toBe("ataque-sin");
  });
  it("cada modo explica cómo se gana", () => {
    expect(objetivoDe({ type: "secret-missions" }).titulo).toMatch(/misión/);
    expect(objetivoDe({ type: "turn-limit", rounds: 8 }).titulo).toMatch(/8 rondas/);
  });
});

describe("Tutorial", () => {
  it("objetivo, zonas y luego el paso; hacerlo lo da por aprendido", async () => {
    const { rerender } = render(<Tutorial modo={modo} leccion={colocar} />);
    expect(screen.getByText("Conquista el mapa")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Coloca tus ejércitos")).toBeInTheDocument();
    rerender(<Tutorial modo={modo} leccion={sumar} />);
    expect(screen.getByText("Suma con +")).toBeInTheDocument();
    expect(memoriaTutorial().aprendidas).toContain("colocar-tocar");
    rerender(<Tutorial modo={modo} leccion={colocar} />);
    expect(screen.queryByRole("dialog", { name: "Tutorial" })).toBeNull();
  });
  it("no sale cuando no es su turno", () => {
    render(<Tutorial modo={modo} leccion={null} />);
    expect(screen.queryByRole("dialog", { name: "Tutorial" })).toBeNull();
  });
  it("se salta para siempre", async () => {
    const { unmount } = render(<Tutorial modo={modo} leccion={colocar} />);
    await userEvent.click(screen.getByRole("button", { name: "Saltar tutorial" }));
    expect(screen.queryByRole("dialog", { name: "Tutorial" })).toBeNull();
    unmount();
    olvidarCache();
    expect(memoriaTutorial().sabeJugar).toBe(true);
  });
  it("una lección aprendida no se guarda dos veces", () => {
    act(() => {
      aprender("x");
      aprender("x");
    });
    expect(memoriaTutorial().aprendidas).toEqual(["x"]);
  });
});

describe("esperar al mapa", () => {
  it("moverse o hacer zoom no es estar quieto; el latido de una insignia sí", () => {
    const c = { x: 100, y: 100, ancho: 40, alto: 40 };
    expect(quietas([c], [{ ...c }])).toBe(true);
    expect(quietas([c], [{ ...c, x: 104 }])).toBe(false);
    expect(quietas([c], [{ x: 96, y: 96, ancho: 48, alto: 48 }])).toBe(false);
    expect(quietas([c], [{ x: 98, y: 98, ancho: 44, alto: 44 }])).toBe(true);
    expect(quietas([c], [])).toBe(false);
  });
  it("saltar el del modo normal no salta el de Reinos, ni repetir uno borra el otro", () => {
    act(() => {
      saltarTutorial();
      aprender("colocar-tocar");
      aprender("reinos-puja");
    });
    expect(sabeElTutorial(memoriaTutorial())).toBe(true);
    expect(sabeElTutorial(memoriaTutorial(), true)).toBe(false);
    act(() => repetirTutorial(true));
    expect(memoriaTutorial().aprendidas).toEqual(["colocar-tocar"]);
    expect(sabeElTutorial(memoriaTutorial())).toBe(true);
  });
});

describe("colocarGlobo", () => {
  it("no tapa lo iluminado", () => {
    const tam = { ancho: 300, alto: 150 };
    const caja = { x: 20, y: 600, ancho: 200, alto: 100 };
    const p = colocarGlobo(tam, [caja], { ancho: 1280, alto: 800 });
    expect(p.x >= 220 || p.y + 150 <= 600).toBe(true);
  });
});
