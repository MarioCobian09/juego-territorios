// En secreto, mover un ejército de un territorio a otro no cambia nada público ni las jugadas
// posibles: el cerrojo se suelta con el `ack` del `private`, no esperando un cambio.
import { describe, expect, it } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { ServidorFalso } from "./servidor-falso";

const tick = () => Promise.resolve();

const base: GameConfig = applyPreset(
  {
    preset: "official-2016",
    mapId: "prueba",
    maxPlayers: 3,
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
  "official-2016",
);
const config: GameConfig = {
  ...base,
  initialPlacement: "simultaneous",
  territoryDistribution: "random",
};

describe("cerrojo en la colocación secreta", () => {
  it("tras pasar un ejército de un territorio a otro se puede seguir jugando", async () => {
    const servidor = new ServidorFalso({ config, jugadores: 3, semilla: 4 });
    const sesion = new SesionRemota({ conectar: servidor.puente("j1") });
    const propios = Object.entries(servidor.state.territories)
      .filter(([, t]) => t.owner === "j1")
      .map(([id]) => id);
    const [a, b] = propios as [string, string];

    expect(sesion.enviar("j1", { type: "PLACE", territory: a, count: 1 })).toEqual({
      ok: true,
      eventos: [],
    });
    await tick();
    const mover = (de: string, hacia: string) => {
      const uno = sesion.enviar("j1", { type: "UNPLACE", territory: de, count: 1 });
      const dos = sesion.enviar("j1", { type: "PLACE", territory: hacia, count: 1 });
      return [uno, dos];
    };
    servidor.manual = true; // como en la red: las respuestas llegan después del lote
    mover(a, b);
    await tick();
    servidor.vaciar();
    const [siguiente] = mover(b, a);
    expect(siguiente).not.toHaveProperty("descartada");
    await tick();
    servidor.vaciar();
    expect(sesion.vista("j1").colocacion?.retirables?.[a]).toBe(1);
  });
});
