// Bots del núcleo (Fase 2, Tarea 5, D7): juegan con `botAction`, 700 ms de pausa, RNG propio.
import { describe, expect, it } from "vitest";
import {
  applyAction,
  createRng,
  nextActors,
  type ApplyResult,
  type GameEvent,
} from "@territorios/shared";
import { ESPERA_DADOS_MS } from "../src/rooms/plazos";
import type { Motor } from "../src/rooms/tipos";
import {
  SIN_LIMITE,
  accion,
  arrancar,
  connDe,
  estadoCompleto,
  eventosDe,
  jugadaDe,
  montar,
  type Montaje,
} from "./ayudas";

const CONFIG = {
  mapId: "prueba",
  turnTimerSeconds: null,
  mode: { type: "turn-limit", rounds: 4 },
  initialPlacement: "simultaneous",
} as const;

/** Un humano (anfitrión) y 3 bots; el humano se cae y queda `away` (lo resuelve D9). */
function conAusente(semilla: number, extra: Parameters<typeof montar>[0] = {}) {
  const m = montar({ semilla, config: CONFIG, limite: SIN_LIMITE, ...extra });
  arrancar(m, 1, 3);
  m.nucleo.salir("c1", false);
  return m;
}

/** Avanza el reloj en pasos de 700 ms hasta GAME_OVER (o falla tras `max` pasos). */
function hastaElFinal(m: Montaje, max = 60_000): number {
  let pasos = 0;
  while (estadoCompleto(m).status !== "GAME_OVER") {
    if (++pasos > max)
      throw new Error(`la partida no terminó: ${JSON.stringify(estadoCompleto(m).status)}`);
    m.reloj.avanzar(700);
  }
  return pasos;
}

