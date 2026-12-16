// Toques del modo Reinos: lo que propone la pantalla siempre lo acepta el motor, y la cola enseña todo.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyAction,
  botAction,
  createGame,
  createRng,
  applyPreset,
  ejercitoDe,
  nextActors,
  type EstadoReinos,
  type GameEvent,
  type GameState,
} from "@territorios/shared";
import { ColaSucesos } from "../../../src/ui/reinos/cola";
import {
  ajustarEnvio,
  jugadaDe,
  modoDe,
  planVacio,
  tocables,
  tocar,
  type Plan,
} from "../../../src/ui/reinos/flujo";
import type { Sesion } from "../../../src/sesion/tipos";

const config = applyPreset(
  {
    preset: "recommended",
    mapId: "europa",
    maxPlayers: 6,
    mode: { type: "reinos" },
    territoryDistribution: "random",
    initialPlacement: "automatic",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "recommended",
);

function empezar(n: number, semilla: number) {
  const rng = createRng(semilla);
  const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);
  let s = createGame(
    config,
    ids.map((id) => ({ id, name: id, isBot: true })),
    semilla,
  );
  const hacer = (p: string, a: Parameters<typeof applyAction>[2]): GameEvent[] => {
    const r = applyAction(s, p, a, rng, 0);
    if (!r.ok) throw new Error(`${r.error}: ${p} ${JSON.stringify(a)}`);
    s = r.state;
    return r.events;
  };
  for (const id of ids.slice(1)) hacer(id, { type: "SET_READY", ready: true });
  hacer("p1", { type: "START_GAME" });
  return { hacer, estado: (): GameState => s };
}

/** Toca al azar hasta tener una jugada lista (o se rinde). */
function tocandoAlAzar(e: EstadoReinos, p: string, azar: ReturnType<typeof createRng>): Plan {
  let plan = planVacio();
  if (modoDe(e, plan) === "oro" && azar.int(2) === 1) plan = { ...plan, ficha: "lacayo" };
  for (let i = 0; i < 8; i++) {
    const t = tocables(e, p, plan);
    const opciones = [...t.destinos, ...t.destinos, ...t.elegibles];
    if (opciones.length === 0) break;
    plan = tocar(e, p, plan, opciones[azar.int(opciones.length)] as string);
    plan = ajustarEnvio(e, p, plan, "lacayo", azar.int(2) === 1 ? 1 : -1);
    if (jugadaDe(e, p, plan) !== null && azar.int(3) > 0) break;
  }
  return plan;
}

describe("toques", () => {
  it.each([2, 4, 6])("con %i casas, toda jugada que ofrece la pantalla es válida", (n) => {
    const tipos = new Set<string>();
    for (let semilla = 1; semilla <= 6; semilla++) {
      const { hacer, estado } = empezar(n, semilla);
      const azar = createRng(semilla * 31);
      for (let i = 0; i < 500 && estado().status !== "GAME_OVER"; i++) {
        const p = nextActors(estado())[0] as string;
        const e = estado().reinos as EstadoReinos;
        const jugada =
          e.fase === "ordenes" || e.fase === "ciudades"
            ? jugadaDe(e, ejercitoDe(e, p), tocandoAlAzar(e, ejercitoDe(e, p), azar))
            : null;
        if (jugada) {
          tipos.add(jugada.tipo);
          hacer(p, { type: "REINOS", jugada });
        } else hacer(p, botAction(estado(), p, azar));
      }
    }
    for (const t of ["CIUDAD", "EXPANDIR", "MANIOBRA", "TRIBUTO", "GASTAR", "FORTIFICAR"]) {
      expect(tipos, t).toContain(t);
    }
  });
});

describe("cola de sucesos", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("enseña cada suceso en orden y acaba en el tablero del motor; sin nadie mirando no guarda nada", () => {
    const { hacer, estado } = empezar(3, 5);
    const azar = createRng(8);
    const eventos: GameEvent[] = [];
    let avisar = (): void => undefined;
    const sesion = {
      vista: () => ({ publico: estado() }),
      eventos: () => [...eventos],
      contadorEventos: () => eventos.length,
      suscribir: (cb: () => void) => {
        avisar = cb;
        return () => (avisar = () => undefined);
      },
    } as unknown as Sesion;
    const cola = new ColaSucesos(sesion);
    const vistos: unknown[] = [];
    let clave = 0;
    const baja = cola.suscribir(() => {
      const f = cola.foto();
      if (f.suceso && f.clave !== clave) vistos.push(f.suceso);
      clave = f.clave;
    });
    for (let i = 0; i < 60; i++) {
      const p = nextActors(estado())[0] as string;
      eventos.push(...hacer(p, botAction(estado(), p, azar)));
      avisar();
      vi.advanceTimersByTime(60_000);
      expect(cola.foto().ocupada).toBe(false);
      expect(cola.foto().tablero).toEqual(estado().reinos);
    }
    const contados = eventos.flatMap((e) => (e.type === "REINOS" ? [e.suceso] : []));
    expect(contados.length).toBeGreaterThan(40);
    expect(vistos.length).toBeGreaterThan(contados.length * 0.6);
    baja();
    expect(vi.getTimerCount()).toBe(0);
  });
});
