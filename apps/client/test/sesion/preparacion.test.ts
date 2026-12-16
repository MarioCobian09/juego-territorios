import { describe, expect, it } from "vitest";
import {
  construirConfig,
  opcionesDeMapa,
  presets,
  validarPreparacion,
} from "../../src/sesion/local/preparacion";

const J2 = [
  { nombre: "Ana", color: "red" as const },
  { nombre: "Luis", color: "blue" as const },
];
const J3 = [...J2, { nombre: "Eva", color: "green" as const }];
const cfg = (modo: Parameters<typeof construirConfig>[0]["modo"], jugadores: number) =>
  construirConfig({ mapa: "clasico", preset: "recommended", modo, jugadores });

describe("preparación local", () => {
  it("lista los mapas con territorios y jugadores permitidos, y dos presets", () => {
    const mapas = opcionesDeMapa();
    expect(mapas.map((m) => m.id)).toEqual([
      "clasico",
      "mundo",
      "europa",
      "mexico",
      "japon",
      "norteamerica",
      "britanicas",
      "archipielago",
      "pangea",
      "corona",
    ]);
    expect(mapas[0]).toMatchObject({ territorios: 43, jugadoresMin: 2, jugadoresMax: 6 });
    expect(presets().map((p) => p.id)).toEqual(["recommended", "official-2016"]);
  });

  it("la configuración fuerza turnTimerSeconds = null aunque el preset traiga un límite", () => {
    expect(cfg({ type: "world-conquest" }, 2).turnTimerSeconds).toBeNull();
    expect(
      construirConfig({
        mapa: "clasico",
        preset: "official-2016",
        modo: { type: "world-conquest" },
        jugadores: 3,
      }).initialPlacement,
    ).toBe("one-by-one");
  });

  it("acepta una preparación válida", () => {
    expect(validarPreparacion(cfg({ type: "world-conquest" }, 2), J2)).toEqual({ ok: true });
    expect(validarPreparacion(cfg({ type: "secret-missions" }, 3), J3)).toEqual({ ok: true });
  });

  it("rechaza misiones y cuartel general con 2 jugadores, con motivo", () => {
    for (const modo of [
      { type: "secret-missions" },
      { type: "headquarters", short: false },
    ] as const) {
      const r = validarPreparacion(cfg(modo, 2), J2);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.motivo).toMatch(/al menos 3 jugadores/);
    }
  });

  it("rechaza colores repetidos, nombres vacíos o repetidos y rondas fuera de rango", () => {
    const color = validarPreparacion(cfg({ type: "world-conquest" }, 2), [
      J2[0]!,
      { nombre: "Luis", color: "red" },
    ]);
    expect(color).toEqual({ ok: false, motivo: "Dos jugadores tienen el mismo color." });
    const vacio = validarPreparacion(cfg({ type: "world-conquest" }, 2), [
      J2[0]!,
      { nombre: "  ", color: "blue" },
    ]);
    expect(vacio.ok).toBe(false);
    const repetido = validarPreparacion(cfg({ type: "world-conquest" }, 2), [
      J2[0]!,
      { nombre: " ana ", color: "blue" },
    ]);
    expect(repetido).toEqual({ ok: false, motivo: "Dos jugadores tienen el mismo nombre." });
    for (const rounds of [0, 501, 2.5]) {
      expect(validarPreparacion(cfg({ type: "turn-limit", rounds }, 2), J2).ok).toBe(false);
    }
    expect(validarPreparacion(cfg({ type: "turn-limit", rounds: 20 }, 2), J2).ok).toBe(true);
  });

  it("rechaza un número de jugadores fuera de 2 a 6", () => {
    expect(validarPreparacion(cfg({ type: "world-conquest" }, 2), [J2[0]!]).ok).toBe(false);
  });
});

describe("validarPreparacion: al menos un humano", () => {
  const jugadores = (bots: boolean[]) =>
    bots.map((bot, i) => ({
      nombre: `Jugador ${i + 1}`,
      color: (["red", "blue", "green"] as const)[i] as "red",
      bot,
    }));
  const config = construirConfig({
    mapa: "clasico",
    preset: "recommended",
    modo: { type: "world-conquest" },
    jugadores: 3,
  });

  it("SPEC-UX-001 §2: con todos los jugadores bot no es válida y dice el motivo", () => {
    const v = validarPreparacion(config, jugadores([true, true, true]));
    expect(v).toEqual({ ok: false, motivo: "Al menos un jugador debe ser humano." });
  });

  it("con un humano o más es válida", () => {
    expect(validarPreparacion(config, jugadores([false, true, true])).ok).toBe(true);
    expect(validarPreparacion(config, jugadores([false, false, false])).ok).toBe(true);
  });
});

describe("reparto elegido a mano", () => {
  it("territorios al azar y ejércitos automáticos a la vez", () => {
    const base = {
      mapa: "mexico",
      preset: "recommended",
      modo: { type: "world-conquest" },
      jugadores: 3,
    } as const;
    const c = construirConfig({ ...base, reparto: "random", colocacion: "automatic" });
    expect(c.territoryDistribution).toBe("random");
    expect(c.initialPlacement).toBe("automatic");
  });
  it("sin elegir, manda el reglamento", () => {
    const c = construirConfig({
      mapa: "clasico",
      preset: "official-2016",
      modo: { type: "world-conquest" },
      jugadores: 3,
    });
    expect(c.territoryDistribution).toBe("draft");
  });
});
