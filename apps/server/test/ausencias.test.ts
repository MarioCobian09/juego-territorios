// Votación sobre un jugador ausente (ADR-0031): se abre tras el margen, la resuelve la mayoría y
// el ausente recupera su lugar al volver.
import { describe, expect, it } from "vitest";
import type { Substitute } from "@territorios/shared";
import { GRACIA_AUSENCIA_MS, GRACIA_SIN_MIRAR_MS, VOTACION_MS } from "../src/rooms/plazos";
import {
  SIN_LIMITE,
  accion,
  arrancar,
  connDe,
  entrar,
  estadoCompleto,
  eventosDe,
  jugarHasta,
  montar,
} from "./ayudas";

function partida(humanos = 4) {
  const m = montar({
    config: { turnTimerSeconds: null, initialPlacement: "one-by-one" },
    limite: SIN_LIMITE,
    graciaAusenciaMs: GRACIA_AUSENCIA_MS,
  });
  const tokens = arrancar(m, humanos);
  jugarHasta(m, (e) => e.status === "IN_TURN");
  m.salida.limpiar();
  const e = estadoCompleto(m);
  const ausente = e.currentPlayer as string;
  const otros = e.turnOrder.filter((p) => p !== ausente);
  let ref = 5000;
  const votar = (p: string, choice: Substitute, player = ausente) =>
    m.nucleo.recibir(connDe(p), accion(ref++, { type: "VOTE_ABSENT", player, choice }));
  return { m, tokens, ausente, otros, votar };
}
const jugador = (m: ReturnType<typeof montar>, p: string) => estadoCompleto(m).players[p];

describe("votación sobre un ausente", () => {
  it("una recarga rápida no abre ninguna votación", () => {
    const { m, tokens, ausente } = partida();
    m.nucleo.salir(connDe(ausente), false);
    m.reloj.avanzar(GRACIA_AUSENCIA_MS - 1);
    expect(estadoCompleto(m).absences?.[ausente]).toBeUndefined();
    entrar(m, "otra", "x", tokens[connDe(ausente)]);
    m.reloj.avanzar(60_000);
    expect(estadoCompleto(m).absences?.[ausente]).toBeUndefined();
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
  });

  it("tras el margen se abre y la ven todos; la mayoría pone un bot, que juega su turno", () => {
    const { m, ausente, otros, votar } = partida();
    m.nucleo.salir(connDe(ausente), false);
    m.reloj.avanzar(GRACIA_AUSENCIA_MS);
    expect(m.nucleo.instantanea().estado.absences?.[ausente]?.votes).toEqual({});
    votar(otros[0]!, "bot");
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
    votar(otros[1]!, "bot");
    expect(jugador(m, ausente)?.substitute).toBe("bot");
    expect(jugador(m, ausente)?.isBot).toBe(false); // conserva su asiento
    expect(m.nucleo.instantanea().estado.absences).toBeUndefined();
    expect(eventosDe(m, connDe(otros[0]!))).toContainEqual({
      type: "PLAYER_SUBSTITUTED",
      player: ausente,
      by: "bot",
    });
    const turno = estadoCompleto(m).turn;
    for (let i = 0; i < 300 && estadoCompleto(m).turn === turno; i++) m.reloj.avanzar(700);
    expect(estadoCompleto(m).turn).toBeGreaterThan(turno);
    // Lo jugó un bot: ningún turno agotado.
    const agotados = eventosDe(m, connDe(otros[0]!)).filter(
      (e) => e.type === "TURN_TIMED_OUT" && e.player === ausente,
    );
    expect(agotados).toEqual([]);
  });

  it("con «saltar», su turno termina enseguida y sin esperar los 2 minutos", () => {
    const { m, ausente, otros, votar } = partida();
    const turno = estadoCompleto(m).turn;
    m.nucleo.salir(connDe(ausente), true); // sale a propósito: se vota ya
    m.reloj.avanzar(1);
    votar(otros[0]!, "skip");
    votar(otros[1]!, "skip");
    expect(jugador(m, ausente)?.substitute).toBe("skip");
    m.reloj.avanzar(1000);
    expect(estadoCompleto(m).turn).toBe(turno + 1);
  });

  it("sin votos, al vencer juega un bot; un empate también", () => {
    const a = partida();
    a.m.nucleo.salir(connDe(a.ausente), true);
    a.m.reloj.avanzar(1);
    a.m.reloj.avanzar(VOTACION_MS);
    expect(jugador(a.m, a.ausente)?.substitute).toBe("bot");

    const b = partida(3);
    b.m.nucleo.salir(connDe(b.ausente), true);
    b.m.reloj.avanzar(1);
    b.votar(b.otros[0]!, "skip");
    b.votar(b.otros[1]!, "bot");
    expect(jugador(b.m, b.ausente)?.substitute).toBe("bot");
  });

  it("al volver recupera su lugar, aunque ya jugara un bot por él", () => {
    const { m, tokens, ausente, otros, votar } = partida();
    m.nucleo.salir(connDe(ausente), true);
    m.reloj.avanzar(1);
    votar(otros[0]!, "bot");
    votar(otros[1]!, "bot");
    const v = entrar(m, "otra", "x", tokens[connDe(ausente)]);
    expect(v.ok && v.player).toBe(ausente);
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
    const seq = m.nucleo.instantanea().seq;
    m.reloj.avanzar(60_000);
    expect(m.nucleo.instantanea().seq).toBe(seq); // es su turno y nadie mueve por él
  });

  it("el último conectado decide solo; nadie vota por sí mismo, por quien está ni dos veces", () => {
    const { m, ausente, otros, votar } = partida(3);
    votar(otros[0]!, "bot", otros[1]!); // está conectado: no hay votación
    expect(m.salida.ultimo(connDe(otros[0]!), "error")?.code).toBe("INVALID_ACTION");
    m.nucleo.salir(connDe(ausente), true);
    m.reloj.avanzar(1);
    votar(otros[0]!, "skip");
    votar(otros[0]!, "skip");
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
    m.nucleo.salir(connDe(otros[1]!), false); // queda uno, que ya votó
    expect(jugador(m, ausente)?.substitute).toBe("skip");
  });

  it("si el anfitrión es sustituido, otro conectado pasa a serlo", () => {
    const { m } = partida();
    m.nucleo.salir("c1", true);
    m.reloj.avanzar(1);
    m.reloj.avanzar(VOTACION_MS);
    expect(jugador(m, "j1")).toMatchObject({ isHost: false });
    const anfitriones = Object.values(estadoCompleto(m).players).filter((p) => p.isHost);
    expect(anfitriones).toHaveLength(1);
    expect(anfitriones[0]?.connection).toBe("connected");
  });

  it("sin nadie conectado no se vota", () => {
    const { m, otros, ausente } = partida(2);
    m.nucleo.salir(connDe(ausente), true);
    m.nucleo.salir(connDe(otros[0]!), true);
    m.reloj.avanzar(60_000);
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
  });
});

