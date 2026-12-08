// SPEC-ARQ-005 CA-7: la pantalla de partida solo depende de la interfaz `Sesion`. Se monta con
// una sesión escrita a mano (sin motor, sin bots) y con SesionLocal, y en las dos se coloca,
// se confirma y se ve la barra de fase: la prueba de que SesionRemota entra sin tocar la interfaz.
import { useImperativeHandle } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Action, PlayerColor } from "@territorios/shared";
import { useApp } from "../../src/estado/app";
import { construirConfig } from "../../src/sesion/local/preparacion";
import type { SesionLocal } from "../../src/sesion/local/SesionLocal";
import type { ResultadoEnvio, Sesion, Vista } from "../../src/sesion/tipos";
import { Partida } from "../../src/ui/partida/Partida";
import { crearVista } from "../flujo/vistas";

// Mismo mapa de mentira que `Partida.test.tsx`: un botón por territorio.
vi.mock("../../src/mapa/MapView", () => ({
  MapView: ({
    estado,
    onToque,
    camaraRef,
  }: {
    estado: Record<string, { ejercitos: number; resaltado?: string; cambio?: number }>;
    onToque: (id: string | null) => void;
    camaraRef?: React.Ref<unknown>;
  }) => {
    useImperativeHandle(camaraRef, () => ({
      acercar: () => {},
      alejar: () => {},
      vistaGeneral: () => {},
      zoom: () => 1,
    }));
    return (
      <div role="group" aria-label="Mapa">
        {Object.entries(estado).map(([id, e]) => (
          <button
            key={id}
            type="button"
            data-testid={`t-${id}`}
            data-res={e.resaltado ?? ""}
            onClick={() => onToque(id)}
          >
            {`${id}: ${e.ejercitos}${e.cambio ? ` (+${e.cambio})` : ""}`}
          </button>
        ))}
      </div>
    );
  },
}));

/** Sesión escrita a mano: un estado fijo (turno de refuerzo con 3 ejércitos) y `enviar` espía. */
class SesionFalsa implements Sesion {
  readonly enviar = vi.fn<(jugador: string, accion: Action) => ResultadoEnvio>(() => ({
    ok: true,
    eventos: [],
  }));
  private readonly v: Vista = crearVista({
    yo: "p1",
    phase: "REINFORCE",
    porColocar: 3,
    turn: 4,
    territorios: { n1: ["p1", 2], n2: ["p1", 1], s1: ["p2", 2] },
    acciones: [
      { type: "PLACE", territory: "n1", count: 1 },
      { type: "PLACE", territory: "n1", count: 3 },
      { type: "PLACE", territory: "n2", count: 1 },
      { type: "PLACE", territory: "n2", count: 3 },
    ],
  });
  vista(): Vista {
    return this.v;
  }
  suscribir(): () => void {
    return () => {};
  }
  eventos() {
    return [];
  }
  quienDecide() {
    return ["p1"];
  }
}

const boton = (nombre: string | RegExp) => screen.getByRole("button", { name: nombre });
const hayBoton = (nombre: string | RegExp) => screen.queryByRole("button", { name: nombre });
const elegibles = () => Array.from(document.querySelectorAll<HTMLElement>('[data-res="elegible"]'));

const JUGADORES = [
  { id: "p1", nombre: "Ana", color: "red" as PlayerColor, bot: false },
  { id: "p2", nombre: "Luis", color: "blue" as PlayerColor, bot: true },
];

function montar(sesion: Sesion): void {
  const config = construirConfig({
    mapa: "prueba",
    preset: "recommended",
    modo: { type: "world-conquest" },
    jugadores: 2,
  });
  useApp.setState({
    pantalla: "partida",
    sesion,
    partida: { mapa: "prueba", jugadores: JUGADORES, config },
    restaurada: false,
  });
  render(<Partida opcionesBots={{ sinPausa: true }} antiReboteMs={0} />);
}

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "partida", sesion: null, partida: null });
});

