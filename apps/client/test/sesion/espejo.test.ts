// Espejo del cliente remoto (puro, sin red): reglas de `seq` y de `private` (SPEC-ARQ-002 §6).
import { describe, expect, it } from "vitest";
import type {
  GameEvent,
  MensajeServidor,
  PrivateSnapshot,
  PublicGameState,
} from "@territorios/shared";
import { Espejo } from "../../src/sesion/remota/espejo";
import { crearVista } from "../flujo/vistas";

const publico = (turn: number): PublicGameState => ({
  ...crearVista({ territorios: { a: ["p1", 1] }, acciones: [], turn }).publico,
});
const snap = (ronda: number): PrivateSnapshot => ({
  hand: [],
  mission: null,
  hqChoice: null,
  setupHidden: {},
  round: ronda,
  fortifiedThisTurn: false,
  tradeRequiredByElimination: false,
  pendingAttack: null,
  setup: null,
});
const YO = { role: "player", player: "p1" } as const;
const sync = (seq: number, turn = seq): MensajeServidor => ({
  type: "sync",
  seq,
  t: 1000 + seq,
  state: publico(turn),
  you: YO,
});
const events = (seq: number, eventos: GameEvent[] = [], turn = seq): MensajeServidor => ({
  type: "events",
  seq,
  t: 1000 + seq,
  events: eventos,
  state: publico(turn),
});
const priv = (seq: number, ronda = seq): MensajeServidor => ({
  type: "private",
  seq,
  snapshot: snap(ronda),
  events: [],
});

function aplicar(e: Espejo, ...msgs: MensajeServidor[]): { espejo: Espejo; resync: boolean[] } {
  const resync: boolean[] = [];
  for (const m of msgs) {
    const r = e.aplicar(m);
    e = r.espejo;
    resync.push(r.resync);
  }
  return { espejo: e, resync };
}

describe("Espejo", () => {
  it("empieza vacío: sin estado ni private, seq 0", () => {
    const e = Espejo.vacio();
    expect(e.seq).toBe(0);
    expect(e.publico).toBeNull();
    expect(e.privado).toBeNull();
    expect(e.you).toBeNull();
  });

  it("sync reemplaza todo: seq 9, estado, you y private anterior descartado", () => {
    const { espejo, resync } = aplicar(Espejo.vacio(), sync(5), priv(5), sync(9, 77));
    expect(resync).toEqual([false, false, false]);
    expect(espejo.seq).toBe(9);
    expect(espejo.publico?.turn).toBe(77);
    expect(espejo.privado).toBeNull();
    expect(espejo.eventos).toEqual([]);
  });

  it("tras un reinicio (seq baja) un sync descarta el private anterior y el private 12 reemplaza la mano", () => {
    const mano = (id: string): MensajeServidor => ({
      type: "private",
      seq: 12,
      snapshot: { ...snap(12), hand: [{ id, symbol: "infantry", territory: null }] },
      events: [],
    });
    const { espejo: e20 } = aplicar(Espejo.vacio(), sync(20), {
      type: "private",
      seq: 20,
      snapshot: { ...snap(20), hand: [{ id: "vieja", symbol: "cavalry", territory: null }] },
      events: [],
    });
    expect(e20.seqPrivado).toBe(20);
    const { espejo: e12 } = aplicar(e20, sync(12));
    expect(e12.seq).toBe(12);
    expect(e12.privado).toBeNull();
    expect(e12.seqPrivado).toBe(0);
    const { espejo } = aplicar(e12, mano("nueva"));
    expect(espejo.privado?.hand).toEqual([{ id: "nueva", symbol: "infantry", territory: null }]);
    expect(espejo.seqPrivado).toBe(12);
  });

  it("events seq 5 sin private de seq 5 SÍ se aplica y conserva el último private (seq 4)", () => {
    const { espejo, resync } = aplicar(Espejo.vacio(), sync(4), priv(4, 40), events(5));
    expect(resync).toEqual([false, false, false]);
    expect(espejo.seq).toBe(5);
    expect(espejo.publico?.turn).toBe(5);
    expect(espejo.privado?.round).toBe(40);
  });

  it("un private más nuevo reemplaza al anterior y uno más viejo se ignora", () => {
    const { espejo } = aplicar(Espejo.vacio(), sync(4), priv(4, 40), priv(6, 60), priv(5, 50));
    expect(espejo.privado?.round).toBe(60);
    expect(espejo.seq).toBe(4); // private no mueve la seq pública
  });

  it("private de seq N+1 que llega antes del events de N+1 no rompe nada", () => {
    const { espejo, resync } = aplicar(Espejo.vacio(), sync(4), priv(5, 50), events(5));
    expect(resync).toEqual([false, false, false]);
    expect(espejo.seq).toBe(5);
    expect(espejo.privado?.round).toBe(50);
  });

  it("salto de seq 5 → 7 pide resync y no cambia el espejo", () => {
    const { espejo: e5 } = aplicar(Espejo.vacio(), sync(5), priv(5));
    const r = e5.aplicar(events(7));
    expect(r.resync).toBe(true);
    expect(r.espejo).toBe(e5);
    expect(r.espejo.seq).toBe(5);
  });

  it("un events viejo (seq 4 con espejo en 5) o repetido se ignora sin pedir resync", () => {
    const { espejo: e5 } = aplicar(Espejo.vacio(), sync(5), priv(5));
    for (const viejo of [events(4), events(5)]) {
      const r = e5.aplicar(viejo);
      expect(r.resync).toBe(false);
      expect(r.espejo).toBe(e5);
    }
  });

  it("un events antes del primer sync pide resync", () => {
    const r = Espejo.vacio().aplicar(events(1));
    expect(r.resync).toBe(true);
    expect(r.espejo.publico).toBeNull();
  });

  it("guarda los últimos 50 eventos públicos y lleva el canje del turno", () => {
    const traded = (armies: number): GameEvent => ({
      type: "CARDS_TRADED",
      player: "p1",
      symbols: ["infantry", "infantry", "infantry"],
      armies,
    });
    const muchos: GameEvent[] = Array.from({ length: 60 }, (_, i) => ({
      type: "CARD_AWARDED",
      player: `x${i}`,
    }));
    let e = aplicar(Espejo.vacio(), sync(1)).espejo;
    e = aplicar(e, events(2, muchos)).espejo;
    expect(e.eventos).toHaveLength(50);
    expect(e.eventos[0]).toEqual({ type: "CARD_AWARDED", player: "x10" });
    // El canje suma al jugador actual; TURN_STARTED lo pone a 0.
    e = aplicar(e, events(3, [traded(4)])).espejo;
    expect(e.canjeTurno).toBe(4);
    e = aplicar(e, events(4, [traded(6)])).espejo;
    expect(e.canjeTurno).toBe(10);
    e = aplicar(
      e,
      events(5, [{ type: "TURN_STARTED", player: "p2", turn: 9, deadline: null }]),
    ).espejo;
    expect(e.canjeTurno).toBe(0);
  });
});
