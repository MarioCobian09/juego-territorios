// Chat de la sala: escribir, ver quién habla, mensajes sin leer y globo.
import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { applyPreset } from "@territorios/shared";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { Chat, useChatNuevo } from "../../src/ui/Chat";
import { ServidorFalso } from "../sesion/servidor-falso";

function sala() {
  const s = new ServidorFalso({
    config: applyPreset(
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
    ),
    jugadores: 2,
    semilla: 2,
    nombres: ["Ana", "Beto"],
  });
  const ana = new SesionRemota({ conectar: s.puente("j1") });
  const beto = new SesionRemota({ conectar: s.puente("j2") });
  return { s, ana, beto };
}

describe("Chat", () => {
  it("lo que escribe uno lo ve el otro con su nombre, y el campo se vacía", async () => {
    const { ana, beto } = sala();
    const { rerender } = render(<Chat sesion={ana} jugadores={ana.vista("j1").publico.players} />);
    const campo = screen.getByRole("textbox", { name: "Escribe un mensaje" });
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    await userEvent.type(campo, "  hola <b>{Enter}");
    expect(campo).toHaveValue("");
    expect(beto.chat()).toMatchObject([{ player: "j1", nombre: "Ana", texto: "hola <b>" }]);
    rerender(<Chat sesion={ana} jugadores={ana.vista("j1").publico.players} />);
    expect(screen.getByText("hola <b>")).toBeInTheDocument(); // texto, nunca HTML
  });

  it("cuenta los mensajes sin leer de los demás y los da por leídos al abrir", () => {
    const { s, ana } = sala();
    const { result, rerender } = renderHook(({ abierto }) => useChatNuevo(ana, abierto), {
      initialProps: { abierto: false },
    });
    expect(result.current).toEqual({ sinLeer: 0, globo: null });
    act(() => s.chat("¿listos?", "j2", "Beto"));
    rerender({ abierto: false });
    expect(result.current.sinLeer).toBe(1);
    expect(result.current.globo?.texto).toBe("¿listos?");
    act(() => s.chat("yo sí", "j1", "Ana"));
    rerender({ abierto: false });
    expect(result.current).toEqual({ sinLeer: 1, globo: null }); // lo propio no avisa
    rerender({ abierto: true });
    expect(result.current).toEqual({ sinLeer: 0, globo: null });
  });
});