describe("sigue conectado pero dejó de mirar (ADR-0048)", () => {
  const mira = (m: ReturnType<typeof montar>, p: string, visible: boolean) =>
    m.nucleo.recibir(connDe(p), { type: "presence", visible });
  const votacion = (m: ReturnType<typeof montar>, p: string) => estadoCompleto(m).absences?.[p];

  it("si los demás lo esperan, se vota; al volver a mirar se cierra", () => {
    const { m, ausente } = partida();
    mira(m, ausente, false);
    m.reloj.avanzar(GRACIA_SIN_MIRAR_MS - 1);
    expect(votacion(m, ausente)).toBeUndefined();
    m.reloj.avanzar(1);
    expect(votacion(m, ausente)?.votes).toEqual({});
    expect(jugador(m, ausente)?.connection).toBe("connected");
    mira(m, ausente, true);
    expect(votacion(m, ausente)).toBeUndefined();
    m.reloj.avanzar(120_000);
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
  });

  it("si votan un bot, juega hasta que vuelve a mirar", () => {
    const { m, ausente, otros, votar } = partida();
    mira(m, ausente, false);
    m.reloj.avanzar(GRACIA_SIN_MIRAR_MS);
    for (const p of otros) votar(p, "bot");
    expect(jugador(m, ausente)?.substitute).toBe("bot");
    m.reloj.avanzar(1000);
    expect(jugador(m, ausente)?.substitute).toBe("bot");
    m.salida.limpiar();
    mira(m, ausente, true);
    expect(jugador(m, ausente)?.substitute).toBeUndefined();
    expect(eventosDe(m, connDe(otros[0]!))).toContainEqual({
      type: "PLAYER_CONNECTION",
      player: ausente,
      status: "connected",
    });
  });

  it("si no le toca a él, nadie lo espera: no se vota", () => {
    const { m, otros } = partida();
    mira(m, otros[0]!, false);
    m.reloj.avanzar(10 * 60_000);
    expect(votacion(m, otros[0]!)).toBeUndefined();
  });
});
