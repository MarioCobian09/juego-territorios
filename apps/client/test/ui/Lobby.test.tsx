// Lobby de la sala en línea (SPEC-UX-001 §8.1 y CA-8) con `SesionRemota` sobre el servidor falso.
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig, GameState } from "@territorios/shared";
import { useApp } from "../../src/estado/app";
import { guardarAsiento, leerAsiento } from "../../src/net/identidad";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { Lobby } from "../../src/ui/Lobby";
import { BarraSuperior } from "../../src/ui/BarraSuperior";
import { ServidorFalso } from "../sesion/servidor-falso";

const CONFIG: GameConfig = applyPreset(
  {
    preset: "recommended",
    mapId: "clasico",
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

/** Un lobby con `n` jugadores (Ana es la anfitriona) y la pantalla montada como `yo`. */
function montar(n: number, yo: string | null, config: GameConfig = CONFIG) {
  const servidor = new ServidorFalso({
    config,
    jugadores: n,
    semilla: 3,
    enLobby: true,
    nombres: ["Ana", "Beto", "Carla", "Dora", "Eva", "Fátima"],
  });
  const sesion = new SesionRemota({ conectar: servidor.puente(yo) });
  useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Ana", sesion });
  const vista = render(<Lobby />);
  /** Otro dispositivo (otro jugador) conectado a la misma sala. */
  const otro = (id: string) => new SesionRemota({ conectar: servidor.puente(id) });
  return { servidor, sesion, otro, ...vista };
}

const boton = (nombre: string | RegExp) => screen.getByRole("button", { name: nombre });

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useApp.setState({ pantalla: "inicio", sesion: null, partida: null, sala: null });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Lobby: asientos", () => {
  it("lista los asientos en orden con color, «Anfitrión», «Tú», «Bot» y listo / no listo", async () => {
    const { servidor } = montar(3, "j2");
    const user = userEvent.setup();
    await user.click(boton("Listo"));
    const filas = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(filas).toHaveLength(3);
    expect(filas[0]).toHaveTextContent("Ana");
    expect(
      within(filas[0] as HTMLElement).getByRole("img", { name: "Color de Ana: Azul" }),
    ).toBeInTheDocument(); // el primer color
    expect(filas[0]).toHaveTextContent("Anfitrión");
    expect(filas[1]).toHaveTextContent("Beto");
    expect(filas[1]).toHaveTextContent("Tú");
    expect(filas[1]).toHaveTextContent("Listo");
    expect(filas[2]).toHaveTextContent("Carla");
    expect(filas[2]).toHaveTextContent("No está listo");
    expect(servidor.state.players["j2"]?.ready).toBe(true);
  });

  it("muestra la conexión con texto, no solo con color", () => {
    const { servidor } = montar(3, "j1");
    act(() =>
      servidor.mutarPublico((s) => ({
        ...s,
        players: {
          ...s.players,
          j2: { ...(s.players["j2"] as GameState["players"][string]), connection: "reconnecting" },
          j3: { ...(s.players["j3"] as GameState["players"][string]), connection: "away" },
        },
      })),
    );
    const filas = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(filas[0]).not.toHaveTextContent(/Reconectando|Ausente/);
    expect(filas[1]).toHaveTextContent("Reconectando…");
    expect(filas[2]).toHaveTextContent("Ausente");
  });

  it("cuenta los espectadores", () => {
    const { servidor } = montar(2, "j1");
    expect(screen.queryByText(/Espectadores:/)).toBeNull();
    act(() => servidor.mutarPublico((s) => ({ ...s, spectators: 2 })));
    expect(screen.getByText("Espectadores: 2")).toBeInTheDocument();
  });

  it("un jugador cambia su color con las flechas y se salta los que usan otros", async () => {
    const { servidor } = montar(3, "j2");
    const antes = servidor.state.players["j2"]?.color;
    await userEvent.click(screen.getByRole("button", { name: "Color siguiente de tu jugador" }));
    const despues = servidor.state.players["j2"]?.color;
    expect(despues).not.toBe(antes);
    const otros = ["j1", "j3"].map((id) => servidor.state.players[id]?.color);
    expect(otros).not.toContain(despues);
  });

  it("«Listo» y «No estoy listo» se alternan", async () => {
    const { servidor } = montar(2, "j2");
    const user = userEvent.setup();
    await user.click(boton("Listo"));
    expect(servidor.state.players["j2"]?.ready).toBe(true);
    await user.click(boton("No estoy listo"));
    expect(servidor.state.players["j2"]?.ready).toBe(false);
    expect(boton("Listo")).toBeInTheDocument();
  });
});

