// Pruebas hostiles (SPEC-ARQ-001 CA-2, PRD CA-4): un cliente envía mensajes malos y ninguno
// cambia el estado, la `seq` ni el `rngState`; cada rechazo vuelve solo al emisor con un código
// de SPEC-ARQ-002 §5. Además, una prueba de propiedades con mensajes arbitrarios.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  applyAction,
  restoreRng,
  validActions,
  validarMensaje,
  type Action,
  type GameState,
  type PlayerId,
} from "@territorios/shared";
import { MENSAJES_ERROR } from "../src/rooms/NucleoSala";
import { accion, entrar, jugarConBots, montar, type Montaje } from "./ayudas";

const CODIGOS = new Set(Object.keys(MENSAJES_ERROR));
const CONNS: Record<string, PlayerId> = { c1: "j1", c2: "j2", c3: "j3" };

const completo = (m: Montaje): GameState => (m.repo.ultimo as { estado: GameState }).estado;

/** Tres jugadores con bots, partida en curso (IN_TURN) y un espectador. */
function enCurso(semilla = 11, pasos = 150): Montaje {
  const m = montar({ semilla, config: { mapId: "mundo", mode: { type: "secret-missions" } } });
  for (const [c, i] of Object.keys(CONNS).map((c, i) => [c, i] as const)) {
    entrar(m, c, `Jugador${i + 1}`);
  }
  m.salida.conectar("e1");
  m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
  for (const [i, c] of Object.keys(CONNS).entries()) {
    m.nucleo.recibir(c, accion(i + 1, { type: "SET_READY", ready: true }));
  }
  m.nucleo.recibir("c1", accion(99, { type: "START_GAME" }));
  jugarConBots(m, CONNS, pasos);
  expect(completo(m).status).toBe("IN_TURN");
  return m;
}

/** Conexión del jugador al que le toca y de otro que no. */
function turnos(m: Montaje): { enTurno: string; fueraDeTurno: string; yoEnTurno: PlayerId } {
  const actual = completo(m).currentPlayer as PlayerId;
  const enTurno = Object.keys(CONNS).find((c) => CONNS[c] === actual) as string;
  const fueraDeTurno = Object.keys(CONNS).find((c) => CONNS[c] !== actual) as string;
  return { enTurno, fueraDeTurno, yoEnTurno: actual };
}

