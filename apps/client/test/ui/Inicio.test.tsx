import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../src/App";
import { useApp } from "../../src/estado/app";
import { crearSesionLocal } from "../../src/sesion/local/SesionLocal";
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
  it("SPEC-UX-001 §2: sin partida guardada no ofrece «Continuar»", () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "Nueva partida" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Continuar/ })).toBeNull();
  });

  it("sin partida guardada, «Nueva partida» lleva a Preparar", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Nueva partida" }));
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
    await userEvent.click(screen.getByRole("button", { name: "Nueva partida" }));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/se perderá/);
    expect(hayPartidaGuardada()).toBe(true);
    expect(useApp.getState().pantalla).toBe("inicio");

    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(hayPartidaGuardada()).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Nueva partida" }));
    await userEvent.click(screen.getByRole("button", { name: /Descartar y empezar/ }));
    expect(hayPartidaGuardada()).toBe(false);
    expect(useApp.getState().pantalla).toBe("preparar");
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
