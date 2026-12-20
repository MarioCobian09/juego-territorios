import { describe, expect, it } from "vitest";
import { applyPreset, createGame, toPublicState } from "@territorios/shared";
import type { GameConfig, PublicGameState } from "@territorios/shared";
import {
  accionDeCambio,
  ajustesDeConfig,
  ajustesDeSala,
  asientosEnOrden,
  motivoNoEmpezar,
  unirNombres,
} from "../../src/sesion/comun/lobby";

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

function sala(
  jugadores: { name: string; ready?: boolean; isBot?: boolean }[],
  config: GameConfig = CONFIG,
): PublicGameState {
  const s = createGame(
    config,
    jugadores.map((j, i) => ({ id: `j${i + 1}`, name: j.name, isBot: j.isBot ?? false })),
    1,
  );
  const players = Object.fromEntries(
    Object.entries(s.players).map(([id, p], i) => {
      const j = jugadores[i];
      return [id, { ...p, ready: j?.ready ?? j?.isBot ?? false }];
    }),
  );
  return toPublicState({ ...s, players });
}

describe("motivoNoEmpezar", () => {
  it("con un solo jugador: «Mínimo 2 jugadores»", () => {
    expect(motivoNoEmpezar(sala([{ name: "Ana" }]))).toBe("Mínimo 2 jugadores");
  });

  it("un humano sin marcar listo: «Falta que Ana esté lista» (el anfitrión no cuenta)", () => {
    const p = sala([{ name: "Beto" }, { name: "Ana" }]);
    expect(motivoNoEmpezar(p)).toBe("Falta que Ana esté lista");
  });

  it("varios sin marcar los nombra a todos", () => {
    const p = sala([{ name: "Beto" }, { name: "Ana" }, { name: "Carla" }, { name: "Dora" }]);
    expect(motivoNoEmpezar(p)).toBe("Faltan por marcarse listos: Ana, Carla y Dora");
  });

  it("los bots siempre están listos: con un humano listo y un bot se puede empezar", () => {
    const p = sala([
      { name: "Beto" },
      { name: "Ana", ready: true },
      { name: "Bot 1", isBot: true },
    ]);
    expect(motivoNoEmpezar(p)).toBeNull();
  });

  it("si todos están listos pero la configuración no admite 2 jugadores, da el motivo de la validación", () => {
    const misiones: GameConfig = { ...CONFIG, mode: { type: "secret-missions" } };
    const p = sala([{ name: "Beto" }, { name: "Ana", ready: true }], misiones);
    expect(motivoNoEmpezar(p)).toBe("El modo «Misiones secretas» necesita al menos 3 jugadores.");
  });

  it("mínimo 2 va antes que «falta que… esté lista»", () => {
    expect(motivoNoEmpezar(sala([{ name: "Ana" }]))).toBe("Mínimo 2 jugadores");
  });
});

describe("ajustes y UPDATE_CONFIG", () => {
  it("unirNombres", () => {
    expect(unirNombres([])).toBe("");
    expect(unirNombres(["Ana"])).toBe("Ana");
    expect(unirNombres(["Ana", "Beto"])).toBe("Ana y Beto");
    expect(unirNombres(["Ana", "Beto", "Carla"])).toBe("Ana, Beto y Carla");
  });

  it("ajustesDeConfig y ajustesDeSala leen la configuración de la sala", () => {
    expect(ajustesDeConfig(CONFIG)).toEqual({
      mapa: "clasico",
      preset: "recommended",
      modo: "world-conquest",
      rondas: "20",
      cuartelCorto: false,
    });
    const lim: GameConfig = { ...CONFIG, mode: { type: "turn-limit", rounds: 12 }, maxPlayers: 4 };
    expect(ajustesDeConfig(lim)).toMatchObject({ modo: "turn-limit", rondas: "12" });
    expect(ajustesDeSala({ ...lim, turnTimerSeconds: 60 })).toEqual({
      cupo: 4,
      temporizador: 60,
      espectadores: true,
      reparto: lim.territoryDistribution,
      colocacion: lim.initialPlacement,
      capital: "secret",
      dinamicas: false,
      dadosDefensor: lim.defenderDice,
    });
  });

  it("elegir cómo se reparten los territorios envía solo esa opción", () => {
    expect(accionDeCambio({ reparto: "draft" }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { territoryDistribution: "draft" },
    });
  });

  it("un cambio de modo envía el modo completo", () => {
    expect(accionDeCambio({ modo: "headquarters" }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { mode: { type: "headquarters", short: false } },
    });
    expect(accionDeCambio({ modo: "turn-limit", rondas: "15" }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { mode: { type: "turn-limit", rounds: 15 } },
    });
  });

  it("rondas fuera de 1 a 500 o a medio escribir no se envían", () => {
    const lim: GameConfig = { ...CONFIG, mode: { type: "turn-limit", rounds: 12 } };
    expect(accionDeCambio({ rondas: "" }, lim, null, 3)).toBeNull();
    expect(accionDeCambio({ rondas: "0" }, lim, null, 3)).toBeNull();
    expect(accionDeCambio({ rondas: "501" }, lim, null, 3)).toBeNull();
    expect(accionDeCambio({ rondas: "500" }, lim, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { mode: { type: "turn-limit", rounds: 500 } },
    });
  });

  it("al cambiar de mapa ajusta el cupo a los límites del mapa y a los jugadores presentes", () => {
    const a = accionDeCambio(
      { mapa: "mundo" },
      { ...CONFIG, maxPlayers: 6 },
      { min: 2, max: 5 },
      3,
    );
    expect(a).toEqual({ type: "UPDATE_CONFIG", config: { mapId: "mundo", maxPlayers: 5 } });
    const b = accionDeCambio(
      { mapa: "mundo" },
      { ...CONFIG, maxPlayers: 3 },
      { min: 4, max: 6 },
      2,
    );
    expect(b).toEqual({ type: "UPDATE_CONFIG", config: { mapId: "mundo", maxPlayers: 4 } });
  });

  it("cupo, temporizador, espectadores y preset", () => {
    expect(accionDeCambio({ cupo: 4 }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { maxPlayers: 4 },
    });
    expect(accionDeCambio({ temporizador: null }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { turnTimerSeconds: null },
    });
    expect(accionDeCambio({ temporizador: 60 }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { turnTimerSeconds: 60 },
    });
    expect(accionDeCambio({ espectadores: false }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { allowSpectators: false },
    });
    expect(accionDeCambio({ preset: "official-2016" }, CONFIG, null, 3)).toEqual({
      type: "UPDATE_CONFIG",
      config: { preset: "official-2016", hqChoice: "secret" },
    });
    expect(accionDeCambio({}, CONFIG, null, 3)).toBeNull();
  });

  it("asientosEnOrden ordena j2 antes de j10", () => {
    const fila = (name: string) => ({ name }) as PublicGameState["players"][string];
    expect(
      asientosEnOrden({ j10: fila("D"), j2: fila("B"), j1: fila("A") }).map((a) => a.id),
    ).toEqual(["j1", "j2", "j10"]);
  });
});