describe("Lobby: anfitrión y no anfitrión", () => {
  it("un no anfitrión no tiene controles de configuración, ni bots, ni Quitar, ni Empezar", () => {
    montar(3, "j2");
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.queryByRole("spinbutton")).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Máximo de jugadores" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Tiempo por turno" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Añadir bot" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Quitar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    // …pero sí ve la configuración en lectura.
    const lectura = screen.getByRole("region", { name: "Configuración de la partida" });
    expect(lectura).toHaveTextContent("Conquista del mundo");
    expect(lectura).toHaveTextContent("Recomendado");
    expect(lectura).toHaveTextContent("Sin límite");
    expect(screen.getByText("Esperando a que Ana empiece la partida.")).toBeInTheDocument();
  });

  it("el anfitrión sí ve la configuración editable, Añadir bot, Quitar y Empezar", () => {
    montar(3, "j1");
    expect(screen.getAllByRole("radio").length).toBeGreaterThan(0);
    expect(screen.getByRole("combobox", { name: "Máximo de jugadores" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Añadir bot" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Quitar a Beto" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Quitar a Ana" })).toBeNull(); // no puede quitarse
    expect(boton("Empezar")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Listo" })).toBeNull(); // no lo necesita
  });

  it("«Empezar» se habilita solo con todos listos y dice el motivo mientras tanto", async () => {
    const { servidor, otro } = montar(3, "j1");
    const empezar = boton("Empezar");
    expect(empezar).toBeDisabled();
    expect(empezar).toHaveAccessibleDescription("Faltan por marcarse listos: Beto y Carla");
    const beto = otro("j2");
    act(() => void beto.enviar("j2", { type: "SET_READY", ready: true }));
    expect(empezar).toBeDisabled();
    expect(empezar).toHaveAccessibleDescription("Falta que Carla esté lista");
    const carla = otro("j3");
    act(() => void carla.enviar("j3", { type: "SET_READY", ready: true }));
    expect(empezar).toBeEnabled();
    expect(empezar).toHaveAccessibleDescription("");
    await userEvent.click(empezar);
    expect(servidor.state.status).not.toBe("LOBBY");
    // la sala ya no está en el lobby: se pasa a la partida, con mi asiento
    expect(useApp.getState().pantalla).toBe("partida");
    expect(useApp.getState().partida?.local).toBe("j1");
  });

  it("con un solo jugador dice «Mínimo 2 jugadores»", () => {
    montar(1, "j1");
    expect(boton("Empezar")).toBeDisabled();
    expect(boton("Empezar")).toHaveAccessibleDescription("Mínimo 2 jugadores");
  });

  it("con 2 jugadores, misiones y cuartel quedan deshabilitados con el motivo de la validación", () => {
    montar(2, "j1");
    const misiones = screen.getByRole("radio", { name: /Misiones secretas/ });
    expect(misiones).toBeDisabled();
    expect(misiones).toHaveAccessibleDescription(
      "El modo «Misiones secretas» necesita al menos 3 jugadores.",
    );
    expect(screen.getByRole("radio", { name: /Cuartel General/ })).toBeDisabled();
  });

  it("un cambio de configuración llega al servidor y quita el «listo» a todos", async () => {
    const { servidor, otro } = montar(3, "j1");
    const beto = otro("j2");
    act(() => void beto.enviar("j2", { type: "SET_READY", ready: true }));
    expect(servidor.state.players["j2"]?.ready).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: /Misiones secretas/ }));
    expect(servidor.state.config.mode).toEqual({ type: "secret-missions" });
    expect(servidor.state.players["j2"]?.ready).toBe(false);
    // y la pantalla refleja lo que dice el servidor
    expect(screen.getByRole("radio", { name: /Misiones secretas/ })).toBeChecked();
  });

  it("el tiempo por turno y los espectadores se cambian desde la sala", async () => {
    const { servidor } = montar(2, "j1");
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole("combobox", { name: "Tiempo por turno" }), "60");
    expect(servidor.state.config.turnTimerSeconds).toBe(60);
    await user.click(screen.getByRole("checkbox", { name: "Permitir espectadores" }));
    expect(servidor.state.config.allowSpectators).toBe(false);
  });

  it("«Añadir bot» agrega un bot con etiqueta «Bot» y «Quitar» lo saca; con la sala llena no se ofrece", async () => {
    const { servidor } = montar(2, "j1", { ...CONFIG, maxPlayers: 3 });
    const user = userEvent.setup();
    await user.click(boton("Añadir bot"));
    const filas = within(screen.getByRole("list", { name: "Jugadores" })).getAllByRole("listitem");
    expect(filas).toHaveLength(3);
    expect(filas[2]).toHaveTextContent("Bot");
    expect(servidor.state.players["j3"]?.isBot).toBe(true);
    expect(screen.queryByRole("button", { name: "Añadir bot" })).toBeNull();
    await user.click(within(filas[2] as HTMLElement).getByRole("button", { name: /Quitar/ }));
    expect(servidor.state.players["j3"]).toBeUndefined();
    expect(boton("Añadir bot")).toBeEnabled();
  });

  it("«Quitar» expulsa a un humano", async () => {
    const { servidor } = montar(3, "j1");
    await userEvent.click(boton("Quitar a Beto"));
    expect(servidor.state.players["j2"]).toBeUndefined();
  });
});

