// Ronda de arreglo de la Tarea 8: dobles toques, guard de anfitrión, asiento al terminar,
// avisos de Unirse y texto de la misión en la preparación.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { App } from "../../src/App";
import { dependencias, useApp } from "../../src/estado/app";
import { guardarAsiento, leerAsiento } from "../../src/net/identidad";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { PanelMision } from "../../src/ui/partida/PanelMision";
import { crearVista } from "../flujo/vistas";
import { ServidorFalso } from "../sesion/servidor-falso";

const CONFIG: GameConfig = applyPreset(
  {
    preset: "recommended",
    mapId: "prueba",
    maxPlayers: 6,
    mode: { type: "world-conquest" },
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "recommended",
);

const lento = <T,>(valor: T, ms = 30) => new Promise<T>((r) => setTimeout(() => r(valor), ms));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useApp.setState({
    pantalla: "inicio",
    sesion: null,
    partida: null,
    sala: null,
    codigoInicial: "",
    avisoUnirse: "",
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("dobles toques: un solo envío", () => {
  it("dos toques en «Crear sala» crean una sola sala", async () => {
    const f = vi.fn(async () =>
      lento(new Response(JSON.stringify({ codigo: "K7M9PQ" }), { status: 201 })),
    );
    vi.stubGlobal("fetch", f);
    const sesion = new SesionRemota({ conectar: () => ({ enviar() {}, cerrar() {} }) });
    vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesion);
    useApp.getState().irAEnLinea();
    render(<App />);
    await userEvent.type(screen.getByRole("textbox", { name: "Tu apodo" }), "Ana");
    await userEvent.dblClick(screen.getByRole("button", { name: "Crear sala" }));
    await screen.findByRole("heading", { name: "Sala K7M9PQ" });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("dos toques en «Unirse» consultan la sala una sola vez", async () => {
    const f = vi.fn(async () =>
      lento(
        new Response(
          JSON.stringify({
            roomId: "r",
            fase: "lobby",
            jugadores: 1,
            maxPlayers: 6,
            admiteEspectadores: true,
          }),
          { status: 200 },
        ),
      ),
    );
    vi.stubGlobal("fetch", f);
    const crear = vi
      .spyOn(dependencias, "crearSesionRemota")
      .mockReturnValue(new SesionRemota({ conectar: () => ({ enviar() {}, cerrar() {} }) }));
    useApp.getState().irAUnirse("ABC234");
    render(<App />);
    await userEvent.type(screen.getByRole("textbox", { name: "Tu apodo" }), "Beto");
    await userEvent.dblClick(screen.getByRole("button", { name: "Unirse" }));
    await screen.findByRole("heading", { name: "Sala ABC234" });
    expect(f).toHaveBeenCalledTimes(1);
    expect(crear).toHaveBeenCalledTimes(1);
  });

  it("dos toques en «Revancha» piden una sola sala nueva", async () => {
    const s = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 2 });
    const sesion = new SesionRemota({ conectar: s.puente("j1") });
    s.mutarPublico((st) => ({ ...st, status: "GAME_OVER" }));
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Ana", sesion });
    useApp.getState().entrarAPartidaEnLinea();
    const revancha = vi.fn(async () => lento(null));
    useApp.setState({ revanchaEnLinea: revancha });
    render(<App />);
    await userEvent.dblClick(screen.getByRole("button", { name: "Revancha" }));
    expect(revancha).toHaveBeenCalledTimes(1);
  });
});

describe("guard de anfitrión en la sesión", () => {
  it("un no anfitrión que envía START_GAME o UPDATE_CONFIG no cambia nada ni envía al servidor", () => {
    const s = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 4, enLobby: true });
    const sesion = new SesionRemota({ conectar: s.puente("j2") });
    const cliente = s.clientes[0] as (typeof s.clientes)[number];
    const antes = structuredClone(s.state.config);
    for (const accion of [
      { type: "START_GAME" },
      { type: "UPDATE_CONFIG", config: { maxPlayers: 4 } },
      { type: "ADD_BOT" },
      { type: "REMOVE_PLAYER", player: "j3" },
    ] as const) {
      expect(sesion.enviar("j2", accion)).toEqual({ ok: false, error: "NOT_HOST" });
    }
    expect(cliente.enviados).toEqual([]);
    expect(s.state.config).toEqual(antes);
    expect(s.state.status).toBe("LOBBY");
    expect(Object.keys(s.state.players)).toHaveLength(3);
  });

  it("el anfitrión sí puede", () => {
    const s = new ServidorFalso({ config: CONFIG, jugadores: 2, semilla: 4, enLobby: true });
    const sesion = new SesionRemota({ conectar: s.puente("j1") });
    expect(sesion.enviar("j1", { type: "ADD_BOT" }).ok).toBe(true);
    expect(Object.keys(s.state.players)).toHaveLength(3);
  });
});

