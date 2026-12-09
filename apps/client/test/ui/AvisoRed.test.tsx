import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { AvisoRed } from "../../src/ui/AvisoRed";
import { crearVista } from "../flujo/vistas";
import { ServidorFalso } from "../sesion/servidor-falso";
import type { Sesion } from "../../src/sesion/tipos";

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

function montar() {
  const servidor = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 5 });
  const sesion = new SesionRemota({ conectar: servidor.puente("j1") });
  return { servidor, sesion, cliente: servidor.clientes[0] as (typeof servidor.clientes)[number] };
}

describe("AvisoRed", () => {
  it("con una sesión sin red (local o falsa) no muestra nada", () => {
    const falsa = {
      suscribir: () => () => {},
      vista: () => crearVista({ territorios: {}, acciones: [] }),
    };
    const { container } = render(<AvisoRed sesion={falsa as unknown as Sesion} />);
    expect(container.textContent).toBe("");
    const nada = render(<AvisoRed sesion={null} />);
    expect(nada.container.textContent).toBe("");
  });

  it("conectada y sin errores: nada; reconectando: aviso; vuelve: se quita", () => {
    const { servidor, sesion, cliente } = montar();
    const { container } = render(<AvisoRed sesion={sesion} />);
    expect(container.textContent).toBe("");
    act(() => servidor.caer(cliente));
    expect(screen.getByText("Se perdió la conexión. Reconectando…")).toBeInTheDocument();
    act(() => servidor.volver(cliente));
    expect(container.textContent).toBe("");
  });

  it("un error del servidor se muestra aquí y «Entendido» lo quita", async () => {
    const user = userEvent.setup();
    const { servidor, sesion, cliente } = montar();
    render(<AvisoRed sesion={sesion} />);
    act(() => servidor.inyectarError(cliente, "NOT_YOUR_TURN", 4));
    expect(screen.getByRole("alert").textContent).toContain("No es tu turno.");
    await user.click(screen.getByRole("button", { name: "Entendido" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(sesion.ultimoError()).toBeNull();
  });

  it.each([
    [4003, "rechazada", "El servidor no pudo guardar tu entrada a la sala. Inténtalo de nuevo."],
    [
      4008,
      "limite",
      "Se cerró tu conexión por enviar demasiados mensajes seguidos. Vuelve a entrar.",
    ],
    [
      4009,
      "reemplazada",
      "Tu asiento se abrió en otro dispositivo o pestaña. Recarga la página para volver aquí.",
    ],
  ] as const)("el cierre %i se muestra como aviso claro", (codigo, causa, mensaje) => {
    const { sesion, cliente } = montar();
    render(<AvisoRed sesion={sesion} />);
    act(() => cliente.oyentes?.estado("caida", { causa, codigo, mensaje }));
    expect(screen.getByRole("alert").textContent).toContain(mensaje);
    expect(screen.getByRole("button", { name: "Volver al inicio" })).toBeInTheDocument();
  });
});
