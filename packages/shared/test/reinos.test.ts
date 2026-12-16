// Modo Reinos (SPEC-REG-004 §6): partidas completas con bots, secretos y reglas propias.
import { describe, expect, it } from "vitest";
import {
  applyAction,
  applyTimeout,
  avanzarReinos,
  botAction,
  createGame,
  createRng,
  estadoDeMirada,
  nextActors,
  snapshotPrivado,
  toPublicState,
  validarMensaje,
} from "../src/index";
import type { EstadoReinos, GameEvent, GameState, JugadaReinos, Tropa } from "../src/index";
import { pelear } from "../src/reinos/batalla";
import { valorTributo } from "../src/reinos/consultas";
import { tropa } from "../src/reinos/datos";
import { CONFIG_REINOS } from "./ayudas-reinos";

function empezar(n: number, semilla: number): { s: GameState; rng: ReturnType<typeof createRng> } {
  const rng = createRng(semilla);
  let s = createGame(
    CONFIG_REINOS,
    Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, name: `p${i + 1}`, isBot: true })),
    semilla,
  );
  for (let i = 2; i <= n; i++) s = jugar(s, `p${i}`, { type: "SET_READY", ready: true }, rng);
  return { s: jugar(s, "p1", { type: "START_GAME" }, rng), rng };
}

function jugar(
  s: GameState,
  p: string,
  a: Parameters<typeof applyAction>[2],
  rng: ReturnType<typeof createRng>,
  eventos?: GameEvent[],
): GameState {
  const r = applyAction(s, p, a, rng, 0);
  if (!r.ok) throw new Error(`${r.error}: ${p} ${JSON.stringify(a)}`);
  eventos?.push(...r.events);
  return r.state;
}

function partida(n: number, semilla: number, tope = 60) {
  const { s: inicial, rng } = empezar(n, semilla);
  const azar = createRng(semilla ^ 0x9e3779b9);
  const eventos: GameEvent[] = [];
  let s = inicial;
  while (s.status !== "GAME_OVER" && (s.reinos?.ronda ?? 0) <= tope) {
    const p = nextActors(s)[0] as string;
    const antes = s.reinos as EstadoReinos;
    const nuevos: GameEvent[] = [];
    s = jugar(s, p, botAction(s, p, azar), rng, nuevos);
    eventos.push(...nuevos);
    // Contado suceso a suceso, el tablero queda igual que en el motor: es lo que enseña la pantalla.
    const final = s.reinos as EstadoReinos;
    let visto = antes;
    for (const x of nuevos) if (x.type === "REINOS") visto = avanzarReinos(visto, x.suceso, final);
    expect(visto.casillas).toEqual(final.casillas);
    for (const [j, x] of Object.entries(final.jugadores)) {
      expect([visto.jugadores[j]?.oro, visto.jugadores[j]?.cartasCorona]).toEqual([
        x.oro,
        x.cartasCorona,
      ]);
    }
    // Nunca hay tropas negativas ni una casilla sin dueño con tropas.
    for (const x of Object.values((s.reinos as EstadoReinos).casillas)) {
      for (const k of Object.values(x.tropas)) expect(k).toBeGreaterThanOrEqual(0);
      if (x.dueno === null) expect(Object.values(x.tropas).every((k) => k === 0)).toBe(true);
    }
  }
  return { s, eventos };
}

/** Avanza con bots hasta que le toca a alguien en la fase pedida. */
function hasta(n: number, semilla: number, fin: (e: EstadoReinos) => boolean) {
  const { s: inicial, rng } = empezar(n, semilla);
  const azar = createRng(semilla);
  let s = inicial;
  while (!fin(s.reinos as EstadoReinos)) {
    const p = nextActors(s)[0] as string;
    s = jugar(s, p, botAction(s, p, azar), rng);
  }
  return { s, rng };
}

