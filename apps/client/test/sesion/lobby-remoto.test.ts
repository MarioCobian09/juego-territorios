// La sesión remota en el lobby (Fase 2, Tarea 8): sus jugadas no traen eventos de juego, así que
// el cerrojo se suelta cuando avanza `seq`; y el contador de eventos no repite tras un `sync`.
import { describe, expect, it } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { ServidorFalso } from "./servidor-falso";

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

function lobby() {
  const servidor = new ServidorFalso({
    config: CONFIG,
    jugadores: 3,
    semilla: 7,
    enLobby: true,
    nombres: ["Ana", "Beto", "Carla"],
  });
  const sesion = new SesionRemota({ conectar: servidor.puente("j2") });
  const cliente = servidor.clientes[0] as (typeof servidor.clientes)[number];
  return { servidor, sesion, cliente };
}

describe("SesionRemota en el lobby", () => {
  it("queda lista con el estado del lobby y mi asiento", () => {
    const { sesion } = lobby();
    expect(sesion.lista()).toBe(true);
    expect(sesion.yo()).toBe("j2");
    expect(sesion.vista("j2").publico.status).toBe("LOBBY");
  });

  it("una jugada del lobby suelta el cerrojo al llegar la siguiente seq: la segunda también sale", async () => {
    const { servidor, sesion, cliente } = lobby();
    expect(sesion.enviar("j2", { type: "SET_READY", ready: true })).toEqual({
      ok: true,
      eventos: [],
    });
    await Promise.resolve(); // otra tanda: es un segundo toque, no un lote
    expect(servidor.state.players["j2"]?.ready).toBe(true);
    expect(sesion.vista("j2").publico.players["j2"]?.ready).toBe(true);
    sesion.enviar("j2", { type: "SET_READY", ready: false });
    expect(cliente.enviados.filter((m) => m.type === "action")).toHaveLength(2);
    expect(servidor.state.players["j2"]?.ready).toBe(false);
    expect(sesion.ultimoError()).toBeNull();
  });

  it("COLOR_TAKEN se muestra como «Ese color ya está elegido.»", () => {
    const { servidor, sesion, cliente } = lobby();
    servidor.inyectarError(cliente, "COLOR_TAKEN", 1);
    expect(sesion.ultimoError()?.mensaje).toBe("Ese color ya está elegido.");
  });

  it("contadorEventos suma los eventos recibidos y un sync no lo baja ni lo sube", () => {
    const { servidor, sesion, cliente } = lobby();
    expect(sesion.contadorEventos()).toBe(0);
    servidor.inyectarEventos([
      { type: "CARD_AWARDED", player: "j1" },
      { type: "CARD_AWARDED", player: "j3" },
    ]);
    expect(sesion.contadorEventos()).toBe(2);
    expect(sesion.eventos()).toHaveLength(2);
    servidor.caer(cliente);
    servidor.volver(cliente);
    expect(sesion.eventos()).toHaveLength(2); // sin nada nuevo en el servidor, el registro se conserva…
    expect(sesion.contadorEventos()).toBe(2); // …pero lo ya contado no se vuelve a ver como nuevo
    servidor.inyectarEventos([{ type: "CARD_AWARDED", player: "j1" }]);
    expect(sesion.contadorEventos()).toBe(3);
  });
});
