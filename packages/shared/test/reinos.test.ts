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
import { caminoManiobra, valorTributo, vecinos } from "../src/reinos/consultas";
import { ciudadDe, tropa } from "../src/reinos/datos";
import { duracionSuceso } from "../src/reinos/duracion";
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

function partida(n: number, semilla: number, tope = 120) {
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

describe("mercenarios", () => {
  it.each([
    [2, 2, 1],
    [3, 1, 2],
    [4, 0, 0],
  ])("con %i jugadores hay %i ejércitos con %i ciudades", (n, ejercitos, ciudades) => {
    const e = empezar(n, 7).s.reinos as EstadoReinos;
    expect(e.mercenarios).toHaveLength(ejercitos);
    for (const m of e.mercenarios) {
      const suyas = Object.values(e.casillas).filter((x) => x.dueno === m);
      expect(suyas).toHaveLength(ciudades);
      expect(suyas.filter((x) => x.castillo)).toHaveLength(1);
      expect(suyas.every((x) => x.tropas.lacayo === 10)).toBe(true);
    }
  });

  it("quien más ofrece les paga a ellos y juega su turno, el último", () => {
    const { s: a, rng } = hasta(3, 11, (e) => e.fase === "mando");
    let s = a;
    const antes = s.reinos as EstadoReinos;
    const gana = antes.orden.find((p) => (antes.jugadores[p]?.oro ?? 0) >= 2) as string;
    const arcas = antes.jugadores.neutral?.oro ?? 0;
    for (const p of ["p1", "p2", "p3"]) {
      s = jugar(s, p, { type: "REINOS", jugada: { tipo: "PUJAR", oro: p === gana ? 2 : 0 } }, rng);
    }
    const e = s.reinos as EstadoReinos;
    expect(e.mando).toEqual({ neutral: gana });
    expect(e.jugadores.neutral?.oro).toBe(arcas + 2);
    expect(e.jugadores[gana]?.oro).toBe((antes.jugadores[gana]?.oro ?? 0) - 2);
    expect(e.orden.at(-1)).toBe("neutral");
    // Sus cartas son secretas para todos, también para quien los manda.
    expect(toPublicState(s).reinos?.jugadores.neutral).toMatchObject({ mano: [], elegidas: [] });
    while ((s.reinos as EstadoReinos).indice < 3) {
      const p = nextActors(s)[0] as string;
      s = jugar(s, p, { type: "REINOS", jugada: { tipo: "PASAR" } }, rng);
    }
    expect(nextActors(s)).toEqual([gana]);
  });

  it("con 2 jugadores se puja por los dos ejércitos y cada uno va tras el mismo jugador", () => {
    const { s } = hasta(2, 4, (e) => e.fase === "ordenes");
    const e = s.reinos as EstadoReinos;
    expect(Object.keys(e.mando).sort()).toEqual(["neutral", "neutral2"]);
    for (const [i, p] of s.turnOrder.entries()) {
      expect(e.orden[e.orden.indexOf(p) + 1]).toBe(["neutral", "neutral2"][i]);
    }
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
    poner("francia", "p1", { lacayo: 6, asedio: 1 }, true);
    poner("sajonia", "p2", { lacayo: 4 }, true);
    const estado = { ...s, reinos: e, currentPlayer: "p1" };
    const probar = (jugada: JugadaReinos) =>
      applyAction(estado, "p1", { type: "REINOS", jugada }, rng, 0);
    return { e, poner, probar };
  }

  it("a un castillo solo se entra con un arma de asedio", () => {
    const { poner, probar } = tablero("doble");
    poner("frisia", "p1", { lacayo: 5 });
    const ir = (desde: string, tropas: Partial<Tropa>) =>
      probar({ tipo: "EXPANDIR", desde, envios: [{ a: "sajonia", tropas: tropa(tropas) }] });
    expect(ir("frisia", { lacayo: 3 })).toMatchObject({ ok: false });
    poner("frisia", "p1", { lacayo: 5, asedio: 1 });
    expect(ir("frisia", { lacayo: 3 })).toMatchObject({ ok: false, error: "INSUFFICIENT_ARMIES" });
    const r = ir("frisia", { lacayo: 3, asedio: 1 });
    expect(r.ok && r.state.reinos?.casillas["sajonia"]?.disputa?.jugador).toBe("p1");
  });

  it("entrar en una ciudad vacía la toma y cobra su valor", () => {
    const { e, poner, probar } = tablero("doble");
    poner("borgona", "p1", { lacayo: 4 });
    const oro = e.jugadores.p1?.oro ?? 0;
    const r = probar({
      tipo: "EXPANDIR",
      desde: "borgona",
      envios: [
        { a: "suabia", tropas: tropa({ lacayo: 2 }) },
        { a: "lombardia", tropas: tropa({ lacayo: 1 }) },
      ],
    });
    if (!r.ok) throw new Error(r.error);
    expect(r.state.reinos?.casillas.suabia?.dueno).toBe("p1");
    expect(r.state.reinos?.jugadores.p1?.oro).toBe(oro + 2);
    expect(r.state.territories.suabia).toEqual({ owner: "p1", armies: 2 });
  });

  it("una disputa corta el tributo", () => {
    const { e, poner } = tablero("tributo");
    poner("navarra", "p1", { lacayo: 1 });
    poner("castilla", "p1", { lacayo: 1 });
    expect(valorTributo(e, "p1", "francia")).toBe(3 + 1 + 3);
    (e.casillas["navarra"] as { disputa: unknown }).disputa = {
      jugador: "p2",
      desde: "lombardia",
      tropas: tropa({ lacayo: 1 }),
    };
    expect(valorTributo(e, "p1", "francia")).toBe(3);
  });

  it("no se compra más de lo que se puede pagar ni donde no hay ciudad", () => {
    const { e, poner, probar } = tablero("tributo");
    poner("frisia", "p1", { lacayo: 1 });
    Object.assign(e.jugadores.p1 as object, { oro: 12 });
    const comprar = (territorio: string, cantidad: number) =>
      probar({
        tipo: "GASTAR",
        compras: [{ que: "caballeria", territorio, cantidad }],
        corona: false,
      });
    expect(comprar("francia", 5)).toMatchObject({ ok: false });
    expect(comprar("frisia", 1)).toMatchObject({ ok: false, error: "INVALID_TERRITORY" });
    const r = comprar("francia", 4);
    expect(r.ok && r.state.reinos?.jugadores.p1?.oro).toBe(0);
  });

  it("un castillo sigue en pie cuando su territorio se queda vacío", () => {
    const { e, poner, probar } = tablero("asalto");
    poner("sajonia", "p2", { lacayo: 1 }, true);
    for (const t of ["frisia", "franconia"]) poner(t, "p1", { asedio: 4 });
    for (let i = 0; i < 6; i++) {
      const r = probar({ tipo: "ASALTO", desde: "frisia", a: "sajonia" });
      if (!r.ok) throw new Error(r.error);
      expect(r.state.reinos?.casillas.sajonia?.castillo).toBe(true);
    }
    expect(e.casillas.sajonia?.castillo).toBe(true);
  });

  it("una tierra que se queda sin tropa deja de ser suya, y la pantalla lo cuenta igual", () => {
    const { e, poner, probar } = tablero("fortificar");
    poner("francia", "p1", { lacayo: 1 });
    const vecina = vecinos("francia").find((t) => e.casillas[t] && !ciudadDe(t)) as string;
    poner(vecina, "p1", { lacayo: 2 });
    const tropas = tropa({ lacayo: 2 });
    const r = probar({ tipo: "MANIOBRA", desde: vecina, a: "francia", tropas });
    if (!r.ok || !r.state.reinos) throw new Error("rechazada");
    expect(r.state.reinos.casillas[vecina]?.dueno).toBeNull();
    const visto = avanzarReinos(
      e,
      { tipo: "MANIOBRA", jugador: "p1", desde: vecina, a: "francia", tropas },
      r.state.reinos,
    );
    expect(visto.casillas[vecina]?.dueno).toBeNull();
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

describe("lo que se ve en pantalla", () => {
  it("una maniobra se dibuja por territorios propios, de vecino en vecino", () => {
    let vistas = 0;
    let largas = 0;
    for (const semilla of [3, 11]) {
      const { s: inicial, rng } = empezar(4, semilla);
      const azar = createRng(semilla);
      let s = inicial;
      while (s.status !== "GAME_OVER" && (s.reinos?.ronda ?? 0) <= 25) {
        const p = nextActors(s)[0] as string;
        let visto = s.reinos as EstadoReinos;
        const nuevos: GameEvent[] = [];
        s = jugar(s, p, botAction(s, p, azar), rng, nuevos);
        for (const x of nuevos) {
          if (x.type !== "REINOS") continue;
          const { suceso } = x;
          if (suceso.tipo === "MANIOBRA") {
            const camino = caminoManiobra(visto, suceso.jugador, suceso.desde, suceso.a);
            expect([camino[0], camino.at(-1)]).toEqual([suceso.desde, suceso.a]);
            for (const [i, t] of camino.slice(1).entries())
              expect(vecinos(camino[i] as string)).toContain(t);
            // Puede salir de una disputa o acabar en ella, pero no la cruza.
            for (const t of camino.slice(1, -1))
              expect(visto.casillas[t]).toMatchObject({ dueno: suceso.jugador, disputa: null });
            vistas++;
            if (camino.length > 2) largas++;
          }
          visto = avanzarReinos(visto, suceso, s.reinos as EstadoReinos);
        }
      }
    }
    expect(vistas).toBeGreaterThan(10);
    expect(largas).toBeGreaterThan(0);
  });

  it("tarda más lo que tiene más que enseñar: por mar, lejos o levantando un castillo", () => {
    const tropas = tropa({ lacayo: 1 });
    const marcha = (desde: string, a: string) =>
      duracionSuceso({ tipo: "MANIOBRA", jugador: "p1", desde, a, tropas });
    expect(marcha("francia", "borgona")).toBeLessThan(marcha("francia", "polonia"));
    expect(marcha("francia", "borgona")).toBeLessThan(marcha("inglaterra", "normandia"));
    const compra = (que: "lacayo" | "castillo") =>
      duracionSuceso({
        ...{ tipo: "COMPRA", jugador: "p1" },
        ...{ corona: false, gasto: 2 },
        compras: [{ que, territorio: "francia", cantidad: 1 }],
      });
    expect(compra("castillo")).toBeGreaterThan(compra("lacayo"));
  });
});
