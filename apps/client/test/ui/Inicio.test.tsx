import { beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../src/ui/ErrorBoundary";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../src/App";
import { guardarAsiento, leerAsiento } from "../../src/net/identidad";
import { useApp } from "../../src/estado/app";
import { crearSesionLocal, SesionLocal } from "../../src/sesion/local/SesionLocal";
import { hayPartidaGuardada, CLAVE_PARTIDA } from "../../src/almacen/almacen";
import { construirConfig } from "../../src/sesion/local/preparacion";

function guardarUnaPartida() {
  crearSesionLocal({
    mapa: "prueba",
    jugadores: [
      { id: "j1", nombre: "Ana", color: "red", bot: false },
      { id: "j2", nombre: "Luis", color: "blue", bot: true },
    ],
    config: construirConfig({
      mapa: "prueba",
      preset: "recommended",
      modo: { type: "world-conquest" },
      jugadores: 2,
    }),
    semilla: 5,
  });
}

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "inicio", sesion: null, partida: null });
});

describe("Inicio", () => {
  it("ofrece volver solo a las salas que siguen vivas y olvida las que ya no existen", async () => {
    for (const c of ["VVVAAA", "MMMAAA"]) guardarAsiento(c, { token: "t", nombre: "Ana" });
    const fetchFalso = vi.fn(async (url: string) =>
      String(url).includes("VVVAAA")
        ? new Response(
            JSON.stringify({
              roomId: "R1",
              fase: "en-curso",
              jugadores: 3,
              maxPlayers: 6,
              admiteEspectadores: true,
            }),
            { status: 200 },
          )
        : new Response("{}", { status: 404 }),
    );
    vi.stubGlobal("fetch", fetchFalso);
    try {
      render(<App />);
      expect(await screen.findByRole("button", { name: "Volver a la sala VVVAAA" })).toBeVisible();
      await vi.waitFor(() => expect(leerAsiento("MMMAAA")).toBeNull());
      expect(screen.queryByRole("button", { name: /MMMAAA/ })).toBeNull();
      expect(leerAsiento("VVVAAA")).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("SPEC-UX-001 §2: sin partida guardada no ofrece «Continuar»", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "Partida local" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Continuar/ })).toBeNull();
  });

  it("sin partida guardada, «Partida local» lleva a Preparar", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Partida local" }));
    expect(useApp.getState().pantalla).toBe("preparar");
    expect(screen.getByRole("heading", { name: "Preparar partida" })).toBeInTheDocument();
  });

  it("SPEC-UX-001 CA-7: con partida guardada, «Continuar» la recupera y abre la partida", async () => {
    guardarUnaPartida();
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Continuar partida" }));
    expect(useApp.getState().pantalla).toBe("partida");
    expect(useApp.getState().sesion).not.toBeNull();
    expect(screen.getByRole("group", { name: "Mapa" })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Pasos del turno" })).toBeInTheDocument();
    useApp.getState().irAInicio(); // detiene a los bots, si los hay
  });

  it("avisa antes de descartar la partida guardada y solo la descarta al confirmar", async () => {
    guardarUnaPartida();
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Partida local" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/se perderá/);
    expect(hayPartidaGuardada()).toBe(true);
    expect(useApp.getState().pantalla).toBe("inicio");

    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(hayPartidaGuardada()).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Partida local" }));
    await userEvent.click(screen.getByRole("button", { name: /Descartar y empezar/ }));
    expect(hayPartidaGuardada()).toBe(false);
    expect(useApp.getState().pantalla).toBe("preparar");
  });

  it("al avisar de que se descartará la partida, el foco pasa al aviso (botón Cancelar)", async () => {
    localStorage.setItem(CLAVE_PARTIDA, "{}");
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Partida local" }));
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  });

  it("un guardado de versión correcta pero contenido incoherente: avisa de que está dañado y permite descartarlo", async () => {
    const sesion = crearSesionLocal({
      mapa: "prueba",
      jugadores: [
        { id: "a", nombre: "Ana", color: "red", bot: false },
        { id: "b", nombre: "Bea", color: "blue", bot: true },
      ],
      config: construirConfig({
        mapa: "prueba",
        preset: "recommended",
        modo: { type: "world-conquest" },
        jugadores: 2,
      }),
      semilla: 3,
    });
    expect(sesion).toBeDefined();
    const g = JSON.parse(localStorage.getItem(CLAVE_PARTIDA) as string);
    // Forma válida (pasa la comprobación estructural), contenido incoherente: territorios sin datos.
    g.estado.territories = Object.fromEntries(
      Object.keys(g.estado.territories).map((t) => [t, null]),
    );
    localStorage.setItem(CLAVE_PARTIDA, JSON.stringify(g));
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Continuar partida" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/No se pudo recuperar/);
    expect(useApp.getState().pantalla).toBe("inicio");
  });

  it("ErrorBoundary: una pantalla que lanza un error ofrece volver al inicio", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
    function Rota(): never {
      throw new Error("falla de prueba");
    }
    useApp.setState({ pantalla: "inicio" });
    let volvio = false;
    render(
      <ErrorBoundary alVolver={() => (volvio = true)}>
        <Rota />
      </ErrorBoundary>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(/dejó de funcionar/);
    await userEvent.click(screen.getByRole("button", { name: "Volver al inicio" }));
    expect(volvio).toBe(true);
    consola.mockRestore();
  });

  it("un guardado dañado no se carga: avisa y permite descartarlo", async () => {
    localStorage.setItem(CLAVE_PARTIDA, "{no es json");
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Continuar partida" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/No se pudo recuperar/);
    expect(useApp.getState().pantalla).toBe("inicio");
    await userEvent.click(screen.getByRole("button", { name: /Descartar la partida guardada/ }));
    expect(hayPartidaGuardada()).toBe(false);
    expect(screen.queryByRole("button", { name: /Continuar/ })).toBeNull();
  });
});

describe("Inicio: continuar() con un estado que hace fallar a la sesión", () => {
  it("continuar() devuelve false (no lanza) si la sesión restaurada falla al mirarla", () => {
    guardarUnaPartida();
    const consola = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const vista = vi.spyOn(SesionLocal.prototype, "vista").mockImplementation(() => {
      throw new Error("estado incoherente");
    });
    expect(useApp.getState().continuar()).toBe(false);
    expect(useApp.getState().pantalla).toBe("inicio");
    vista.mockRestore();
    consola.mockRestore();
  });
});