describe("partidas completas", () => {
  it.each([2, 3, 4, 5, 6])("con %i bots acaban con un ganador", (n) => {
    const rondas: number[] = [];
    for (let semilla = 1; semilla <= 25; semilla++) {
      const { s, eventos } = partida(n, semilla);
      expect(s.status, `semilla ${semilla}`).toBe("GAME_OVER");
      expect(s.lastWinner?.reason).toBe("reinos");
      rondas.push(s.reinos?.ronda ?? 0);
      if (semilla === 1) {
        const b = eventos.filter((e) => e.type === "REINOS" && e.suceso.tipo === "BATALLA");
        console.log(`${n} jugadores: ${b.length} batallas en la primera partida`);
      }
    }
    rondas.sort((a, b) => a - b);
    console.log(`${n} jugadores: rondas ${rondas[0]}–${rondas.at(-1)}, mediana ${rondas[12]}`);
  });

  it("con el tiempo agotado en todas las decisiones no se atasca", () => {
    const { s: inicial, rng } = empezar(4, 9);
    let s = inicial;
    for (let i = 0; i < 60; i++) {
      const r = applyTimeout(s, rng, 0);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
    }
    expect(s.reinos?.ronda).toBeGreaterThan(3);
  });
});

describe("secretos", () => {
  it("nadie ve pujas, manos ni cartas ajenas antes de revelarse", () => {
    const { s: a, rng } = empezar(4, 3);
    const s = jugar(a, "p1", { type: "REINOS", jugada: { tipo: "PUJAR", oro: 4 } }, rng);
    expect(toPublicState(s).reinos?.jugadores.p1).toMatchObject({
      puja: null,
      listo: true,
      oro: 5,
    });

    const { s: t } = hasta(4, 3, (e) => e.fase === "ordenes");
    const publico = toPublicState(t);
    const e = publico.reinos as EstadoReinos;
    const actual = e.orden[0] as string;
    for (const [p, j] of Object.entries(e.jugadores)) {
      expect(j.mano).toEqual([]);
      expect(j.elegidas).toHaveLength(p === actual ? 1 : 0);
    }
    const otro = e.orden[1] as string;
    const mirada = estadoDeMirada(publico, snapshotPrivado(t, otro), otro).reinos as EstadoReinos;
    expect(mirada.jugadores[otro]).toEqual(t.reinos?.jugadores[otro]);
    expect(mirada.jugadores[actual]?.mano).toEqual([]);
  });
});

