// Modo Reinos en la sala (SPEC-REG-004): elegirlo en el lobby, jugarlo en línea, secretos y ausentes.
import { describe, expect, it } from "vitest";
import { duracionSuceso, type GameConfig } from "@territorios/shared";
import {
  SIN_LIMITE,
  accion,
  arrancar,
  connDe,
  entrar,
  estadoCompleto,
  jugarConBots,
  montar,
  type Montaje,
} from "./ayudas";

const REINOS: Partial<GameConfig> = {
  mapId: "europa",
  mode: { type: "reinos" },
  turnTimerSeconds: null,
};
const sala = (semilla: number, config: Partial<GameConfig> = REINOS): Montaje =>
  montar({ semilla, config, limite: SIN_LIMITE });

describe("reinos en línea", () => {
  it("el anfitrión lo elige en el lobby y el mapa pasa a ser Europa", () => {
    const m = montar({ limite: SIN_LIMITE });
    entrar(m, "c1", "Ana");
    m.nucleo.recibir(
      "c1",
      accion(1, { type: "UPDATE_CONFIG", config: { mode: { type: "reinos" } } }),
    );
    const c = m.nucleo.instantanea().estado.config;
    expect([c.mode.type, c.mapId]).toEqual(["reinos", "europa"]);
  });

  it("cuatro humanos lo juegan hasta el final viendo solo lo suyo", () => {
    const m = sala(7);
    arrancar(m, 4);
    const conns = Object.fromEntries(["j1", "j2", "j3", "j4"].map((p) => [connDe(p), p]));
    jugarConBots(m, conns, 5000);
    expect(estadoCompleto(m).status).toBe("GAME_OVER");
    expect(estadoCompleto(m).lastWinner?.reason).toBe("reinos");
  });

  it("lo público no lleva manos ni pujas, y cada quien recibe su mano", () => {
    const m = sala(3);
    arrancar(m, 2);
    m.nucleo.recibir("c1", accion(50, { type: "REINOS", jugada: { tipo: "PUJAR", oro: 3 } }));
    expect(estadoCompleto(m).reinos?.jugadores["j1"]?.puja).toBe(3);
    const ajeno = m.salida.ultimo("c2", "events");
    expect(ajeno?.state.reinos?.jugadores["j1"]).toMatchObject({
      puja: null,
      mano: [],
      listo: true,
    });
    expect(m.salida.ultimo("c1", "private")?.snapshot.reinos?.puja).toBe(3);
    expect(m.salida.ultimo("c2", "private")?.snapshot.reinos?.puja ?? null).toBeNull();
  });

  it("con un ausente y tres bots la partida termina sola, esperando a que se vean las animaciones", () => {
    const m = sala(11);
    arrancar(m, 1, 3);
    m.nucleo.salir("c1", false);
    for (let i = 0; i < 60_000 && estadoCompleto(m).status !== "GAME_OVER"; i++)
      m.reloj.avanzar(700);
    expect(estadoCompleto(m).status).toBe("GAME_OVER");
    expect(m.repo.guardados.some((g) => (g.estado.reinos?.espera ?? 0) > 1000)).toBe(true);
    expect(duracionSuceso({ tipo: "LISTO", jugador: "j1" })).toBeLessThan(1000);
  });
});