describe("hostil: 40 mensajes malos seguidos", () => {
  /** Los 40 mensajes (`quien` los manda) sobre una partida en curso. */
  function mensajes(m: Montaje): { quien: string; msg: unknown; etiqueta: string }[] {
    const { enTurno, fueraDeTurno, yoEnTurno } = turnos(m);
    const estado = completo(m);
    const propio = Object.keys(estado.territories).find(
      (t) => estado.territories[t]?.owner === yoEnTurno,
    ) as string;
    const ajeno = Object.keys(estado.territories).find((t) => {
      const o = estado.territories[t]?.owner;
      return o !== yoEnTurno && o !== "neutral";
    }) as string;
    const ataque = (from: string, to: string, extra: object = {}) => ({
      type: "ATTACK",
      from,
      to,
      dice: 1,
      ...extra,
    });
    const L: { quien: string; msg: unknown; etiqueta: string }[] = [];
    const add = (quien: string, msg: unknown, etiqueta: string) => L.push({ quien, msg, etiqueta });

    // ATTACK fuera de turno, de un asiento ajeno y con territorios inexistentes
    for (let i = 0; i < 4; i++)
      add(fueraDeTurno, accion(i, ataque(propio, ajeno) as Action), "ATTACK fuera de turno");
    add(enTurno, accion(10, ataque(ajeno, propio) as Action), "ATTACK desde un territorio ajeno");
    add(
      enTurno,
      {
        type: "action",
        ref: 11,
        player: yoEnTurno === "j1" ? "j2" : "j1",
        action: ataque(propio, ajeno),
      },
      "player falso",
    );
    add(
      enTurno,
      { type: "action", ref: 12, action: { ...ataque(propio, ajeno), player: "j9" } },
      "player dentro de la acción",
    );
    add(enTurno, accion(13, ataque("no-existe", ajeno) as Action), "from inexistente");
    add(enTurno, accion(14, ataque(propio, "no-existe") as Action), "to inexistente");
    add(enTurno, accion(15, ataque(propio, propio) as Action), "ATTACK contra uno mismo");
    // Cantidades hostiles
    for (const [i, c] of [
      -1,
      0,
      1.5,
      2 ** 53 - 1,
      -(2 ** 53 - 1),
      1e308,
      NaN,
      "3",
      null,
    ].entries()) {
      add(
        enTurno,
        { type: "action", ref: 20 + i, action: { type: "PLACE", territory: propio, count: c } },
        `PLACE count ${String(c)}`,
      );
    }
    add(
      enTurno,
      accion(30, { type: "FORTIFY", from: propio, to: propio, count: -1 } as Action),
      "FORTIFY count -1",
    );
    add(
      enTurno,
      accion(31, { type: "AUTO_ATTACK", from: propio, to: ajeno, stopAt: -1 } as Action),
      "AUTO_ATTACK stopAt -1",
    );
    add(
      enTurno,
      accion(32, { type: "MOVE_AFTER_CONQUEST", count: -1 } as Action),
      "MOVE_AFTER_CONQUEST -1",
    );
    // Estructuras rotas
    add(enTurno, { type: "action", ref: 40, action: { type: "PLACE" } }, "PLACE sin campos");
    add(enTurno, { type: "action", ref: 41, action: {} }, "acción vacía");
    add(enTurno, { type: "action", ref: 42 }, "sin action");
    add(enTurno, { type: "action", ref: 43, action: { type: "NO_EXISTE" } }, "tipo desconocido");
    add(
      enTurno,
      '{"type":"action","ref":44,"action":{"type":"ATTACK","__proto__":{"admin":true},"from":"a","to":"b","dice":1}}',
      "__proto__ en JSON",
    );
    add(
      enTurno,
      '{"type":"action","ref":45,"constructor":{"prototype":{"x":1}},"action":{"type":"END_PHASE"}}',
      "constructor/prototype",
    );
    add(enTurno, "{no es json", "JSON roto");
    add(
      enTurno,
      JSON.stringify({
        type: "action",
        ref: 46,
        action: { type: "END_PHASE" },
        relleno: "x".repeat(20_000),
      }),
      "JSON de 20 KB",
    );
    add(enTurno, new Uint8Array(20_000), "20 KB de bytes");
    add(enTurno, null, "null");
    add(enTurno, 12, "número");
    add(enTurno, [], "arreglo");
    add(enTurno, { type: "token" }, "tipo de servidor");
    // `ref` repetido: ambos rechazos devuelven el mismo actionRef
    add(fueraDeTurno, accion(777, ataque(propio, ajeno) as Action), "ref repetido (1)");
    add(fueraDeTurno, accion(777, ataque(propio, ajeno) as Action), "ref repetido (2)");
    // Espectador
    add("e1", accion(50, { type: "END_PHASE" }), "espectador actúa");
    add("e1", accion(51, ataque(propio, ajeno) as Action), "espectador ataca");
    // Conexión que no existe
    add("fantasma", accion(1, { type: "END_PHASE" }), "conexión desconocida");
    return L;
  }

  it("son 40 y ninguno cambia el estado completo, la seq ni el rngState", () => {
    const m = enCurso();
    const lista = mensajes(m);
    expect(lista.length).toBeGreaterThanOrEqual(40);
    for (const { quien, msg, etiqueta } of lista) {
      const antes = structuredClone(completo(m));
      const seq = m.nucleo.instantanea().seq;
      const guardados = m.repo.guardados.length;
      m.reloj.avanzar(100); // sin pasar del límite de tasa: aquí se prueba la validación
      m.nucleo.recibir(quien, msg);
      expect(m.nucleo.instantanea().seq, etiqueta).toBe(seq);
      expect(m.repo.guardados.length, etiqueta).toBe(guardados);
      expect(completo(m), etiqueta).toEqual(antes);
      expect(completo(m).rngState, etiqueta).toEqual(antes.rngState);
    }
  });

  it("cada rechazo vuelve solo al emisor, con un código de SPEC-ARQ-002 §5", () => {
    const m = enCurso();
    for (const { quien, msg, etiqueta } of mensajes(m)) {
      m.salida.limpiar();
      m.reloj.avanzar(100);
      m.nucleo.recibir(quien, msg);
      const emisor = m.salida.de(quien);
      if (quien === "fantasma") {
        expect(m.salida.enviados, etiqueta).toEqual([]);
        continue;
      }
      expect(emisor, etiqueta).toHaveLength(1);
      const r = emisor[0];
      expect(r?.type, etiqueta).toBe("error");
      if (r?.type === "error") {
        expect(CODIGOS.has(r.code), `${etiqueta}: ${r.code}`).toBe(true);
        expect(r.message.length).toBeGreaterThan(0);
      }
      // Nadie más oyó nada.
      for (const otro of ["c1", "c2", "c3", "e1"]) {
        if (otro !== quien) expect(m.salida.de(otro), `${etiqueta} -> ${otro}`).toEqual([]);
      }
    }
  });

  it("el ref repetido devuelve el mismo actionRef en cada rechazo", () => {
    const m = enCurso();
    const lista = mensajes(m).filter((x) => x.etiqueta.startsWith("ref repetido"));
    const refs: unknown[] = [];
    for (const { quien, msg } of lista) {
      m.salida.limpiar();
      m.reloj.avanzar(100);
      m.nucleo.recibir(quien, msg);
      const e = m.salida.ultimo(quien, "error");
      refs.push(e?.actionRef);
      expect(e?.code).toBe("NOT_YOUR_TURN");
    }
    expect(refs).toEqual([777, 777]);
  });

  it("el motor sigue aceptando jugadas válidas después de la avalancha", () => {
    const m = enCurso();
    for (const { quien, msg } of mensajes(m)) {
      m.reloj.avanzar(100);
      m.nucleo.recibir(quien, msg);
    }
    const seq = m.nucleo.instantanea().seq;
    const hecho = jugarConBots(m, CONNS, 3);
    expect(hecho).toBeGreaterThan(0);
    expect(m.nucleo.instantanea().seq).toBeGreaterThan(seq);
  });

  it("acciones tras GAME_OVER: INVALID_ACTION, nada cambia", () => {
    const m = montar({ semilla: 3 });
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    jugarConBots(m, { c1: "j1", c2: "j2" }, 20_000);
    expect(completo(m).status).toBe("GAME_OVER");
    const antes = structuredClone(completo(m));
    const seq = m.nucleo.instantanea().seq;
    const intentos: Action[] = [
      { type: "END_PHASE" },
      { type: "SET_READY", ready: true },
      { type: "START_GAME" },
      { type: "PLACE", territory: "x", count: 1 },
      { type: "ATTACK", from: "a", to: "b", dice: 1 },
    ];
    for (const [i, a] of intentos.entries()) {
      for (const c of ["c1", "c2"]) {
        m.salida.limpiar();
        m.reloj.avanzar(100);
        m.nucleo.recibir(c, accion(i, a));
        expect(m.salida.de(c)).toEqual([
          { type: "error", code: "INVALID_ACTION", message: expect.any(String), actionRef: i },
        ]);
      }
    }
    expect(m.nucleo.instantanea().seq).toBe(seq);
    expect(completo(m)).toEqual(antes);
  });
});