describe("reglas", () => {
  /** Turno de `p1` con una carta concreta y un tablero puesto a mano. */
  function tablero(carta: "doble" | "asalto" | "tributo" | "fortificar") {
    const { s, rng } = hasta(4, 5, (e) => e.fase === "ordenes");
    const e = structuredClone(s.reinos as EstadoReinos);
    for (const x of Object.values(e.casillas)) {
      Object.assign(x, { dueno: null, tropas: tropa({}), castillo: false, disputa: null });
    }
    e.orden = ["p1", "p2", "p3", "p4"];
    Object.assign(e, { indice: 0, paso: 0, ventajas: {} });
    e.turno = { carta, orden: true, extra: carta !== "doble", maniobraGratis: false };
    const poner = (t: string, dueno: string, tropas: Partial<Tropa>, castillo = false) =>
      Object.assign(e.casillas[t] as object, { dueno, tropas: tropa(tropas), castillo });
    poner("francia-norte", "p1", { lacayo: 6, asedio: 1 }, true);
    poner("alemania-norte", "p2", { lacayo: 4 }, true);
    const estado = { ...s, reinos: e, currentPlayer: "p1" };
    const probar = (jugada: JugadaReinos) =>
      applyAction(estado, "p1", { type: "REINOS", jugada }, rng, 0);
    return { e, poner, probar };
  }

  it("a un castillo solo se entra con un arma de asedio", () => {
    const { poner, probar } = tablero("doble");
    poner("benelux", "p1", { lacayo: 5 });
    const ir = (desde: string, tropas: Partial<Tropa>) =>
      probar({ tipo: "EXPANDIR", desde, envios: [{ a: "alemania-norte", tropas: tropa(tropas) }] });
    expect(ir("benelux", { lacayo: 3 })).toMatchObject({ ok: false });
    poner("benelux", "p1", { lacayo: 5, asedio: 1 });
    expect(ir("benelux", { lacayo: 3 })).toMatchObject({ ok: false, error: "INSUFFICIENT_ARMIES" });
    const r = ir("benelux", { lacayo: 3, asedio: 1 });
    expect(r.ok && r.state.reinos?.casillas["alemania-norte"]?.disputa?.jugador).toBe("p1");
  });

  it("entrar en una ciudad vacía la toma y cobra su valor", () => {
    const { e, probar } = tablero("doble");
    const oro = e.jugadores.p1?.oro ?? 0;
    const r = probar({
      tipo: "EXPANDIR",
      desde: "francia-norte",
      envios: [
        { a: "alpes", tropas: tropa({ lacayo: 2 }) },
        { a: "benelux", tropas: tropa({ lacayo: 1 }) },
      ],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.state.reinos?.casillas.alpes?.dueno).toBe("p1");
    expect(r.state.reinos?.jugadores.p1?.oro).toBe(oro + 2);
    expect(r.state.territories.alpes).toEqual({ owner: "p1", armies: 2 });
  });

  it("una disputa corta el tributo", () => {
    const { e, poner } = tablero("tributo");
    poner("francia-sur", "p1", { lacayo: 1 });
    poner("espana-norte", "p1", { lacayo: 1 });
    expect(valorTributo(e, "p1", "francia-norte")).toBe(3 + 1 + 3);
    (e.casillas["francia-sur"] as { disputa: unknown }).disputa = {
      jugador: "p2",
      desde: "italia-norte",
      tropas: tropa({ lacayo: 1 }),
    };
    expect(valorTributo(e, "p1", "francia-norte")).toBe(3);
  });

  it("no se compra más de lo que se puede pagar ni donde no hay ciudad", () => {
    const { e, poner, probar } = tablero("tributo");
    poner("benelux", "p1", { lacayo: 1 });
    Object.assign(e.jugadores.p1 as object, { oro: 12 });
    const comprar = (territorio: string, cantidad: number) =>
      probar({
        tipo: "GASTAR",
        compras: [{ que: "caballeria", territorio, cantidad }],
        corona: false,
      });
    expect(comprar("francia-norte", 5)).toMatchObject({ ok: false });
    expect(comprar("benelux", 1)).toMatchObject({ ok: false, error: "INVALID_TERRITORY" });
    const r = comprar("francia-norte", 4);
    expect(r.ok && r.state.reinos?.jugadores.p1?.oro).toBe(0);
  });

  it("las batallas quitan bajas a la vez y acaban con un solo bando o ninguno", () => {
    let empates = 0;
    for (let i = 0; i < 300; i++) {
      const r = pelear(
        tropa({ arquero: 2, caballeria: 1 }),
        tropa({ arquero: 2, caballeria: 1 }),
        i % 2 === 0,
        createRng(i),
      );
      const vivos = [r.atacante, r.defensor].filter((t) => Object.values(t).some((n) => n > 0));
      expect(vivos.length).toBeLessThanOrEqual(1);
      if (vivos.length === 0) empates++;
    }
    expect(empates).toBeGreaterThan(0);
  });

  it("rechaza mensajes mal formados", () => {
    const m = (jugada: unknown) =>
      validarMensaje({ type: "action", ref: 1, action: { type: "REINOS", jugada } }).ok;
    expect(m({ tipo: "PASAR" })).toBe(true);
    expect(m({ tipo: "PUJAR", oro: -1 })).toBe(false);
    expect(m({ tipo: "EXPANDIR", desde: "a", envios: [{ a: "b", tropas: { lacayo: 1 } }] })).toBe(
      false,
    );
    expect(m({ tipo: "PASAR", otro: 1 })).toBe(false);
  });
});