describe("Lobby: invitación", () => {
  it("muestra el código; si no se puede copiar, deja el enlace a la vista", async () => {
    montar(2, "j1");
    expect(screen.getByRole("heading", { name: "Sala ABC234" })).toBeInTheDocument();
    vi.stubGlobal("navigator", {});
    await userEvent.click(boton("Copiar enlace"));
    expect(screen.getByRole("textbox", { name: "Enlace de invitación" })).toHaveValue(
      `${window.location.origin}${window.location.pathname}?sala=ABC234`,
    );
  });

  it("«Copiar enlace» copia el enlace y avisa", async () => {
    const escribir = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText: escribir } });
    montar(2, "j1");
    await userEvent.click(boton("Copiar enlace"));
    expect(escribir).toHaveBeenCalledWith(
      `${window.location.origin}${window.location.pathname}?sala=ABC234`,
    );
    expect(await screen.findByText("Enlace copiado")).toBeInTheDocument();
  });

  it("si no se puede copiar, lo dice y deja el enlace a la vista", async () => {
    vi.stubGlobal("navigator", {
      clipboard: {
        writeText: async () => {
          throw new Error("denegado");
        },
      },
    });
    montar(2, "j1");
    await userEvent.click(boton("Copiar enlace"));
    expect(
      await screen.findByText("No se pudo copiar: selecciona el enlace y cópialo a mano."),
    ).toBeInTheDocument();
  });

  it("«Compartir» solo existe si el navegador sabe compartir", async () => {
    montar(2, "j1");
    expect(screen.queryByRole("button", { name: "Compartir" })).toBeNull();
    useApp.setState({ pantalla: "inicio", sesion: null, sala: null });
    document.body.innerHTML = "";
    const compartir = vi.fn(async () => {});
    vi.stubGlobal("navigator", { share: compartir });
    montar(2, "j1");
    await userEvent.click(boton("Compartir"));
    expect(compartir).toHaveBeenCalledWith({
      title: "Bastión",
      text: "Únete a mi sala de Bastión (código ABC234):",
      url: `${window.location.origin}${window.location.pathname}?sala=ABC234`,
    });
  });
});

describe("Lobby: conexión, salida y revancha", () => {
  it("mientras no hay estado del servidor dice que conecta", () => {
    const sesion = new SesionRemota({ conectar: () => ({ enviar() {}, cerrar() {} }) });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Ana", sesion });
    render(<Lobby />);
    expect(screen.getByRole("status")).toHaveTextContent("Conectando con la sala…");
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
  });

  it("«Salir» libera el asiento (borra el token), cierra la sesión y vuelve a Inicio", async () => {
    guardarAsiento("ABC234", { token: "t", nombre: "Ana" });
    const { sesion } = montar(2, "j2");
    const cerrar = vi.spyOn(sesion, "cerrar");
    render(<BarraSuperior pantalla="sala" />);
    await userEvent.click(boton("Salir de la sala"));
    expect(cerrar).toHaveBeenCalled();
    expect(leerAsiento("ABC234")).toBeNull();
    expect(useApp.getState().pantalla).toBe("inicio");
  });

  it("un espectador ve el lobby sin controles de jugador", () => {
    montar(2, null);
    expect(screen.getByText("Estás mirando como espectador.")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Tu color" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Listo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Empezar" })).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("en una revancha, la sala nueva toma la configuración y los bots del grupo anterior", () => {
    const servidor = new ServidorFalso({
      config: CONFIG,
      jugadores: 1,
      semilla: 1,
      enLobby: true,
      nombres: ["Ana"],
    });
    const sesion = new SesionRemota({ conectar: servidor.puente("j1") });
    const previa: GameConfig = {
      ...CONFIG,
      mapId: "mundo",
      maxPlayers: 4,
      mode: { type: "turn-limit", rounds: 12 },
    };
    useApp
      .getState()
      .usarSalaEnLinea("K7M9PQ", { nombre: "Ana", sesion, revancha: { config: previa, bots: 2 } });
    render(<Lobby />);
    expect(servidor.state.config.mapId).toBe("mundo");
    expect(servidor.state.config.maxPlayers).toBe(4);
    expect(servidor.state.config.mode).toEqual({ type: "turn-limit", rounds: 12 });
    expect(Object.values(servidor.state.players).filter((p) => p.isBot)).toHaveLength(2);
    expect(useApp.getState().sala?.revancha).toBeNull(); // se aplica una sola vez
  });
});