describe("SPEC-ARQ-005 CA-7: Partida con una Sesion falsa", () => {
  it("se ve la barra de fase, se colocan ejércitos y Confirmar envía los PLACE y END_PHASE", async () => {
    const user = userEvent.setup();
    const falsa = new SesionFalsa();
    montar(falsa);

    expect(screen.getByText(/Ahora:/).textContent).toContain("Refuerzo");
    expect(screen.getByText(/Después:/).textContent).toContain("Ataque");
    expect(screen.getByRole("heading", { name: "Refuerza tus territorios" })).toBeInTheDocument();

    await user.click(document.querySelector('[data-testid="t-n1"]') as HTMLElement);
    await user.click(boton("Más"));
    await user.click(boton("Más"));
    await user.click(document.querySelector('[data-testid="t-n2"]') as HTMLElement);
    await user.click(boton("Más"));
    expect(falsa.enviar).not.toHaveBeenCalled(); // nada se envía hasta confirmar

    await user.click(boton("Confirmar y atacar"));
    expect(falsa.enviar.mock.calls).toEqual([
      ["p1", { type: "PLACE", territory: "n1", count: 2 }],
      ["p1", { type: "PLACE", territory: "n2", count: 1 }],
      ["p1", { type: "END_PHASE" }],
    ]);
  });

  it("sin jugarBots: la sesión falsa no tiene bots y la pantalla no los pide", async () => {
    const falsa = new SesionFalsa();
    expect("jugarBots" in falsa).toBe(false);
    montar(falsa);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(falsa.enviar).not.toHaveBeenCalled();
    expect(elegibles().map((e) => e.dataset.testid)).toEqual(["t-n1", "t-n2"]);
  });
});

describe("Partida en modo remoto (DatosPartida.local)", () => {
  const dosHumanos = JUGADORES.map((j) => ({ ...j, bot: false }));
  function montarRemoto(sesion: Sesion, local: string): void {
    const config = construirConfig({
      mapa: "prueba",
      preset: "recommended",
      modo: { type: "world-conquest" },
      jugadores: 2,
    });
    useApp.setState({
      pantalla: "partida",
      sesion,
      partida: { mapa: "prueba", jugadores: dosHumanos, config, local },
      restaurada: false,
    });
    render(<Partida antiReboteMs={0} />);
  }

  it("con dos humanos no hay relevo: mira y decide el asiento local", async () => {
    const user = userEvent.setup();
    const falsa = new SesionFalsa();
    montarRemoto(falsa, "p1");
    expect(hayBoton(/^Soy /)).toBeNull();
    expect(screen.getByRole("heading", { name: "Refuerza tus territorios" })).toBeInTheDocument();
    await user.click(document.querySelector('[data-testid="t-n1"]') as HTMLElement);
    await user.click(boton("Todos aquí"));
    await user.click(boton("Confirmar y atacar"));
    expect(falsa.enviar.mock.calls[0]).toEqual([
      "p1",
      { type: "PLACE", territory: "n1", count: 3 },
    ]);
  });

  it("un espectador (local vacío) ve la partida y no puede actuar", async () => {
    const falsa = new SesionFalsa();
    montarRemoto(falsa, "");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(hayBoton(/^Soy /)).toBeNull();
    expect(screen.getByText(/Ahora:/)).toBeInTheDocument();
    expect(falsa.enviar).not.toHaveBeenCalled();
  });
});

describe("SPEC-ARQ-005 CA-7: lo mismo con SesionLocal", () => {
  it("se ve la barra de fase, se coloca y Confirmar envía los PLACE y END_PHASE", async () => {
    const user = userEvent.setup();
    const config = construirConfig({
      mapa: "prueba",
      preset: "recommended",
      modo: { type: "world-conquest" },
      jugadores: 3,
    });
    useApp.getState().empezar(
      {
        mapa: "prueba",
        jugadores: [
          ...JUGADORES.map((j) => ({ ...j, bot: j.id !== "p1" })),
          { id: "p3", nombre: "Marta", color: "green" as PlayerColor, bot: true },
        ],
        config,
      },
      11,
    );
    const sesion = useApp.getState().sesion as SesionLocal;
    render(<Partida opcionesBots={{ sinPausa: true }} antiReboteMs={0} />);

    // Colocación inicial del humano y turnos de los bots hasta el inicio del primer turno.
    for (let i = 0; i < 100 && !hayBoton("Empezar"); i++) {
      if (screen.queryByRole("heading", { name: "Coloca tus ejércitos iniciales" })) {
        await user.click(elegibles()[0] as HTMLElement);
        await user.click(boton("Todos aquí"));
        await user.click(boton("Confirmar"));
      } else {
        await act(async () => {
          await new Promise((r) => setTimeout(r, 0));
        });
      }
    }
    await user.click(boton("Empezar"));
    expect(screen.getByText(/Ahora:/).textContent).toContain("Refuerzo");

    const enviar = vi.spyOn(sesion, "enviar");
    await user.click(elegibles()[0] as HTMLElement);
    await user.click(boton("Todos aquí"));
    await user.click(boton("Confirmar y atacar"));
    const tipos = enviar.mock.calls.map(([, a]) => a.type);
    expect(tipos.at(-1)).toBe("END_PHASE");
    expect(tipos.slice(0, -1).every((t) => t === "PLACE")).toBe(true);
    expect(tipos.length).toBeGreaterThanOrEqual(2);
  });
});
