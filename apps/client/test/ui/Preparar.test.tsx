import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Preparar } from "../../src/ui/Preparar";
import { useApp } from "../../src/estado/app";

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "preparar", sesion: null, partida: null });
});

const empezar = () => screen.getByRole("button", { name: "Empezar" });

describe("Preparar", () => {
  it("muestra los mapas con territorios y jugadores permitidos", () => {
    render(<Preparar />);
    expect(screen.getByRole("radio", { name: /El Mundo Clásico/ })).toBeChecked();
    expect(screen.getByText(/43 territorios · 2 a 6 jugadores/)).toBeInTheDocument();
    expect(screen.getByText(/45 territorios/)).toBeInTheDocument();
  });

  it("SPEC-UX-001 §2: no permite repetir color (las opciones en uso quedan deshabilitadas)", async () => {
    render(<Preparar />);
    const colorAna = screen.getByRole("combobox", { name: /Color de Jugador 1/ });
    const enUso = within(colorAna).getByRole("option", { name: /Bermellón/ });
    expect(enUso).toBeDisabled(); // el jugador 2 ya lo tiene
    await userEvent.selectOptions(colorAna, "green");
    // el color que dejó libre queda disponible para el otro
    const colorLuis = screen.getByRole("combobox", { name: /Color de Jugador 2/ });
    expect(within(colorLuis).getByRole("option", { name: /Azul/ })).toBeEnabled();
    expect(within(colorLuis).getByRole("option", { name: /Verde/ })).toBeDisabled();
    expect(empezar()).toBeEnabled();
  });

  it("SPEC-UX-001 §2: con 2 jugadores bloquea misiones y cuartel general y muestra el motivo", () => {
    render(<Preparar />);
    const misiones = screen.getByRole("radio", { name: /Misiones secretas/ });
    expect(misiones).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Cuartel General/ })).toBeDisabled();
    expect(misiones).toHaveAccessibleDescription(/al menos 3 jugadores/);
    expect(empezar()).toBeEnabled();
  });

  it("con 3 jugadores se habilitan los modos de 3 o más", async () => {
    render(<Preparar />);
    await userEvent.click(screen.getByRole("button", { name: "Añadir jugador" }));
    const misiones = screen.getByRole("radio", { name: /Misiones secretas/ });
    expect(misiones).toBeEnabled();
    await userEvent.click(misiones);
    expect(empezar()).toBeEnabled();
    // al quitar un jugador con misiones elegidas, «Empezar» se bloquea con el motivo
    await userEvent.click(screen.getByRole("button", { name: /Quitar a Jugador 3/ }));
    expect(empezar()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/al menos 3 jugadores/);
  });

  it("deshabilita «Empezar» con nombres vacíos o repetidos y dice por qué", async () => {
    render(<Preparar />);
    const nombre2 = screen.getByRole("textbox", { name: /Nombre del jugador 2/ });
    await userEvent.clear(nombre2);
    expect(empezar()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/necesitan un nombre/);
    await userEvent.type(nombre2, "jugador 1");
    expect(empezar()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/mismo nombre/);
    await userEvent.clear(nombre2);
    await userEvent.type(nombre2, "Luis");
    expect(empezar()).toBeEnabled();
  });

  it("el límite de rondas pide un número válido", async () => {
    render(<Preparar />);
    await userEvent.click(screen.getByRole("radio", { name: /Límite de rondas/ }));
    const rondas = screen.getByRole("spinbutton", { name: /Número de rondas/ });
    await userEvent.clear(rondas);
    await userEvent.type(rondas, "0");
    expect(empezar()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/límite de rondas/);
    await userEvent.clear(rondas);
    await userEvent.type(rondas, "15");
    expect(empezar()).toBeEnabled();
  });

  it("cambiar de mapa ajusta el número de jugadores y respeta el máximo", async () => {
    render(<Preparar />);
    for (let i = 0; i < 6; i++) {
      const añadir = screen.getByRole("button", { name: "Añadir jugador" });
      if (!(añadir as HTMLButtonElement).disabled) await userEvent.click(añadir);
    }
    expect(screen.getByRole("button", { name: "Añadir jugador" })).toBeDisabled();
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
    expect(empezar()).toBeEnabled();
  });

  it("al empezar crea la sesión (sin temporizador) y navega a la partida", async () => {
    render(<Preparar />);
    await userEvent.click(empezar());
    const s = useApp.getState();
    expect(s.pantalla).toBe("partida");
    expect(s.sesion).not.toBeNull();
    expect(s.partida?.jugadores.map((j) => j.id)).toEqual(["j1", "j2"]);
    expect(s.partida?.jugadores.map((j) => j.bot)).toEqual([false, true]);
    expect(s.partida?.config.turnTimerSeconds).toBeNull();
    expect(s.partida?.config.mapId).toBe("clasico");
    expect(s.sesion?.quienDecide().length).toBeGreaterThan(0);
  });
});

describe("Preparar: al menos un humano", () => {
  it("SPEC-UX-001 §2: con todos los jugadores como bot, «Empezar» se bloquea y dice por qué", async () => {
    render(<Preparar />);
    // Por defecto: el jugador 1 es humano y el resto, bots.
    expect(empezar()).toBeEnabled();
    await userEvent.click(screen.getByRole("checkbox", { name: /Bot \(Jugador 1\)/ }));
    expect(empezar()).toBeDisabled();
    expect(screen.getByText("Al menos un jugador debe ser humano.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("checkbox", { name: /Bot \(Jugador 2\)/ })); // el 2 pasa a humano
    expect(empezar()).toBeEnabled();
    await userEvent.click(screen.getByRole("checkbox", { name: /Bot \(Jugador 2\)/ }));
    expect(empezar()).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: /Bot \(Jugador 1\)/ }));
    expect(empezar()).toBeEnabled();
  });
});
