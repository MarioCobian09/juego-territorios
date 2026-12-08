// SesionRemota contra un servidor falso en memoria (usa el motor; no importa nada de apps/server).
import { describe, expect, it } from "vitest";
import { applyPreset, createRng, nextActors, restoreRng, validActions } from "@territorios/shared";
import type { Action, GameConfig, GameMode, PlayerId } from "@territorios/shared";
import { alinear, pasoActual } from "../../src/flujo/paso";
import { reducirUI } from "../../src/flujo/reductor";
import { crearEstadoUI, type EstadoUI } from "../../src/flujo/tipos";
import { SesionLocal } from "../../src/sesion/local/SesionLocal";
import { admitida, SesionRemota } from "../../src/sesion/remota/SesionRemota";
import type { Vista } from "../../src/sesion/tipos";
import { crearAzar, elegirEvento } from "../flujo/jugador-aleatorio";
import { ServidorFalso } from "./servidor-falso";

/** Deja correr los microtareas (cierra la «tanda» de envíos de la sesión). */
const tick = () => Promise.resolve();

function configDe(preset: "recommended" | "official-2016", modo: GameMode, n: number): GameConfig {
  return applyPreset(
    {
      preset,
      mapId: "prueba",
      maxPlayers: Math.max(n, 3) as GameConfig["maxPlayers"],
      mode: modo,
      territoryDistribution: "random",
      initialPlacement: "simultaneous",
      defenderDice: "auto-max",
      turnTimerSeconds: null,
      allowAutoAttack: true,
      showOdds: true,
      allowSpectators: true,
      fogOfWar: false,
    },
    preset,
  );
}

const sinAyudas = (v: Vista): Omit<Vista, "ayudas"> => {
  const resto: Partial<Vista> = { ...v };
  delete resto.ayudas;
  return resto as Omit<Vista, "ayudas">;
};

/** Compara la Vista remota de `p` con la de una SesionLocal sobre el mismo estado completo. */
function compararConLocal(servidor: ServidorFalso, sesion: SesionRemota, p: PlayerId): void {
  const remota = sesion.vista(p);
  const local = new SesionLocal({
    state: servidor.state,
    jugadores: [],
    rngBots: createRng(1),
    canjeTurno: servidor.canjeTurno,
  }).vista(p);
  expect(remota.acciones).toEqual(validActions(servidor.state, p));
  expect(sinAyudas(remota)).toEqual(sinAyudas(local));
  const a = remota.ayudas;
  const b = local.ayudas;
  expect(a.refuerzos()).toEqual(b.refuerzos());
  expect(a.canje()).toEqual(b.canje());
  expect(a.desgloseRefuerzos()).toEqual(b.desgloseRefuerzos());
  expect(a.minimoConquista()).toEqual(b.minimoConquista());
  const ids = Object.keys(servidor.state.territories);
  for (const t of ids) {
    expect(a.dados(t)).toEqual(b.dados(t));
    expect(a.moverTropas(t)).toEqual(b.moverTropas(t));
  }
  for (const o of ids.slice(0, 4)) {
    for (const d of ids.slice(4, 8)) {
      expect(a.probabilidad(o, d)).toEqual(b.probabilidad(o, d));
      expect(a.probabilidad(o, d, 3)).toEqual(b.probabilidad(o, d, 3));
    }
  }
}

interface Caso {
  preset: "recommended" | "official-2016";
  modo: GameMode;
  jugadores: number;
  humanos: number;
  semilla: number;
}

async function jugar(caso: Caso): Promise<{ eventos: number; fin: boolean }> {
  const servidor = new ServidorFalso({
    config: configDe(caso.preset, caso.modo, caso.jugadores),
    jugadores: caso.jugadores,
    semilla: caso.semilla,
  });
  const ids = Array.from({ length: caso.jugadores }, (_, i) => `j${i + 1}`);
  const humanos = ids.slice(0, caso.humanos);
  const sesiones = new Map(
    humanos.map((id) => [id, new SesionRemota({ conectar: servidor.puente(id) })]),
  );
  const espectador = new SesionRemota({ conectar: servidor.puente(null) });
  const azar = crearAzar(caso.semilla * 13 + 5);
  const rngBots = restoreRng(createRng(caso.semilla + 99).getState());
  const uis: Record<string, EstadoUI> = {};
  let eventos = 0;
  let pasos = 0;

  while (servidor.state.status !== "GAME_OVER" && pasos++ < 60_000) {
    const actores = nextActors(servidor.state);
    const bot = actores.find((p) => !humanos.includes(p));
    if (bot !== undefined) {
      servidor.jugarBot(bot, rngBots);
      if (pasos % 40 === 0) for (const [p, s] of sesiones) compararConLocal(servidor, s, p);
      continue;
    }
    let actuo = false;
    for (const p of actores) {
      const sesion = sesiones.get(p) as SesionRemota;
      const vista = sesion.vista(p);
      const ui = alinear(uis[p] ?? crearEstadoUI(), vista);
      pasoActual(vista, ui);
      const evento = elegirEvento(vista, ui, azar);
      if (evento === null) continue;
      actuo = true;
      eventos++;
      const r = reducirUI(ui, evento, vista);
      uis[p] = r.ui;
      for (const accion of r.enviar) {
        const res = sesion.enviar(p, accion);
        if (!res.ok) throw new Error(`rechazada ${JSON.stringify(accion)}: ${res.error}`);
        expect(res.eventos).toEqual([]);
      }
      await tick();
      if (r.enviar.length > 0) {
        expect(servidor.errores).toEqual([]);
        expect(sesion.ultimoError()).toBeNull();
        compararConLocal(servidor, sesion, p);
      }
    }
    if (!actuo) throw new Error("atascada: nadie tiene nada que hacer");
    if (eventos % 50 === 0) {
      for (const [p, s] of sesiones) compararConLocal(servidor, s, p);
    }
  }
  // Al final todos ven lo mismo que el servidor, y el espectador nunca vio nada privado.
  for (const [p, s] of sesiones) compararConLocal(servidor, s, p);
  expect(espectador.vista("").publico).toEqual(sesiones.get("j1")?.vista("j1").publico);
  expect(servidor.errores).toEqual([]);
  const espec = servidor.clientes.find((c) => c.player === null);
  expect(espec?.recibidos.some((m) => m.type === "private")).toBe(false);
  for (const s of sesiones.values()) s.cerrar();
  espectador.cerrar();
  return { eventos, fin: servidor.state.status === "GAME_OVER" };
}

