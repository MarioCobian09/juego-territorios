// Temporizador del núcleo (Fase 2, Tarea 5, D8/D9): plazos de turno, defensa y preparación
// sobre un `RelojFalso`, sin temporizadores reales.
import { describe, expect, it } from "vitest";
import {
  RITMO_NORMAL,
  duracionInicio,
  estadoDeMirada,
  validActions,
  type Action,
  type GameEvent,
  type GameState,
} from "@territorios/shared";
import {
  SIN_LIMITE,
  accion,
  arrancar,
  connDe,
  entrar,
  estadoCompleto,
  eventosDe,
  jugadaDe,
  jugarHasta,
  montar,
  type Montaje,
} from "./ayudas";

const enTurno = (m: Montaje) => estadoCompleto(m);

/** Partida de 3 humanos con `turnTimerSeconds: 30`, ya en el primer turno. */
function enPrimerTurno(extra: Parameters<typeof montar>[0] = {}): Montaje {
  const m = montar({
    ...extra,
    config: { turnTimerSeconds: 30, initialPlacement: "simultaneous", ...extra.config },
    limite: SIN_LIMITE,
  });
  arrancar(m, 3);
  m.reloj.avanzar(90_000); // 3 × 30 s: vence la colocación simultánea
  expect(enTurno(m).status).toBe("IN_TURN");
  return m;
}

/** El primer turno suma lo que dura la presentación del mapa (ADR-0050). */
const primerPlazo = (e: GameState, ms = 30_000) =>
  ms + Math.round(duracionInicio(e) * RITMO_NORMAL);

const tiposTimedOut = (m: Montaje, conn = "c1") =>
  eventosDe(m, conn).filter((e) => e.type === "TURN_TIMED_OUT");