describe("hostil: propiedades con fast-check", () => {
  /** Valores para campos de acciones: reales, cercanos a reales y basura. */
  function generador(m: Montaje) {
    const estado = completo(m);
    const territorios = Object.keys(estado.territories);
    const cartas = Object.values(estado.hands)
      .flat()
      .map((c) => c.id);
    const raro = fc.constantFrom<unknown>(
      -1,
      0,
      1,
      2,
      3,
      1.5,
      NaN,
      Infinity,
      -Infinity,
      2 ** 53 - 1,
      2 ** 53,
      -(2 ** 53 - 1),
      "",
      "__proto__",
      "constructor",
      "neutral",
      "j1",
      "j2",
      "j9",
      null,
      undefined,
      true,
      [],
      {},
    );
    const valor = fc.oneof(
      fc.constantFrom<unknown>(...territorios.slice(0, 30)),
      fc.constantFrom<unknown>(...(cartas.length > 0 ? cartas : ["c-x"])),
      raro,
      fc.integer({ min: -3, max: 12 }),
      fc.string({ maxLength: 8 }),
    );
    const tipos = [
      "SET_READY",
      "PICK_COLOR",
      "UPDATE_CONFIG",
      "START_GAME",
      "ADD_BOT",
      "REMOVE_PLAYER",
      "CLAIM",
      "PLACE",
      "PLACE_NEUTRAL",
      "CONFIRM_PLACEMENT",
      "CHOOSE_HQ",
      "DEFEND",
      "TRADE_CARDS",
      "ATTACK",
      "AUTO_ATTACK",
      "MOVE_AFTER_CONQUEST",
      "FORTIFY",
      "END_PHASE",
      "NO_EXISTE",
      "__proto__",
    ];
    const campos = [
      "territory",
      "from",
      "to",
      "count",
      "dice",
      "stopAt",
      "cardIds",
      "ready",
      "color",
      "player",
    ];
    const accionArb = fc
      .record({
        type: fc.constantFrom<unknown>(...tipos),
        extras: fc.array(fc.tuple(fc.constantFrom(...campos), valor), { maxLength: 4 }),
      })
      .map(({ type, extras }) => ({ type, ...Object.fromEntries(extras) }));
    const mensaje = fc.oneof(
      fc.record({
        type: fc.constant("action"),
        ref: fc.oneof(fc.integer({ min: -2, max: 2 ** 31 + 2 }), raro),
        action: accionArb,
      }),
      fc.record({ type: fc.constant("resync") }),
      fc.anything(),
      fc.string({ maxLength: 120 }),
      fc.json().map((j) => j),
      fc.uint8Array({ maxLength: 64 }),
      // Marcador: se sustituye por una acción válida del jugador en turno (así también se acepta algo).
      fc.nat().map((n) => ({ __valida: n })),
    );
    return fc.record({
      quien: fc.constantFrom("c1", "c2", "c3", "e1", "nadie"),
      msg: mensaje,
    });
  }

  /** Decodifica como lo hace el núcleo: texto y bytes se parsean; un objeto se usa tal cual. */
  function decodificar(msg: unknown): unknown {
    if (typeof msg === "string") return safeParse(msg);
    if (msg instanceof Uint8Array) return safeParse(new TextDecoder().decode(msg));
    return msg;
  }

  /** Oráculo: ¿aceptaría el motor este mensaje de `jugador` con el estado `antes`? */
  function motorAcepta(
    antes: GameState,
    jugador: PlayerId | undefined,
    msg: unknown,
    ahora: number,
  ): boolean {
    if (jugador === undefined || antes.status === "GAME_OVER") return false;
    const v = validarMensaje(decodificar(msg));
    if (!v.ok || v.mensaje.type !== "action") return false;
    try {
      return applyAction(
        structuredClone(antes),
        jugador,
        v.mensaje.action,
        restoreRng(antes.rngState),
        ahora,
      ).ok;
    } catch {
      return false;
    }
  }

  it("el núcleo nunca lanza y el estado solo cambia con acciones que el motor acepta", () => {
    const m = enCurso(11);
    let aceptadas = 0;
    let rechazadas = 0;
    fc.assert(
      fc.property(generador(m), (entrada) => {
        let msg: unknown = entrada.msg;
        let quien: string = entrada.quien;
        const antes = structuredClone(completo(m));
        const seq = m.nucleo.instantanea().seq;
        m.reloj.avanzar(100);
        if (typeof msg === "object" && msg !== null && "__valida" in msg) {
          const t = turnos(m);
          const validas = validActions(antes, t.yoEnTurno);
          quien = t.enTurno;
          msg = accion(
            5,
            validas[(msg as { __valida: number }).__valida % Math.max(1, validas.length)] as Action,
          );
        }
        const esperado = motorAcepta(antes, CONNS[quien], msg, m.reloj.ahora());
        // El mensaje puede no ser un `MensajeCliente`: es justo lo que se prueba.
        expect(() => m.nucleo.recibir(quien, msg)).not.toThrow();
        const cambio = m.nucleo.instantanea().seq !== seq;
        expect(cambio).toBe(esperado);
        if (cambio) {
          aceptadas++;
          expect(m.nucleo.instantanea().seq).toBe(seq + 1);
          expect(completo(m)).not.toEqual(antes);
        } else {
          rechazadas++;
          expect(completo(m)).toEqual(antes); // incluye rngState
        }
      }),
      { numRuns: 1500, seed: 20261207 },
    );
    expect(aceptadas + rechazadas).toBe(1500);
    expect(aceptadas).toBeGreaterThan(30);
    expect(rechazadas).toBeGreaterThan(900);
  });

  it("cuando el estado no cambia, tampoco cambia el rngState (con mensajes ya válidos para el emisor)", () => {
    const m = enCurso(11);
    fc.assert(
      fc.property(generador(m), ({ quien, msg }) => {
        const antes = JSON.stringify(completo(m).rngState);
        const seq = m.nucleo.instantanea().seq;
        m.reloj.avanzar(100);
        m.nucleo.recibir(quien, msg);
        if (m.nucleo.instantanea().seq === seq) {
          expect(JSON.stringify(completo(m).rngState)).toBe(antes);
        }
      }),
      { numRuns: 800, seed: 7 },
    );
  });

  it("las acciones válidas que sí acepta el motor se aplican y suben la seq exactamente en uno", () => {
    const m = enCurso(11);
    const { enTurno, yoEnTurno } = turnos(m);
    const validas = validActions(completo(m), yoEnTurno);
    expect(validas.length).toBeGreaterThan(0);
    const seq = m.nucleo.instantanea().seq;
    m.nucleo.recibir(enTurno, accion(1, validas[0] as Action));
    expect(m.nucleo.instantanea().seq).toBe(seq + 1);
  });
});

function safeParse(t: string): unknown {
  try {
    return JSON.parse(t);
  } catch {
    return undefined;
  }
}
