// Orden de la preparación (ADR-0039): misión → territorios → capital → ejércitos → se revelan
// las capitales → turno 1. Más los ajustes en vivo del anfitrión.
import { describe, expect, it } from "vitest";
import type { Action, GameConfig, GameEvent, GameState, PlayerId } from "../src/index";
import { applyAction, createGame, toPublicState } from "../src/index";
import { createRng } from "../src/engine/rng";
import { colocacionPendiente } from "../src/engine/preparacion";
import { validarMensaje } from "../src/protocol/validar";
import { ownedBy } from "../src/engine/consultas";
import { configBase } from "./ayudantes";

function empezar(cambios: Partial<GameConfig> = {}, n = 3) {
  const jugadores = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `J${i + 1}` }));
  let s = createGame(configBase(cambios), jugadores, 5);
  const eventos: GameEvent[] = [];
  const privados: string[] = [];
  const hacer = (p: PlayerId, a: Action, now = 0): GameState => {
    const r = applyAction(s, p, a, createRng(5), now);
    if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
    eventos.push(...r.events);
    privados.push(...r.privateEvents.map((x) => x.event.type));
    return s;
  };
  for (const j of jugadores.slice(1)) hacer(j.id, { type: "SET_READY", ready: true });
  hacer("p1", { type: "START_GAME" });
  return { estado: () => s, hacer, eventos, privados };
}

/** Cada quien pone todo en su primer territorio y confirma. */
function colocarEnSecreto(j: ReturnType<typeof empezar>) {
  for (const p of j.estado().turnOrder) {
    const t = ownedBy(j.estado(), p)[0] as string;
    const { propios } = colocacionPendiente(j.estado(), p);
    if (propios > 0) j.hacer(p, { type: "PLACE", territory: t, count: propios });
    j.hacer(p, { type: "CONFIRM_PLACEMENT" });
  }
}

const elegirCapitales = (j: ReturnType<typeof empezar>) => {
  for (const p of j.estado().turnOrder)
    j.hacer(p, { type: "CHOOSE_HQ", territory: ownedBy(j.estado(), p)[0] as string });
};

const cuarteles = { type: "headquarters", short: false } as const;

describe("orden de la preparación", () => {
  it("las misiones se reparten al empezar, antes de colocar", () => {
    const j = empezar({ mode: { type: "secret-missions" } });
    expect(j.estado().status).toBe("SETUP_PLACE");
    expect(Object.keys(j.estado().missions ?? {})).toHaveLength(3);
    expect(j.privados).toEqual(["MISSION_ASSIGNED", "MISSION_ASSIGNED", "MISSION_ASSIGNED"]);
    colocarEnSecreto(j);
    expect(j.estado().status).toBe("IN_TURN");
    expect(j.privados).toHaveLength(3);
  });

  it("cuarteles: primero la capital, luego los ejércitos, y se revelan al final", () => {
    const j = empezar({ mode: cuarteles });
    expect(j.estado().status).toBe("SETUP_HQ");
    elegirCapitales(j);
    expect(j.estado().status).toBe("SETUP_PLACE");
    expect(j.estado().headquarters).toBeNull();
    expect(j.eventos.some((e) => e.type === "HQ_REVEALED")).toBe(false);
    colocarEnSecreto(j);
    expect(j.estado().status).toBe("IN_TURN");
    expect(Object.keys(j.estado().headquarters ?? {})).toHaveLength(3);
    expect(j.eventos.some((e) => e.type === "HQ_REVEALED")).toBe(true);
  });

  it("capital automática: se salta la elección", () => {
    const j = empezar({ mode: cuarteles, hqChoice: "automatic" });
    expect(j.estado().status).toBe("SETUP_PLACE");
    colocarEnSecreto(j);
    expect(Object.keys(j.estado().headquarters ?? {})).toHaveLength(3);
  });

  it("con colocación automática llega al turno 1 tras elegir capital", () => {
    const j = empezar({ mode: cuarteles, initialPlacement: "automatic" });
    elegirCapitales(j);
    expect(j.estado().status).toBe("IN_TURN");
    expect(Object.keys(j.estado().headquarters ?? {})).toHaveLength(3);
  });

  it("una partida guardada a medias con el orden viejo puede terminar", () => {
    const j = empezar({ mode: cuarteles, hqChoice: "automatic" });
    // Así quedaba antes: colocando y sin capitales elegidas todavía.
    j.estado().pendingHqChoices = {};
    colocarEnSecreto(j);
    expect(j.estado().status).toBe("SETUP_HQ");
    elegirCapitales(j);
    expect(j.estado().status).toBe("IN_TURN");
    expect(j.estado().headquarters).not.toBeNull();
  });

  it("el estado público dice quién terminó, no qué hizo", () => {
    const j = empezar({ mode: cuarteles });
    const p = j.estado().turnOrder[1] as string;
    j.hacer(p, { type: "CHOOSE_HQ", territory: ownedBy(j.estado(), p)[0] as string });
    expect(toPublicState(j.estado()).setupDone).toEqual([p]);
    for (const q of j.estado().turnOrder.filter((x) => x !== p))
      j.hacer(q, { type: "CHOOSE_HQ", territory: ownedBy(j.estado(), q)[0] as string });
    expect(toPublicState(j.estado()).setupDone).toEqual([]);
    j.hacer(p, {
      type: "PLACE",
      territory: ownedBy(j.estado(), p)[0] as string,
      count: colocacionPendiente(j.estado(), p).propios,
    });
    j.hacer(p, { type: "CONFIRM_PLACEMENT" });
    expect(toPublicState(j.estado()).setupDone).toEqual([p]);
  });
});

describe("tiempo por turno en vivo", () => {
  it("solo el anfitrión; vale desde ahora y reinicia el plazo del turno", () => {
    const j = empezar({ turnTimerSeconds: 120 });
    colocarEnSecreto(j);
    const no = applyAction(
      j.estado(),
      "p2",
      { type: "SET_TURN_TIMER", seconds: 30 },
      createRng(1),
    );
    expect(no.ok ? null : no.error).toBe("NOT_HOST");
    j.hacer("p1", { type: "SET_TURN_TIMER", seconds: 30 }, 1000);
    expect(j.estado().config.turnTimerSeconds).toBe(30);
    expect(j.estado().turnDeadline).toBe(31_000);
    expect(j.eventos.at(-1)).toEqual({ type: "CONFIG_CHANGED", turnTimerSeconds: 30 });
    j.hacer("p1", { type: "SET_TURN_TIMER", seconds: null }, 2000);
    expect(j.estado().turnDeadline).toBeNull();
  });

  it("el mensaje se valida", () => {
    const msg = (seconds: unknown) =>
      validarMensaje({ type: "action", ref: 1, action: { type: "SET_TURN_TIMER", seconds } }).ok;
    expect(msg(60)).toBe(true);
    expect(msg(null)).toBe(true);
    expect(msg(-1)).toBe(false);
    expect(msg(99999)).toBe(false);
  });
});