describe("plazo del turno (30 s)", () => {
  it("(a) 1 ms antes no pasa nada; al vencer llega TURN_TIMED_OUT y empieza el turno siguiente", () => {
    const m = enPrimerTurno();
    const e0 = enTurno(m);
    const T = m.reloj.ahora();
    const plazo = primerPlazo(e0);
    expect(plazo).toBeGreaterThan(30_000);
    expect(e0.turnDeadline).toBe(T + plazo);
    const quien = e0.currentPlayer;
    const seq0 = m.nucleo.instantanea().seq;
    m.salida.limpiar();

    m.reloj.avanzar(plazo - 1);
    expect(m.salida.enviados).toEqual([]);
    expect(m.nucleo.instantanea().seq).toBe(seq0);

    m.reloj.avanzar(1);
    expect(m.reloj.ahora()).toBe(T + plazo);
    const ev = m.salida.ultimo("c1", "events");
    expect(ev?.seq).toBe(seq0 + 1);
    expect(ev?.events[0]).toEqual({ type: "TURN_TIMED_OUT", player: quien, phase: "REINFORCE" });
    expect(ev?.events.some((e) => e.type === "TURN_STARTED")).toBe(true);
    const e1 = enTurno(m);
    expect(e1.currentPlayer).not.toBe(quien);
    expect(e1.turn).toBe(e0.turn + 1);
    expect(e1.turnDeadline).toBe(T + plazo + 30_000); // el turno nuevo empieza con su plazo
    expect(tiposTimedOut(m)).toHaveLength(1);
  });

  it("el plazo se repite turno tras turno, siempre una sola vez por turno", () => {
    const m = enPrimerTurno();
    m.salida.limpiar();
    m.reloj.avanzar(primerPlazo(enTurno(m)) + 30_000 * 4);
    expect(tiposTimedOut(m)).toHaveLength(5);
    expect(m.reloj.pendientes).toBe(1); // un único temporizador por sala
  });

  it("(b) una acción que acaba el turno en 29 999 ms invalida el vencimiento de la seq vieja", () => {
    const m = enPrimerTurno();
    const e0 = enTurno(m);
    const T = m.reloj.ahora();
    const quien = e0.currentPlayer as string;
    m.reloj.avanzar(29_999);
    m.salida.limpiar();
    // El jugador acaba su turno a mano (bot de ayuda) antes del límite.
    jugarHasta(m, (e) => e.turn !== e0.turn);
    const e1 = enTurno(m);
    expect(e1.currentPlayer).not.toBe(quien);
    expect(e1.turnDeadline).toBe(T + 29_999 + 30_000);
    expect(tiposTimedOut(m)).toHaveLength(0);

    m.reloj.avanzar(1); // t = T + 30 000: el plazo viejo no hace nada
    expect(tiposTimedOut(m)).toHaveLength(0);
    expect(enTurno(m).turn).toBe(e1.turn);
    expect(m.reloj.pendientes).toBe(1);
    m.reloj.avanzar(29_999); // el plazo nuevo sí vence
    expect(tiposTimedOut(m)).toHaveLength(1);
    expect(enTurno(m).turn).toBe(e1.turn + 1);
  });

  it("una acción que no acaba el turno no cambia su plazo: vence una sola vez a los 30 s", () => {
    const m = enPrimerTurno();
    const e0 = enTurno(m);
    const T = m.reloj.ahora();
    const plazo = primerPlazo(e0);
    m.reloj.avanzar(10_000);
    const p = e0.currentPlayer as string;
    m.nucleo.recibir(connDe(p), accion(1, jugadaDe(m, connDe(p), p)));
    expect(enTurno(m).turnDeadline).toBe(T + plazo);
    m.salida.limpiar();
    m.reloj.avanzar(plazo - 10_001);
    expect(tiposTimedOut(m)).toHaveLength(0);
    m.reloj.avanzar(1);
    expect(tiposTimedOut(m)).toHaveLength(1);
  });

  it("vencer y recibir una acción en el mismo instante: gana el orden de cola, sin duplicar efectos", () => {
    // Orden 1: el vencimiento está primero en la cola; la acción llega después y es rechazada.
    const a = enPrimerTurno();
    const ea = enTurno(a);
    const pa = ea.currentPlayer as string;
    a.reloj.situar(ea.turnDeadline as number);
    a.reloj.avanzar(0);
    a.salida.limpiar();
    a.nucleo.recibir(connDe(pa), accion(1, { type: "END_PHASE" }));
    expect(a.salida.ultimo(connDe(pa), "error")?.code).toBe("NOT_YOUR_TURN");
    expect(tiposTimedOut(a)).toHaveLength(0); // ya se difundió una vez, antes del limpiar
    expect(enTurno(a).turn).toBe(ea.turn + 1);

    // Orden 2: la acción llega primero (el reloj ya marca el límite, pero el timer aún no corrió).
    const b = enPrimerTurno();
    const eb = enTurno(b);
    const pb = eb.currentPlayer as string;
    b.reloj.situar(eb.turnDeadline as number);
    b.salida.limpiar();
    jugarHasta(b, (e) => e.turn !== eb.turn);
    b.reloj.avanzar(0); // el timer viejo estaba cancelado: no hay TURN_TIMED_OUT
    expect(tiposTimedOut(b)).toHaveLength(0);
    expect(enTurno(b).turn).toBe(eb.turn + 1);
    expect(enTurno(b).currentPlayer).not.toBe(pb);
  });
});

