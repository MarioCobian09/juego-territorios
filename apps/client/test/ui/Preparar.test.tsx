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
/** Preparar va por etapas (Modo, Mapa, Jugadores, Preparación): avanza `n` etapas. */
async function avanzar(n: number) {
  for (let i = 0; i < n; i++)
    await userEvent.click(screen.getByRole("button", { name: "Siguiente" }));
}

describe("Preparar", () => {
  it("muestra los mapas con territorios y jugadores permitidos", async () => {
    render(<Preparar />);
    await avanzar(1);
    expect(screen.getByRole("radio", { name: /El Mundo Clásico/ })).toBeChecked();
    expect(screen.getByText(/43 territorios · 2 a 6 jugadores/)).toBeInTheDocument();
    expect(screen.getByText(/45 territorios/)).toBeInTheDocument();
  });

  it("SPEC-UX-001 §2: no permite repetir color (las flechas saltan los colores en uso)", async () => {
    render(<Preparar />);
    await avanzar(2);
    const color = (nombre: string) =>
      screen
        .getByRole("img", { name: new RegExp(`Color de ${nombre}:`) })
        .getAttribute("aria-label");
    expect(color("Jugador 1")).toBe("Color de Jugador 1: Azul");
    expect(color("Bot 1")).toBe("Color de Bot 1: Rojo");
    await userEvent.click(screen.getByRole("button", { name: "Color siguiente de Jugador 1" }));
    expect(color("Jugador 1")).toBe("Color de Jugador 1: Verde"); // salta Rojo, que usa el bot
    await userEvent.click(screen.getByRole("button", { name: "Color anterior de Bot 1" }));
    expect(color("Bot 1")).toBe("Color de Bot 1: Azul"); // el color que dejó libre el jugador 1
  });

  it("elegir un modo de 3 o más añade el bot que falta; sin él, «Empezar» se bloquea", async () => {
    render(<Preparar />);
    await userEvent.click(screen.getByRole("radio", { name: /Misiones secretas/ }));
    await avanzar(2);
    expect(screen.getAllByRole("button", { name: /^Quitar a/ })).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Quitar a Bot 2" }));
    await avanzar(1);
    expect(empezar()).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(/al menos 3 jugadores/);
  });

  it("todas las opciones a la vista; Rápida y Clásica solo las rellenan", async () => {
    render(<Preparar />);
    await userEvent.click(screen.getByRole("radio", { name: /Cuartel General/ }));
    await avanzar(3);
    const resumen = () => screen.getByRole("region", { name: "Así empezará" });
    expect(screen.getByRole("radio", { name: /Rápida/ })).toBeChecked();
    const de = (grupo: string, opcion: string) =>
      within(screen.getByRole("radiogroup", { name: grupo })).getByRole("radio", { name: opcion });
    expect(de("Territorios", "Al azar")).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "Clásica" }));
    expect(de("Territorios", "Cada quien elige")).toBeChecked();
    expect(de("Dados del defensor", "El defensor elige")).toBeChecked();
    await userEvent.click(screen.getByRole("radio", { name: "A la vez, en secreto" }));
    await userEvent.click(de("Capital", "Se elige sola"));
    // Ya no es ni Rápida ni Clásica: ningún atajo queda marcado.
    expect(screen.getByRole("radio", { name: "Clásica" })).not.toBeChecked();
    expect(resumen()).toHaveTextContent("La capital de cada quien se elige sola");
    expect(resumen()).toHaveTextContent("a la vez, en secreto");
    await userEvent.click(empezar());
    expect(useApp.getState().partida?.config).toMatchObject({
      hqChoice: "automatic",
      initialPlacement: "simultaneous",
      mode: { type: "headquarters" },
    });
  });

  it("deshabilita «Empezar» con nombres vacíos o repetidos y dice por qué", async () => {
    render(<Preparar />);
    await avanzar(2);
    await userEvent.click(screen.getByRole("button", { name: "Añadir jugador" }));
    const nombre2 = screen.getByRole("textbox", { name: /Nombre del jugador 2/ });
    await userEvent.clear(nombre2);
    expect(screen.getByRole("status")).toHaveTextContent(/necesitan un nombre/);
    await userEvent.type(nombre2, "jugador 1");
    expect(screen.getByRole("status")).toHaveTextContent(/mismo nombre/);
    await userEvent.clear(nombre2);
    await userEvent.type(nombre2, "Luis");
    await avanzar(1);
    expect(empezar()).toBeEnabled();
  });

  it("el límite de rondas pide un número válido", async () => {
    render(<Preparar />);
    await userEvent.click(screen.getByRole("radio", { name: /Límite de rondas/ }));
    const rondas = screen.getByRole("spinbutton", { name: /Número de rondas/ });
    await userEvent.clear(rondas);
    await userEvent.type(rondas, "0");
    expect(screen.getByRole("status")).toHaveTextContent(/límite de rondas/);
    await userEvent.clear(rondas);
    await userEvent.type(rondas, "15");
    await avanzar(3);
    expect(empezar()).toBeEnabled();
  });

  it("cambiar de mapa ajusta el número de jugadores y respeta el máximo", async () => {
    render(<Preparar />);
    await avanzar(2);
    for (let i = 0; i < 6; i++) {
      const añadir = screen.queryByRole("button", { name: "Añadir bot" });
      if (añadir) await userEvent.click(añadir);
    }
    // con el máximo (6) ya no queda ningún hueco libre
    expect(screen.queryByRole("button", { name: "Añadir jugador" })).toBeNull();
    expect(screen.getAllByRole("button", { name: /^Quitar a/ })).toHaveLength(6);
    await avanzar(1);
    expect(empezar()).toBeEnabled();
  });

  it("al empezar crea la sesión (sin temporizador) y navega a la partida", async () => {
    render(<Preparar />);
    await avanzar(3);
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
    await avanzar(2);
    // Por defecto: un jugador y un bot. Con tres, quitar al único jugador deja solo bots.
    await userEvent.click(screen.getByRole("button", { name: "Añadir bot" }));
    const hayAviso = () => screen.queryByText("Al menos un jugador debe ser humano.") !== null;
    expect(hayAviso()).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: "Quitar a Jugador 1" }));
    expect(hayAviso()).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Añadir jugador" }));
    expect(hayAviso()).toBe(false);
    await avanzar(1);
    expect(empezar()).toBeEnabled();
  });
});
