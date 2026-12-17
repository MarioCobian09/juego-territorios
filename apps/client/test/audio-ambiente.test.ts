import { describe, expect, it } from "vitest";
import type { PublicGameState } from "@territorios/shared";
import { ambienteSegun, fuerzasDe } from "../src/audio/ambiente";

const partes = (...n: number[]) => Object.fromEntries(n.map((v, i) => [`j${i + 1}`, v]));

describe("música según cómo va cada quien (ADR-0038)", () => {
  it("a partes iguales suena la normal, con 2 o con 10 jugadores", () => {
    expect(ambienteSegun(partes(1, 1), "j1", "normal")).toBe("normal");
    expect(ambienteSegun(partes(...Array<number>(10).fill(1)), "j4", "normal")).toBe("normal");
  });

  it("cada quien oye la suya en la misma partida", () => {
    const f = partes(6, 3, 1);
    expect(["j1", "j2", "j3"].map((j) => ambienteSegun(f, j, "normal"))).toEqual([
      "ganando",
      "normal",
      "perdiendo",
    ]);
  });

  it("ir por encima de la media sin ser el primero no es ir ganando", () => {
    expect(ambienteSegun(partes(7, 6, 1, 1), "j2", "normal")).toBe("normal");
  });

  it("cerca del umbral no va y viene: salir cuesta más que entrar", () => {
    const f = partes(1.28, 0.72); // entre seguir (1,2) y entrar (1,35)
    expect(ambienteSegun(f, "j1", "normal")).toBe("normal");
    expect(ambienteSegun(f, "j1", "ganando")).toBe("ganando");
    expect(ambienteSegun(f, "j2", "normal")).toBe("normal");
    expect(ambienteSegun(f, "j2", "perdiendo")).toBe("perdiendo");
  });

  it("al eliminado le suena la de perder y sus rivales se comparan solo entre ellos", () => {
    const publico = {
      players: { j1: { eliminated: false }, j2: { eliminated: false }, j3: { eliminated: true } },
      territories: {
        a: { owner: "j1", armies: 5 },
        b: { owner: "j2", armies: 5 },
        c: { owner: "neutral", armies: 50 },
      },
    } as unknown as PublicGameState;
    const f = fuerzasDe(publico);
    expect(f).toEqual({ j1: 0.5, j2: 0.5 });
    expect(ambienteSegun(f, "j3", "normal")).toBe("perdiendo");
  });
});
