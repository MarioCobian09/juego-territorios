// Retirar ejércitos ya enviados en la colocación inicial por turnos, con el motor de verdad detrás.
import { describe, expect, it } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { alinear, colocadoEn, pasoActual } from "../../src/flujo/paso";
import { reducirUI } from "../../src/flujo/reductor";
import { crearEstadoUI } from "../../src/flujo/tipos";
import type { EventoUI } from "../../src/flujo/tipos";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { ServidorFalso } from "../sesion/servidor-falso";

const BASE: GameConfig = {
  preset: "recommended",
  mapId: "prueba",
  maxPlayers: 6,
  mode: { type: "world-conquest" },
  territoryDistribution: "random",
  initialPlacement: "one-by-one",
  defenderDice: "auto-max",
  turnTimerSeconds: null,
  allowAutoAttack: true,
  showOdds: true,
  allowSpectators: true,
  fogOfWar: false,
};
const CONFIG: GameConfig = {
  ...applyPreset(BASE, "recommended"),
  initialPlacement: "one-by-one",
};

function montar(jugadores: 2 | 3) {
  const servidor = new ServidorFalso({ config: CONFIG, jugadores, semilla: 21 });
  const yo = servidor.state.currentPlayer as string;
  const sesion = new SesionRemota({ conectar: servidor.puente(yo) });
  let ui = crearEstadoUI();
  const vista = () => sesion.vista(yo);
  const hacer = async (e: EventoUI) => {
    const r = reducirUI(ui, e, vista());
    ui = r.ui;
    for (const a of r.enviar) expect(sesion.enviar(yo, a)).toEqual({ ok: true, eventos: [] });
    await Promise.resolve();
    return r.enviar;
  };
  const paso = () => pasoActual(vista(), alinear(ui, vista()));
  const de = (dueno: string) =>
    Object.keys(vista().publico.territories).filter(
      (t) => vista().publico.territories[t]?.owner === dueno,
    );
  const puestos = (t: string) => colocadoEn(vista(), alinear(ui, vista()), t);
  return { servidor, yo, hacer, paso, de, puestos, ui: () => alinear(ui, vista()) };
}

describe("colocación inicial por turnos: corregir lo ya enviado", () => {
  it("lo enviado se retira con «−» y vuelve a quedar por colocar", async () => {
    const m = montar(3);
    const [a, b] = m.de(m.yo) as [string, string];
    const total = (m.paso() as { faltan: number }).faltan;
    await m.hacer({ tipo: "sumar", id: a });
    await m.hacer({ tipo: "sumar", id: a });
    await m.hacer({ tipo: "volcar" });
    expect(m.servidor.state.territories[a]?.armies).toBe(3);
    expect(m.ui().pendientes).toEqual({}); // ya aplicado: no se suma dos veces
    expect(m.puestos(a)).toBe(2);

    await m.hacer({ tipo: "restar", id: a });
    expect(m.paso()).toMatchObject({ faltan: total - 1 });
    expect(await m.hacer({ tipo: "volcar" })).toEqual([
      { type: "UNPLACE", territory: a, count: 1 },
    ]);
    expect(m.servidor.state.territories[a]?.armies).toBe(2);
    await m.hacer({ tipo: "sumar", id: b });
    await m.hacer({ tipo: "volcar" });
    expect(m.servidor.state.territories[b]?.armies).toBe(2);
    // No se puede retirar más de lo colocado.
    await m.hacer({ tipo: "restar", id: a });
    await m.hacer({ tipo: "restar", id: a });
    expect(m.puestos(a)).toBe(0);
  });

  it("colocarlo todo no termina el turno hasta «Finalizar»; «Deshacer» alcanza a lo enviado", async () => {
    const m = montar(3);
    const [a] = m.de(m.yo) as [string];
    await m.hacer({ tipo: "todosAqui", id: a });
    await m.hacer({ tipo: "volcar" });
    expect(m.paso()).toMatchObject({ tipo: "colocar-inicial", faltan: 0 });
    expect(m.servidor.state.currentPlayer).toBe(m.yo);
    expect(await m.hacer({ tipo: "volcar" })).toEqual([]); // el último espera

    await m.hacer({ tipo: "deshacer" });
    await m.hacer({ tipo: "volcar" });
    expect(m.servidor.state.territories[a]?.armies).toBe(1);
    await m.hacer({ tipo: "todosAqui", id: a });
    await m.hacer({ tipo: "volcar" });
    await m.hacer({ tipo: "confirmar" });
    expect(m.servidor.state.currentPlayer).not.toBe(m.yo);
  });

  it("2 jugadores: al poner el último propio se suelta la selección; los neutrales también se retiran", async () => {
    const m = montar(2);
    const [a] = m.de(m.yo) as [string];
    const [n] = m.de("neutral") as [string];
    await m.hacer({ tipo: "tocarTerritorio", id: a });
    await m.hacer({ tipo: "todosAqui", id: a });
    expect(m.ui().seleccion).toBeNull();
    await m.hacer({ tipo: "volcar" });
    await m.hacer({ tipo: "sumar", id: n });
    await m.hacer({ tipo: "volcar" });
    expect(m.servidor.state.territories[n]?.armies).toBe(2);
    await m.hacer({ tipo: "restar", id: n });
    await m.hacer({ tipo: "volcar" });
    expect(m.servidor.state.territories[n]?.armies).toBe(1);
    // Un propio ya enviado se puede volver a tocar para quitarlo aunque toquen los neutrales.
    await m.hacer({ tipo: "tocarTerritorio", id: a });
    expect(m.ui().seleccion).toBe(a);
  });
});
