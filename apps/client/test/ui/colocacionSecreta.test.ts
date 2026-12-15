import { describe, expect, it } from "vitest";
import { crearEstadoUI } from "../../src/flujo/tipos";
import { contextoDe, pasoActual } from "../../src/flujo/paso";
import { reducirUI } from "../../src/flujo/reductor";
import { resaltados } from "../../src/flujo/resaltados";
import { construirConfig } from "../../src/sesion/local/preparacion";
import { crearSesionLocal } from "../../src/sesion/local/SesionLocal";
import { estadoMapa } from "../../src/ui/partida/estadoMapa";

/** Tres humanos colocando a la vez, en secreto. */
function partida() {
  const s = crearSesionLocal({
    mapa: "mundo",
    jugadores: (["red", "blue", "green"] as const).map((color, i) => ({
      id: `j${i + 1}`,
      nombre: `J${i + 1}`,
      color,
      bot: false,
    })),
    config: {
      ...construirConfig({
        mapa: "mundo",
        preset: "recommended",
        modo: { type: "world-conquest" },
        jugadores: 3,
      }),
      initialPlacement: "simultaneous",
    },
    semilla: 5,
  });
  const yo = "j1";
  const mio = Object.entries(s.vista(yo).publico.territories).find(([, t]) => t.owner === yo)![0];
  const numero = (ui = crearEstadoUI(contextoDe(s.vista(yo)))) => {
    const v = s.vista(yo);
    const paso = pasoActual(v, ui);
    return estadoMapa(v, ui, paso, resaltados(paso, v))[mio]!.ejercitos;
  };
  return { s, yo, mio, numero };
}

describe("colocación en secreto: el número del mapa", () => {
  it("cuenta lo enviado y no vuelve a 1 al confirmar", () => {
    const { s, yo, mio, numero } = partida();
    expect(numero()).toBe(1);
    const n = s.vista(yo).colocacion!.propios;
    expect(s.enviar(yo, { type: "PLACE", territory: mio, count: n }).ok).toBe(true);
    expect(numero()).toBe(1 + n);
    expect(s.enviar(yo, { type: "CONFIRM_PLACEMENT" }).ok).toBe(true);
    expect(s.vista(yo).publico.status).toBe("SETUP_PLACE"); // faltan los demás
    expect(numero()).toBe(1 + n);
    // Sigue siendo secreto para los demás.
    expect(s.vista("j2").publico.territories[mio]!.armies).toBe(1);
    expect(s.vista("j2").colocacion!.ocultos).toEqual({});
  });

  it("quitar de más (rueda del ratón) nunca baja de 1", () => {
    const { s, yo, mio, numero } = partida();
    s.enviar(yo, { type: "PLACE", territory: mio, count: 3 });
    let ui = crearEstadoUI(contextoDe(s.vista(yo)));
    for (let i = 0; i < 10; i++) ui = reducirUI(ui, { tipo: "restar", id: mio }, s.vista(yo)).ui;
    expect(numero(ui)).toBe(1);
  });
});