describe("asiento al terminar la partida", () => {
  it("al entrar a Resultados (GAME_OVER) se borra el asiento guardado de la sala", () => {
    const s = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 2 });
    const sesion = new SesionRemota({ conectar: s.puente("j2") });
    s.mutarPublico((st) => ({ ...st, status: "GAME_OVER" }));
    guardarAsiento("ABC234", { token: "t", nombre: "Beto" });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion, reentrada: true });
    useApp.getState().entrarAPartidaEnLinea();
    expect(useApp.getState().pantalla).toBe("resultados");
    expect(leerAsiento("ABC234")).toBeNull();
  });

  it("también cuando se llega por irAResultados desde la partida", () => {
    const s = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 2 });
    const sesion = new SesionRemota({ conectar: s.puente("j2") });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion });
    useApp.getState().entrarAPartidaEnLinea();
    guardarAsiento("ABC234", { token: "t", nombre: "Beto" });
    useApp.getState().irAResultados();
    expect(leerAsiento("ABC234")).toBeNull();
  });

  it("reentrar a una sala terminada muestra «La partida ya terminó.» con «Volver al inicio»", async () => {
    guardarAsiento("ABC234", { token: "t", nombre: "Beto" });
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              roomId: "",
              fase: "terminada",
              jugadores: 3,
              maxPlayers: 6,
              admiteEspectadores: true,
            }),
            { status: 200 },
          ),
      ),
    );
    window.history.replaceState(null, "", "/?sala=ABC234");
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("La partida ya terminó.");
    expect(screen.getAllByRole("button", { name: "Volver al inicio" }).length).toBeGreaterThan(0);
  });
});

describe("Unirse: avisos", () => {
  it("un ?sala= mal formado abre Unirse con un aviso", () => {
    window.history.replaceState(null, "", "/?sala=XY");
    render(<App />);
    expect(screen.getByRole("heading", { name: "Unirse a una sala" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "El enlace de la sala no es válido: el código debe tener 6 caracteres. Escríbelo abajo.",
    );
  });

  it("si la partida empezó y no hay espectadores permitidos, lo dice y no ofrece mirar", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              roomId: "r",
              fase: "en-curso",
              jugadores: 3,
              maxPlayers: 6,
              admiteEspectadores: false,
            }),
            { status: 200 },
          ),
      ),
    );
    useApp.getState().irAUnirse("ABC234");
    render(<App />);
    await userEvent.type(screen.getByRole("textbox", { name: "Tu apodo" }), "Beto");
    await userEvent.click(screen.getByRole("button", { name: "Unirse" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La partida ya empezó y no admite espectadores",
    );
    expect(screen.queryByRole("button", { name: "Mirar como espectador" })).toBeNull();
  });
});

describe("Misión en la preparación", () => {
  it("con misiones secretas y aún sin misión repartida, avisa cuándo llegará", () => {
    const v = crearVista({ territorios: {}, acciones: [] });
    v.publico.config.mode = { type: "secret-missions" };
    render(<PanelMision vista={v} nombres={{ territorio: (x) => x, continente: (x) => x }} />);
    expect(
      screen.getByText("Tu misión se te dará al empezar el primer turno."),
    ).toBeInTheDocument();
  });

  it("en otro modo dice que no hay misiones", () => {
    const v = crearVista({ territorios: {}, acciones: [] });
    v.publico.config.mode = { type: "world-conquest" };
    render(<PanelMision vista={v} nombres={{ territorio: (x) => x, continente: (x) => x }} />);
    expect(screen.getByText("Este modo de juego no usa misiones secretas.")).toBeInTheDocument();
  });
});