const CASOS: Caso[] = [];
{
  let semilla = 1;
  const modos: GameMode[] = [
    { type: "world-conquest" },
    { type: "secret-missions" },
    { type: "headquarters", short: true },
    { type: "turn-limit", rounds: 5 },
  ];
  for (const preset of ["recommended", "official-2016"] as const) {
    for (const modo of modos) {
      for (const jugadores of [2, 3, 6]) {
        if (jugadores === 2 && (modo.type === "secret-missions" || modo.type === "headquarters")) {
          continue;
        }
        CASOS.push({ preset, modo, jugadores, humanos: 1, semilla: semilla++ });
        if (modo.type === "turn-limit" && jugadores <= 3) {
          CASOS.push({ preset, modo, jugadores, humanos: jugadores, semilla: semilla++ });
        }
      }
    }
  }
}

describe("SesionRemota: partidas completas con un jugador de interfaz aleatorio", () => {
  it.each(
    CASOS.map(
      (c) => [`${c.preset} ${c.modo.type} ${c.jugadores}j/${c.humanos}h #${c.semilla}`, c] as const,
    ),
  )(
    "SPEC-ARQ-005 CA-2 remoto: toda acción es aceptada, la partida termina y la Vista coincide con el estado completo (%s)",
    async (_nombre, caso) => {
      const r = await jugar(caso);
      expect(r.fin).toBe(true);
    },
    120_000,
  );
});

describe("admitida (filtro previo con la lista de acciones)", () => {
  const lista: Action[] = [
    { type: "PLACE", territory: "a", count: 1 },
    { type: "PLACE", territory: "a", count: 5 },
    { type: "ATTACK", from: "a", to: "b", dice: 2 },
    { type: "AUTO_ATTACK", from: "a", to: "b", stopAt: 1 },
    { type: "TRADE_CARDS", cardIds: ["x", "y", "z"] },
    { type: "END_PHASE" },
  ];
  it("acepta cantidades entre los representantes y rechaza fuera de rango o de otro territorio", () => {
    expect(admitida(lista, { type: "PLACE", territory: "a", count: 3 })).toBe(true);
    expect(admitida(lista, { type: "PLACE", territory: "a", count: 6 })).toBe(false);
    expect(admitida(lista, { type: "PLACE", territory: "a", count: 0 })).toBe(false);
    expect(admitida(lista, { type: "PLACE", territory: "a", count: 2.5 })).toBe(false);
    expect(admitida(lista, { type: "PLACE", territory: "b", count: 1 })).toBe(false);
  });
  it("ATTACK exige los dados listados; AUTO_ATTACK cualquier stopAt entero; el canje, las mismas cartas", () => {
    expect(admitida(lista, { type: "ATTACK", from: "a", to: "b", dice: 2 })).toBe(true);
    expect(admitida(lista, { type: "ATTACK", from: "a", to: "b", dice: 3 })).toBe(false);
    expect(admitida(lista, { type: "AUTO_ATTACK", from: "a", to: "b", stopAt: 4 })).toBe(true);
    expect(
      admitida(lista, { type: "TRADE_CARDS", cardIds: ["z", "x", "y"], bonusTerritory: "a" }),
    ).toBe(true);
    expect(admitida(lista, { type: "TRADE_CARDS", cardIds: ["x", "y", "w"] })).toBe(false);
    expect(admitida(lista, { type: "END_PHASE" })).toBe(true);
    expect(admitida(lista, { type: "CLAIM", territory: "a" })).toBe(false);
  });
});
