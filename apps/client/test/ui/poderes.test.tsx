// Poderes del mapa (ADR-0048, ADR-0049): qué estado tiene cada uno, lo que se lee y sus botones.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Dinamicas } from "@territorios/shared";
import type { Vista } from "../../src/sesion/tipos";
import { BarraPoderes } from "../../src/ui/partida/BarraPoderes";
import {
  poderesDe,
  proteccion,
  puertoHacia,
  textoDelLugar,
  trasElMisil,
} from "../../src/ui/partida/poderes";
import { olvidarCache } from "../../src/ui/tutorial/memoria";

const LUGARES: Dinamicas["places"] = {
  japon: "arsenal",
  china: "arsenal",
  brasil: "port",
  alaska: "fortress",
  india: "factory",
  "africa-oriental": "radar",
};

function vista(
  din: Partial<Dinamicas>,
  {
    acciones = [] as unknown[],
    fase = "ATTACK",
    turno = "p1",
    mios = [] as string[],
    suyos = [] as string[],
  } = {},
): Vista {
  const de = (owner: string) => (t: string) => [t, { owner, armies: 3 }] as const;
  return {
    yo: "p1",
    acciones,
    publico: {
      status: "IN_TURN",
      phase: fase,
      currentPlayer: turno,
      pendingConquestMove: null,
      pendingDefense: null,
      config: { mapId: "clasico" },
      players: { p1: { name: "Gio" }, p2: { name: "Ana" } },
      dynamics: {
        places: LUGARES,
        loaded: [],
        resting: [],
        struck: [],
        shields: {},
        portTargets: {},
        ...din,
      },
      territories: Object.fromEntries([...mios.map(de("p1")), ...suyos.map(de("p2"))]),
    },
  } as unknown as Vista;
}
const nombre = (t: string) => `T-${t}`;
const de = (v: Vista) => poderesDe(v, nombre);

describe("poderesDe", () => {
  it("sin ningún lugar especial no hay poderes, tampoco el escudo", () => {
    expect(de(vista({}, { mios: ["mongolia"] }))).toEqual([]);
  });

  it("cada arsenal cargado es un misil", () => {
    const v = vista(
      { loaded: ["japon", "china"] },
      { mios: ["japon", "china"], acciones: [{ type: "BOMB", territory: "india" }] },
    );
    expect(de(v)).toMatchObject([
      { nombre: "misil", estado: "listo", listos: ["japon", "china"], objetivos: ["india"] },
    ]);
  });

  it("si falta algún turno dice cuántos, y cuenta el que antes acabe", () => {
    const recien = vista({ resting: ["japon"] }, { mios: ["japon"] });
    expect(de(recien)).toMatchObject([{ estado: "recarga", turnos: 2 }]);
    const dos = vista({ resting: ["japon"] }, { mios: ["japon", "china"] });
    expect(de(dos)).toMatchObject([{ estado: "recarga", turnos: 1 }]);
  });

  it("guardado fuera de fase o de turno dice por qué", () => {
    const con = (o: object) => de(vista({ loaded: ["japon"] }, { mios: ["japon"], ...o }))[0];
    expect(con({ fase: "FORTIFY" })).toMatchObject({
      estado: "espera",
      motivo: expect.stringContaining("refuerzo o ataque"),
    });
    expect(con({ turno: "p2" })?.motivo).toContain("tu turno");
  });

  it("el escudo sale de la fortaleza; puesto, dice qué protege", () => {
    const listo = vista(
      { loaded: ["alaska"] },
      { mios: ["alaska"], acciones: [{ type: "SHIELD", territory: "alaska" }] },
    );
    expect(de(listo)).toMatchObject([{ nombre: "escudo", estado: "listo" }]);
    const puesto = vista(
      { resting: ["alaska"], shields: { alaska: "peru" } },
      { mios: ["alaska"] },
    );
    expect(de(puesto)).toMatchObject([
      { estado: "activo", protege: ["peru"], motivo: expect.stringContaining("T-peru") },
    ]);
  });

  it("el puerto se ilumina en el ataque y en otra fase dice cuándo", () => {
    const atacar = { type: "ATTACK", from: "brasil", to: "japon", dice: 1 };
    const listo = vista({}, { mios: ["brasil"], acciones: [atacar] });
    expect(de(listo)).toMatchObject([{ nombre: "puerto", estado: "listo", objetivos: ["japon"] }]);
    expect(puertoHacia(listo, "japon")).toBe("brasil");
    expect(puertoHacia(listo, "india")).toBeNull();
    const antes = vista({}, { mios: ["brasil"], fase: "REINFORCE" });
    expect(de(antes)[0]?.motivo).toBe("Se usa en la fase de ataque.");
  });

  it("los que funcionan solos también están, para saber qué hacen", () => {
    expect(de(vista({}, { mios: ["india", "africa-oriental"] }))).toMatchObject([
      { nombre: "fabrica", estado: "siempre", lugares: ["india"] },
      { nombre: "antimisiles", estado: "siempre" },
    ]);
  });
});

describe("lo que se lee al tocar el mapa", () => {
  it("qué es un lugar y de quién", () => {
    const v = vista({}, { mios: ["japon", "alaska"], suyos: ["india"] });
    expect(textoDelLugar(v, "japon")).toBe("Arsenal tuyo");
    expect(textoDelLugar(v, "alaska")).toBe("Fortaleza tuya");
    expect(textoDelLugar(v, "india")).toBe("Fábrica de Ana");
    expect(textoDelLugar(v, "brasil")).toBe("Puerto sin dueño");
    expect(textoDelLugar(v, "mongolia")).toBeNull();
  });

  it("por qué no se puede atacar lo protegido", () => {
    const v = vista(
      { shields: { alaska: "kamchatka" } },
      { suyos: ["kamchatka", "alaska", "africa-oriental"], mios: ["japon"] },
    );
    expect(proteccion(v, "kamchatka", "ataque")).toContain("turno de Ana");
    expect(proteccion(v, "africa-oriental", "misil")).toContain("antimisiles");
    expect(proteccion(v, "africa-oriental", "ataque")).toBeNull();
    expect(proteccion(v, "japon", "ataque")).toBeNull();
  });

  it("lo que deja el misil", () => {
    expect([trasElMisil(8), trasElMisil(3)]).toEqual([4, 2]);
  });
});

describe("BarraPoderes", () => {
  beforeEach(() => {
    localStorage.clear();
    olvidarCache();
  });

  it("explica el poder la primera vez y el botón dice su estado", async () => {
    const user = userEvent.setup();
    const alPulsar = vi.fn();
    const poderes = de(vista({}, { mios: ["japon"] }));
    render(<BarraPoderes poderes={poderes} apuntando={null} nota={null} alPulsar={alPulsar} />);
    expect(screen.getByText("Nuevo poder: Misil")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Entendido" }));
    expect(screen.queryByText("Nuevo poder: Misil")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Misil: recargando" }));
    expect(alPulsar).toHaveBeenCalledWith("misil");
  });

  it("con dos misiles listos lo dice", () => {
    const v = vista(
      { loaded: ["japon", "china"] },
      { mios: ["japon", "china"], acciones: [{ type: "BOMB", territory: "india" }] },
    );
    render(<BarraPoderes poderes={de(v)} apuntando={null} nota={null} alPulsar={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Misil: listo" })).toHaveTextContent("×2");
  });
});