describe("bots", () => {
  it("(g) 3 bots y un humano ausente llegan a GAME_OVER por el núcleo, sin atascarse", () => {
    const m = conAusente(21);
    hastaElFinal(m);
    const e = estadoCompleto(m);
    expect(e.status).toBe("GAME_OVER");
    expect(e.lastWinner).not.toBeNull();
    // Sin plazos ni bots: solo queda el temporizador que elimina la sala terminada y vacía (D14).
    expect(m.reloj.pendientes).toBe(1);
    // Todo el que decidió fue un bot o el ausente (con TURN_TIMED_OUT).
    const salida = m.repo.guardados.length;
    expect(salida).toBeGreaterThan(50);
  });

  it("es determinista: misma semilla, misma partida (mismos eventos y ganador)", () => {
    const juega = (semilla: number) => {
      const m = conAusente(semilla);
      hastaElFinal(m);
      return {
        ganador: estadoCompleto(m).lastWinner,
        seq: m.nucleo.instantanea().seq,
        eventos: JSON.stringify(m.repo.ultimo?.estado.rngState),
      };
    };
    expect(juega(5)).toEqual(juega(5));
  });

  it("varias semillas terminan (3 bots y 1 ausente)", () => {
    for (const semilla of [1, 2, 3, 4]) {
      const m = conAusente(semilla);
      hastaElFinal(m);
      expect(estadoCompleto(m).status).toBe("GAME_OVER");
    }
  });

  it("la jugada del bot llega a los 700 ms exactos y las siguientes cada 700 ms", () => {
    const m = montar({
      config: { ...CONFIG, mode: { type: "world-conquest" } },
      limite: SIN_LIMITE,
    });
    arrancar(m, 2, 1); // j1 y j2 humanos; j3 es un bot que coloca y confirma en la preparación
    const t0 = m.reloj.ahora();
    const instantes: number[] = [];
    let previo = m.nucleo.instantanea().seq;
    for (let i = 0; i < 3000 && instantes.length < 4; i++) {
      m.reloj.avanzar(1);
      const s = m.nucleo.instantanea().seq;
      if (s !== previo) {
        instantes.push(m.reloj.ahora() - t0);
        previo = s;
      }
    }
    expect(instantes.length).toBeGreaterThanOrEqual(2);
    expect(instantes[0]).toBe(700);
    instantes.slice(1).forEach((t, i) => expect(t - (instantes[i] as number)).toBe(700));
    // Cuando el bot termina (confirmó), no hace nada más mientras esperan los humanos.
    const seq = m.nucleo.instantanea().seq;
    m.reloj.avanzar(60_000);
    expect(m.nucleo.instantanea().seq).toBe(seq);
    expect(estadoCompleto(m).setup?.confirmed).toEqual(["j3"]);
  });

  it("un bot en turno juega una acción cada 700 ms (pausa entre jugadas)", () => {
    const m = montar({ config: { ...CONFIG, initialPlacement: "one-by-one" }, limite: SIN_LIMITE });
    arrancar(m, 1, 2); // j1 humano, j2 y j3 bots
    // Se pasa a j1 con el tiempo; luego, los bots juegan de uno en uno.
    m.nucleo.salir("c1", false);
    m.reloj.avanzar(120_000);
    let previo = m.nucleo.instantanea().seq;
    const instantes: number[] = [];
    for (let i = 0; i < 400 && instantes.length < 10; i++) {
      m.reloj.avanzar(100);
      const s = m.nucleo.instantanea().seq;
      if (s !== previo) {
        instantes.push(m.reloj.ahora());
        previo = s;
      }
    }
    const saltos = instantes.slice(1).map((t, i) => t - (instantes[i] as number));
    // Nunca menos de 700 ms entre dos jugadas de bots (el ausente va a 5 s).
    expect(Math.min(...saltos)).toBeGreaterThanOrEqual(700);
  });

  describe("tras atacar a un humano espera a que vea los dados (ADR-0048)", () => {
    /** Avanza hasta que un bot ataca a j1 y su turno sigue; devuelve la sala en ese instante. */
    function trasUnAtaque(): Montaje {
      const m = montar({
        config: { ...CONFIG, initialPlacement: "one-by-one", turnTimerSeconds: null },
        limite: SIN_LIMITE,
      });
      arrancar(m, 1, 2);
      const conn = connDe("j1");
      const rng = createRng(5);
      for (let i = 0; i < 20_000; i++) {
        m.salida.limpiar();
        m.reloj.avanzar(100);
        const s = m.nucleo.instantanea().estado;
        const ataque = eventosDe(m, conn).some(
          (e) => e.type === "BATTLE_RESOLVED" && e.defender === "j1",
        );
        if (ataque && s.players[s.currentPlayer ?? ""]?.isBot) return m;
        if (nextActors(estadoCompleto(m)).includes("j1"))
          m.nucleo.recibir(conn, accion(9000 + i, jugadaDe(m, conn, "j1", rng)));
      }
      throw new Error("ningún bot atacó a j1");
    }
    const hastaLaSiguiente = (m: Montaje): number => {
      const { seq } = m.nucleo.instantanea();
      const t0 = m.reloj.ahora();
      while (m.nucleo.instantanea().seq === seq) m.reloj.avanzar(50);
      return m.reloj.ahora() - t0;
    };

    it("si el humano no dice nada, espera lo que duran", () => {
      const ms = hastaLaSiguiente(trasUnAtaque());
      expect(ms).toBeGreaterThan(ESPERA_DADOS_MS);
      expect(ms).toBeLessThan(ESPERA_DADOS_MS + 3000);
    });

    it("en cuanto avisa de que ya los vio, sigue", () => {
      const m = trasUnAtaque();
      m.reloj.avanzar(2000);
      m.nucleo.recibir("c1", { type: "seen", seq: m.nucleo.instantanea().seq });
      expect(hastaLaSiguiente(m)).toBeLessThan(2000);
    });

    it("si no está mirando, no lo espera", () => {
      const m = trasUnAtaque();
      m.nucleo.recibir("c1", { type: "presence", visible: false });
      expect(hastaLaSiguiente(m)).toBeLessThan(2000);
    });
  });

  it("una jugada de bot rechazada se registra y se sustituye por applyTimeout: la partida no se atasca", () => {
    const registros: string[] = [];
    let fallar = false;
    const motor: Motor = {
      applyAction(...args): ApplyResult {
        if (fallar && args[1] !== "j1") return { ok: false, error: "INVALID_ACTION" };
        return applyAction(...args);
      },
    };
    const m = montar({
      config: CONFIG,
      limite: SIN_LIMITE,
      motor,
      registro: (msg) => registros.push(msg),
    });
    arrancar(m, 1, 3);
    m.nucleo.salir("c1", false);
    fallar = true;
    const seq0 = m.nucleo.instantanea().seq;
    m.salida.limpiar();
    m.reloj.avanzar(700);
    expect(registros.some((r) => r.includes("rechazada"))).toBe(true);
    expect(m.nucleo.instantanea().seq).toBeGreaterThan(seq0); // applyTimeout avanzó la partida
    expect(estadoCompleto(m).status).not.toBe("SETUP_PLACE");
    // Y sigue: con el motor roto los bots avanzan por `applyTimeout` hasta el final.
    hastaElFinal(m);
    expect(estadoCompleto(m).status).toBe("GAME_OVER");
  });

  it("si el motor lanza con la jugada de un bot, también se sustituye por applyTimeout", () => {
    const registros: string[] = [];
    let fallar = false;
    const motor: Motor = {
      applyAction(...args): ApplyResult {
        if (fallar && args[1] !== "j1") throw new Error("bug del motor");
        return applyAction(...args);
      },
    };
    const m = montar({
      config: CONFIG,
      limite: SIN_LIMITE,
      motor,
      registro: (msg) => registros.push(msg),
    });
    arrancar(m, 1, 3);
    m.nucleo.salir("c1", false);
    fallar = true;
    const seq0 = m.nucleo.instantanea().seq;
    m.reloj.avanzar(700);
    expect(registros.some((r) => r.includes("falló"))).toBe(true);
    expect(m.nucleo.instantanea().seq).toBeGreaterThan(seq0);
  });

  it("los eventos de una partida de bots incluyen el fin y los TURN_TIMED_OUT del ausente", () => {
    const m = conAusente(9);
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    hastaElFinal(m);
    const evs: GameEvent[] = eventosDe(m, "e1");
    expect(evs.some((e) => e.type === "GAME_OVER")).toBe(true);
    const ausente = evs.filter((e) => e.type === "TURN_TIMED_OUT" && e.player === "j1");
    expect(ausente.length).toBeGreaterThan(0);
    expect(evs.filter((e) => e.type === "TURN_TIMED_OUT" && e.player !== "j1")).toHaveLength(0);
  });
});