describe("defensa pendiente (5 s)", () => {
  it("(c) vence la defensa: applyTimeout hace DEFEND con el máximo de dados", () => {
    const m = montar({
      config: {
        turnTimerSeconds: 30,
        initialPlacement: "simultaneous",
        defenderDice: "defender-chooses",
      },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    m.reloj.avanzar(90_000);
    // Hasta que el jugador en turno pueda atacar a otro jugador (no a un neutral).
    let ataque: Action | null = null;
    for (let i = 0; i < 400 && ataque === null; i++) {
      const e = estadoCompleto(m);
      const p = e.currentPlayer as string;
      const priv = m.salida.ultimo(connDe(p), "private");
      const vista = estadoDeMirada(m.nucleo.instantanea().estado, priv?.snapshot ?? null, p);
      ataque =
        validActions(vista, p).find(
          (a) =>
            a.type === "ATTACK" &&
            a.dice === 1 &&
            e.territories[a.to]?.owner !== "neutral" &&
            (e.territories[a.to]?.armies ?? 0) >= 2,
        ) ?? null;
      if (ataque) break;
      m.nucleo.recibir(connDe(p), accion(i, jugadaDe(m, connDe(p), p)));
    }
    if (ataque === null) throw new Error("no se encontró un ataque");
    const atacante = estadoCompleto(m).currentPlayer as string;
    m.nucleo.recibir(connDe(atacante), accion(5000, ataque));
    const e = estadoCompleto(m);
    expect(e.pendingDefense).not.toBeNull();
    const limite = e.pendingDefense?.deadline as number;
    expect(limite).toBe(m.reloj.ahora() + 5000);
    const defensor = e.territories[e.pendingDefense?.territory as string]?.owner as string;
    const dados = Math.min(2, e.territories[e.pendingDefense?.territory as string]?.armies ?? 1);
    m.salida.limpiar();

    m.reloj.avanzar(4999);
    expect(estadoCompleto(m).pendingDefense).not.toBeNull();
    expect(m.salida.enviados).toEqual([]);
    m.reloj.avanzar(1);
    const evs = eventosDe(m, "c1");
    expect(evs[0]).toEqual({ type: "TURN_TIMED_OUT", player: defensor, phase: e.phase });
    const batalla = evs.find((x) => x.type === "BATTLE_RESOLVED");
    expect(batalla && batalla.type === "BATTLE_RESOLVED" && batalla.defenderDice).toHaveLength(
      dados,
    );
    expect(estadoCompleto(m).pendingDefense).toBeNull();
    // Sigue el mismo turno del atacante (la defensa no lo termina) con su plazo intacto.
    expect(estadoCompleto(m).currentPlayer).toBe(atacante);
  });
});

describe("preparación (D8)", () => {
  it("(d) simultánea con turnTimerSeconds 120: vence a los 360 s y deja a todos confirmados", () => {
    const m = montar({
      config: {
        turnTimerSeconds: 120,
        initialPlacement: "simultaneous",
        territoryDistribution: "random",
      },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    const t0 = m.reloj.ahora();
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
    expect(estadoCompleto(m).turnDeadline).toBe(t0 + 360_000);
    expect(m.nucleo.plazoPreparacion).toBe(t0 + 360_000);
    expect(m.nucleo.instantanea().estado.turnDeadline).toBe(t0 + 360_000);
    m.salida.limpiar();

    m.reloj.avanzar(359_999);
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
    expect(m.salida.enviados).toEqual([]);
    m.reloj.avanzar(1);
    const evs = eventosDe(m, "c1");
    const agotados = evs.filter(
      (e): e is Extract<GameEvent, { type: "TURN_TIMED_OUT" }> => e.type === "TURN_TIMED_OUT",
    );
    expect(agotados.map((e) => e.player).sort()).toEqual(["j1", "j2", "j3"]);
    expect(agotados.every((e) => e.phase === null)).toBe(true);
    const e = estadoCompleto(m);
    expect(e.status).toBe("IN_TURN");
    expect(Object.values(e.players).every((p) => p.armiesToPlace >= 0)).toBe(true);
    expect(e.setup === null || e.setup.confirmed.length === 3).toBe(true);
  });

  it("quien ya confirmó no recibe TURN_TIMED_OUT: solo los que faltan", () => {
    const m = montar({
      config: { turnTimerSeconds: 120, initialPlacement: "simultaneous" },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    // j1 coloca y confirma por su cuenta.
    for (let i = 0; i < 50; i++) {
      const e = estadoCompleto(m);
      if (e.setup?.confirmed.includes("j1")) break;
      m.nucleo.recibir("c1", accion(i, jugadaDe(m, "c1", "j1")));
    }
    expect(estadoCompleto(m).setup?.confirmed).toEqual(["j1"]);
    m.salida.limpiar();
    m.reloj.avanzar(360_000);
    const quienes = eventosDe(m, "c1")
      .filter((e) => e.type === "TURN_TIMED_OUT")
      .map((e) => (e.type === "TURN_TIMED_OUT" ? e.player : ""));
    expect(quienes.sort()).toEqual(["j2", "j3"]);
    expect(estadoCompleto(m).status).toBe("IN_TURN");
  });

  it("draft: 1× el plazo por reclamo, que se reinicia con cada reclamo", () => {
    const m = montar({
      config: { turnTimerSeconds: 20, territoryDistribution: "draft" },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    expect(estadoCompleto(m).status).toBe("SETUP_CLAIM");
    const t0 = m.reloj.ahora();
    const primero = estadoCompleto(m).currentPlayer as string;
    expect(estadoCompleto(m).turnDeadline).toBe(t0 + 20_000);
    m.reloj.avanzar(19_999);
    m.nucleo.recibir(connDe(primero), accion(1, jugadaDe(m, connDe(primero), primero)));
    const e1 = estadoCompleto(m);
    expect(e1.currentPlayer).not.toBe(primero);
    expect(e1.turnDeadline).toBe(t0 + 19_999 + 20_000);
    m.salida.limpiar();
    m.reloj.avanzar(20_000); // el segundo no reclama: se reclama por él
    const out = eventosDe(m, "c1").filter((e) => e.type === "TURN_TIMED_OUT");
    expect(out).toEqual([{ type: "TURN_TIMED_OUT", player: e1.currentPlayer, phase: null }]);
    expect(estadoCompleto(m).turnDeadline).toBe(m.reloj.ahora() + 20_000);
  });

  it("uno por uno: 1× el plazo por ronda; las colocaciones de la ronda no lo reinician", () => {
    const m = montar({
      config: { turnTimerSeconds: 20, initialPlacement: "one-by-one" },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
    const t0 = m.reloj.ahora();
    const p = estadoCompleto(m).currentPlayer as string;
    expect(estadoCompleto(m).turnDeadline).toBe(t0 + 20_000);
    m.reloj.avanzar(5000);
    m.nucleo.recibir(connDe(p), accion(1, jugadaDe(m, connDe(p), p)));
    if (estadoCompleto(m).currentPlayer === p) {
      expect(estadoCompleto(m).turnDeadline).toBe(t0 + 20_000); // misma ronda: mismo plazo
    }
    m.reloj.avanzar(20_000);
    expect(estadoCompleto(m).currentPlayer).not.toBe(p);
    expect(tiposTimedOut(m).length).toBeGreaterThanOrEqual(1);
  });

  it("elección de cuartel: 3× el plazo", () => {
    const m = montar({
      config: {
        turnTimerSeconds: 10,
        mode: { type: "headquarters", short: false },
        initialPlacement: "simultaneous",
      },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    expect(estadoCompleto(m).status).toBe("SETUP_HQ");
    expect(estadoCompleto(m).turnDeadline).toBe(m.reloj.ahora() + 30_000);
    m.salida.limpiar();
    m.reloj.avanzar(30_000);
    expect(eventosDe(m, "c1").filter((x) => x.type === "TURN_TIMED_OUT")).toHaveLength(3);
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
    m.reloj.avanzar(30_000); // fin de la colocación simultánea (3 × 10 s)
    expect(estadoCompleto(m).status).toBe("IN_TURN");
  });

  it("sin límite de tiempo no hay plazo ni temporizador", () => {
    const m = montar({ config: { turnTimerSeconds: null }, limite: SIN_LIMITE });
    arrancar(m, 3);
    expect(m.nucleo.plazoPreparacion).toBeNull();
    expect(estadoCompleto(m).turnDeadline).toBeNull();
    expect(m.reloj.pendientes).toBe(0);
    m.reloj.avanzar(10 * 3600_000);
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
  });
});

describe("fin de la partida (h)", () => {
  it("tras GAME_OVER no queda ningún temporizador y los mensajes repetidos no programan nada", () => {
    const m = montar({
      config: {
        turnTimerSeconds: 30,
        mode: { type: "turn-limit", rounds: 1 },
        initialPlacement: "simultaneous",
      },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    m.reloj.avanzar(90_000);
    for (let i = 0; i < 100 && estadoCompleto(m).status !== "GAME_OVER"; i++)
      m.reloj.avanzar(30_000);
    expect(estadoCompleto(m).status).toBe("GAME_OVER");
    expect(m.reloj.pendientes).toBe(0);
    const seq = m.nucleo.instantanea().seq;
    for (let i = 0; i < 5; i++) {
      m.nucleo.recibir("c1", accion(900 + i, { type: "END_PHASE" }));
      m.nucleo.recibir("c2", accion(900 + i, { type: "END_PHASE" }));
    }
    expect(m.salida.ultimo("c1", "error")?.code).toBe("INVALID_ACTION");
    expect(m.nucleo.instantanea().seq).toBe(seq);
    expect(m.reloj.pendientes).toBe(0);
    m.reloj.avanzar(10 * 3600_000);
    expect(m.nucleo.instantanea().seq).toBe(seq);
  });

  it("una desconexión tras GAME_OVER no programa el vencimiento de reconexión", () => {
    const m = montar({
      config: { turnTimerSeconds: 30, mode: { type: "turn-limit", rounds: 1 } },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    for (let i = 0; i < 200 && estadoCompleto(m).status !== "GAME_OVER"; i++)
      m.reloj.avanzar(30_000);
    expect(estadoCompleto(m).status).toBe("GAME_OVER");
    m.nucleo.salir("c2", false);
    expect(m.reloj.pendientes).toBe(0);
  });
});

describe("ausentes (D9)", () => {
  /** 3 humanos sin límite de tiempo, ya en el primer turno. */
  function sinLimite(): Montaje & { tokens: Record<string, string> } {
    const m = montar({
      config: { turnTimerSeconds: null, initialPlacement: "one-by-one" },
      limite: SIN_LIMITE,
    });
    const tokens = arrancar(m, 3);
    jugarHasta(m, (e) => e.status === "IN_TURN");
    m.salida.limpiar();
    return Object.assign(m, { tokens });
  }

  it("(f) un ausente sin límite de tiempo resuelve su turno 5 s después de que le toque", () => {
    const m = sinLimite();
    const e0 = estadoCompleto(m);
    const p = e0.currentPlayer as string;
    const siguiente = e0.turnOrder[(e0.turnOrder.indexOf(p) + 1) % 3] as string;
    // El jugador en turno se cae y vence su reconexión: `away`.
    m.nucleo.salir(connDe(p), false);
    m.reloj.avanzar(119_999);
    expect(estadoCompleto(m).turn).toBe(e0.turn); // `reconnecting` espera: sin plazo no se mueve
    m.reloj.avanzar(1);
    expect(estadoCompleto(m).players[p]?.connection).toBe("away");
    const tAway = m.reloj.ahora();
    m.reloj.avanzar(4999);
    expect(estadoCompleto(m).turn).toBe(e0.turn);
    m.reloj.avanzar(1);
    expect(m.reloj.ahora()).toBe(tAway + 5000);
    const out = eventosDe(m, connDe(siguiente)).filter((e) => e.type === "TURN_TIMED_OUT");
    expect(out).toEqual([{ type: "TURN_TIMED_OUT", player: p, phase: e0.phase }]);
    expect(estadoCompleto(m).currentPlayer).toBe(siguiente);
  });

  it("si le toca a alguien que ya estaba `away`, se cuentan 5 s desde que le toca", () => {
    const m = sinLimite();
    const e0 = estadoCompleto(m);
    const p = e0.currentPlayer as string;
    const siguiente = e0.turnOrder[(e0.turnOrder.indexOf(p) + 1) % 3] as string;
    m.nucleo.salir(connDe(siguiente), false);
    m.reloj.avanzar(120_000);
    expect(estadoCompleto(m).players[siguiente]?.connection).toBe("away");
    expect(estadoCompleto(m).turn).toBe(e0.turn); // aún juega p, que está conectado
    // p termina su turno a mano: le toca al ausente.
    jugarHasta(m, (e) => e.turn !== e0.turn);
    expect(estadoCompleto(m).currentPlayer).toBe(siguiente);
    const t = m.reloj.ahora();
    m.reloj.avanzar(4999);
    expect(estadoCompleto(m).currentPlayer).toBe(siguiente);
    m.reloj.avanzar(1);
    expect(m.reloj.ahora()).toBe(t + 5000);
    expect(estadoCompleto(m).currentPlayer).not.toBe(siguiente);
  });

  it("es cancelable: si vuelve antes de los 5 s, la espera se cancela y juega él", () => {
    const m = sinLimite();
    const e0 = estadoCompleto(m);
    const p = e0.currentPlayer as string;
    m.nucleo.salir(connDe(p), false);
    m.reloj.avanzar(120_000);
    expect(estadoCompleto(m).players[p]?.connection).toBe("away");
    m.reloj.avanzar(3000);
    const v = entrar(m, "c9", "Vuelvo", m.tokens[connDe(p)]);
    expect(v.ok && v.player).toBe(p);
    expect(estadoCompleto(m).players[p]?.connection).toBe("connected");
    expect(m.reloj.pendientes).toBe(0); // la espera de 5 s se canceló
    m.reloj.avanzar(60_000);
    expect(estadoCompleto(m).turn).toBe(e0.turn);
    expect(estadoCompleto(m).currentPlayer).toBe(p);
  });

  it("dos ausentes seguidos se resuelven uno tras otro, 5 s cada uno", () => {
    const m = sinLimite();
    const e0 = estadoCompleto(m);
    for (const c of ["c1", "c2", "c3"]) m.nucleo.salir(c, false);
    m.reloj.avanzar(120_000); // los tres `away`
    const turno0 = estadoCompleto(m).turn;
    m.reloj.avanzar(5000 * 6);
    expect(estadoCompleto(m).turn).toBe(turno0 + 6);
    expect(e0.status).toBe("IN_TURN");
  });

  it("con límite de tiempo, un `reconnecting` espera el plazo normal y un `away` solo 5 s", () => {
    const m = montar({
      config: { turnTimerSeconds: 30, initialPlacement: "simultaneous" },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    m.reloj.avanzar(90_000);
    const e0 = estadoCompleto(m);
    const p = e0.currentPlayer as string;
    const T = m.reloj.ahora();
    const plazo = primerPlazo(e0);
    m.nucleo.salir(connDe(p), false);
    m.reloj.avanzar(plazo - 1);
    expect(estadoCompleto(m).turn).toBe(e0.turn); // reconnecting: el plazo normal
    m.reloj.avanzar(1);
    expect(estadoCompleto(m).turn).toBe(e0.turn + 1);
    expect(m.reloj.ahora()).toBe(T + plazo);
  });

  it("con límite de 120 s, un `away` en su turno se resuelve a los 5 s, no a los 120", () => {
    const m = montar({
      config: { turnTimerSeconds: 120, initialPlacement: "simultaneous" },
      limite: SIN_LIMITE,
      reconnectSeconds: 10,
    });
    arrancar(m, 3);
    m.reloj.avanzar(360_000);
    const e0 = estadoCompleto(m);
    const p = e0.currentPlayer as string;
    m.nucleo.salir(connDe(p), false);
    m.reloj.avanzar(10_000); // away
    m.reloj.avanzar(4999);
    expect(estadoCompleto(m).turn).toBe(e0.turn);
    m.reloj.avanzar(1);
    expect(estadoCompleto(m).turn).toBe(e0.turn + 1);
  });

  it("en la colocación simultánea espera a los conectados antes de resolver al ausente", () => {
    const m = montar({
      config: { turnTimerSeconds: null, initialPlacement: "simultaneous" },
      limite: SIN_LIMITE,
    });
    arrancar(m, 3);
    m.nucleo.salir("c3", false);
    m.reloj.avanzar(120_000);
    expect(estadoCompleto(m).players["j3"]?.connection).toBe("away");
    m.reloj.avanzar(60_000);
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE"); // j1 y j2 siguen sin confirmar
    for (const c of ["c1", "c2"]) {
      const p = `j${c.slice(1)}`;
      for (let i = 0; i < 50 && !estadoCompleto(m).setup?.confirmed.includes(p); i++) {
        m.nucleo.recibir(c, accion(i, jugadaDe(m, c, p)));
      }
    }
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
    m.reloj.avanzar(4999);
    expect(estadoCompleto(m).status).toBe("SETUP_PLACE");
    m.reloj.avanzar(1);
    expect(estadoCompleto(m).status).toBe("IN_TURN");
  });
});
