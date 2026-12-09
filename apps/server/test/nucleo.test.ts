import { describe, expect, it, vi } from "vitest";
import {
  MAX_PAYLOAD_BYTES,
  applyAction as motorReal,
  createRng,
  type Action,
  type ApplyResult,
} from "@territorios/shared";
import { NucleoSala } from "../src/rooms/NucleoSala";
import { CIERRE, type Motor } from "../src/rooms/tipos";
import {
  RelojFalso,
  RepoEspia,
  SalidaEspia,
  accion,
  clavesPresentes,
  configDePrueba,
  entrar,
  jugarConBots,
  montar,
} from "./ayudas";

const PROHIBIDAS = new Set([
  "deck",
  "seed",
  "rngState",
  "hands",
  "missions",
  "pendingHqChoices",
  "hidden",
]);

describe("NucleoSala: entrada de jugadores", () => {
  it("SPEC-ARQ-001: el anfitrión entra, recibe sync con you = j1 y su token", () => {
    const m = montar();
    const r = entrar(m, "c1", "Ana");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rol).toBe("player");
    expect(r.player).toBe("j1");
    expect(r.token).toMatch(/^[0-9a-f]{32}$/);

    const sync = m.salida.ultimo("c1", "sync");
    expect(sync?.you).toEqual({ role: "player", player: "j1" });
    expect(sync?.state.status).toBe("LOBBY");
    expect(sync?.state.players["j1"]?.isHost).toBe(true);
    expect(sync?.t).toBe(m.reloj.ahora());
    // Los jugadores reciben además su parte privada; nada más.
    expect(m.salida.tipos("c1")).toEqual(["sync", "private"]);
  });

  it("dos entradas más son j2 y j3; la cuarta con maxPlayers 3 es GAME_FULL", () => {
    const m = montar({ config: { maxPlayers: 3 } });
    const a = entrar(m, "c1", "Ana");
    const b = entrar(m, "c2", "Beto");
    const c = entrar(m, "c3", "Cami");
    const d = entrar(m, "c4", "Dani");
    expect(a.ok && a.player).toBe("j1");
    expect(b.ok && b.player).toBe("j2");
    expect(c.ok && c.player).toBe("j3");
    expect(d).toEqual({ ok: false, error: "GAME_FULL" });
    expect(m.nucleo.conectados).toBe(3);
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1", "j2", "j3"]);
  });

  it("un asiento nuevo no es el anfitrión y recibe un color distinto", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    const { players } = m.nucleo.instantanea().estado;
    expect(players["j2"]?.isHost).toBe(false);
    expect(players["j1"]?.color).not.toBe(players["j2"]?.color);
  });

  it("cada entrada de un jugador nuevo difunde events a los demás con un seq correlativo", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    entrar(m, "c2", "Beto");
    const ev = m.salida.ultimo("c1", "events");
    expect(ev?.seq).toBe(m.nucleo.instantanea().seq);
    expect(ev?.state.players["j2"]?.name).toBe("Beto");
    // El que entra recibe sync, no events.
    expect(m.salida.tipos("c2")).toEqual(["sync", "private"]);
    expect(m.salida.ultimo("c2", "sync")?.seq).toBe(ev?.seq);
  });

  it("nombres de humanos repetidos se desambiguan con ' 2', ' 3'…", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Ana");
    entrar(m, "c3", " ana ");
    entrar(m, "c4", "Ana");
    const nombres = Object.values(m.nucleo.instantanea().estado.players).map((p) => p.name);
    expect(nombres).toEqual(["Ana", "Ana 2", "ana 3", "Ana 4"]);
  });

  it("el sufijo no hace pasar el nombre de 20 caracteres", () => {
    const m = montar();
    const largo = "x".repeat(20);
    entrar(m, "c1", largo);
    entrar(m, "c2", largo);
    entrar(m, "c3", largo);
    const nombres = Object.values(m.nucleo.instantanea().estado.players).map((p) => p.name);
    expect(nombres).toEqual([largo, "x".repeat(18) + " 2", "x".repeat(18) + " 3"]);
    for (const n of nombres) expect(Array.from(n).length).toBeLessThanOrEqual(20);
  });

  it("los caracteres de control se eliminan del nombre", () => {
    const m = montar();
    entrar(m, "c1", "A\u0000na");
    expect(m.nucleo.instantanea().estado.players["j1"]?.name).toBe("Ana");
  });

  it("nombre inválido (vacío, solo control o demasiado largo) es INVALID_ACTION", () => {
    const m = montar();
    for (const [i, nombre] of ["", "   ", "\u0000\u0007", "y".repeat(21)].entries()) {
      expect(entrar(m, "cx" + i, nombre)).toEqual({ ok: false, error: "INVALID_ACTION" });
    }
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual([]);
  });

  it("opciones basura son INVALID_ACTION y no lanzan", () => {
    const m = montar();
    const malas: unknown[] = [
      null,
      5,
      { nombre: 3 },
      { nombre: "A", token: 1 },
      { nombre: "A", rol: "dios" },
    ];
    for (const [i, o] of malas.entries()) {
      expect(m.nucleo.unirse("c" + i, o as never)).toEqual({ ok: false, error: "INVALID_ACTION" });
    }
  });

  it("la misma conexión no puede entrar dos veces", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    expect(entrar(m, "c1", "Ana")).toEqual({ ok: false, error: "INVALID_ACTION" });
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1"]);
  });

  it("comprobarUnirse no cambia nada y coincide con unirse", () => {
    const m = montar({ config: { maxPlayers: 2 } });
    const antes = m.nucleo.instantanea();
    expect(m.nucleo.comprobarUnirse({ nombre: "Ana" })).toBeNull();
    expect(m.nucleo.instantanea()).toEqual(antes);
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    expect(m.nucleo.comprobarUnirse({ nombre: "Cami" })).toBe("GAME_FULL");
  });

  it("el servidor guarda solo el hash del token", () => {
    const m = montar();
    const r = entrar(m, "c1", "Ana");
    if (!r.ok) throw new Error("no entró");
    expect(JSON.stringify(m.repo.ultimo)).not.toContain(r.token);
    expect(m.repo.ultimo?.asientos).toEqual([
      { player: "j1", tokenHash: expect.stringMatching(/^[0-9a-f]{64}$/), bot: false },
    ]);
  });
});

describe("NucleoSala: acciones y seq", () => {
  function conTres() {
    const m = montar();
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    entrar(m, "c3", "Cami");
    m.salida.limpiar();
    return m;
  }

  it("seq correlativo tras SET_READY, PICK_COLOR y UPDATE_CONFIG, y sin saltos tras un rechazo", () => {
    const m = conTres();
    const s0 = m.nucleo.instantanea().seq;

    m.nucleo.recibir("c2", accion(1, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().seq).toBe(s0 + 1);
    m.nucleo.recibir("c2", accion(2, { type: "PICK_COLOR", color: "orange" }));
    expect(m.nucleo.instantanea().seq).toBe(s0 + 2);
    m.nucleo.recibir("c1", accion(3, { type: "UPDATE_CONFIG", config: { showOdds: false } }));
    expect(m.nucleo.instantanea().seq).toBe(s0 + 3);

    // Rechazo: j2 no es el anfitrión.
    m.salida.limpiar();
    m.nucleo.recibir("c2", accion(4, { type: "UPDATE_CONFIG", config: { showOdds: true } }));
    expect(m.nucleo.instantanea().seq).toBe(s0 + 3);
    // ...y la siguiente acción sigue en s0 + 4.
    m.nucleo.recibir("c3", accion(5, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().seq).toBe(s0 + 4);

    // Los events difundidos llevan los seq correlativos.
    const seqs = m.salida.de("c1").flatMap((x) => (x.type === "events" ? [x.seq] : []));
    expect(seqs).toEqual([s0 + 4]);
  });

  it("el seq de los events difundidos no tiene saltos a lo largo de varias acciones", () => {
    const m = conTres();
    const acciones: [string, Action][] = [
      ["c1", { type: "SET_READY", ready: true }],
      ["c2", { type: "START_GAME" }], // rechazada
      ["c2", { type: "SET_READY", ready: true }],
      ["c3", { type: "PICK_COLOR", color: "orange" }],
      ["c3", { type: "PICK_COLOR", color: "orange" }], // rechazada o sin efecto
      ["c3", { type: "SET_READY", ready: true }],
    ];
    for (const [i, [c, a]] of acciones.entries()) m.nucleo.recibir(c, accion(i, a));
    const seqs = m.salida.de("c1").flatMap((x) => (x.type === "events" ? [x.seq] : []));
    for (let i = 1; i < seqs.length; i++) expect(seqs[i]).toBe((seqs[i - 1] as number) + 1);
    expect(seqs[seqs.length - 1]).toBe(m.nucleo.instantanea().seq);
  });

  it("cada acción aceptada difunde events con el estado público y los eventos del motor", () => {
    const m = conTres();
    m.nucleo.recibir("c2", accion(7, { type: "PICK_COLOR", color: "orange" }));
    for (const c of ["c1", "c2", "c3"]) {
      const ev = m.salida.ultimo(c, "events");
      expect(ev?.seq).toBe(m.nucleo.instantanea().seq);
      expect(ev?.state.players["j2"]?.color).toBe("orange");
    }
  });

  it("un rechazo responde error con actionRef solo al emisor y no toca el estado", () => {
    const m = conTres();
    const antes = m.nucleo.instantanea();
    m.nucleo.recibir("c2", accion(9, { type: "START_GAME" }));
    expect(m.salida.de("c2")).toEqual([
      { type: "error", code: "NOT_HOST", message: expect.any(String), actionRef: 9 },
    ]);
    expect(m.salida.de("c1")).toEqual([]);
    expect(m.salida.de("c3")).toEqual([]);
    expect(m.nucleo.instantanea()).toEqual(antes);
  });

  it("los mensajes de error van en español", () => {
    const m = conTres();
    m.nucleo.recibir("c2", accion(9, { type: "START_GAME" }));
    expect(m.salida.ultimo("c2", "error")?.message).toBe("Solo el anfitrión puede hacer eso.");
  });

  it("(d) un `player` falso dentro del mensaje se ignora: el asiento sale de la conexión", () => {
    const m = conTres();
    const antes = m.nucleo.instantanea();
    // Dentro de la acción y en la raíz del mensaje.
    m.nucleo.recibir("c1", {
      type: "action",
      ref: 1,
      action: { type: "SET_READY", ready: true, player: "j2" },
    });
    m.nucleo.recibir("c1", {
      type: "action",
      ref: 2,
      player: "j2",
      action: { type: "SET_READY", ready: true },
    });
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(m.nucleo.instantanea().estado.players["j2"]?.ready).toBe(false);
    expect(m.salida.tipos("c1")).toEqual(["error", "error"]);
    expect(m.salida.de("c2")).toEqual([]);
    // Una acción válida de c1 afecta a j1, no a otro asiento.
    m.nucleo.recibir("c1", accion(3, { type: "SET_READY", ready: true }));
    const { players } = m.nucleo.instantanea().estado;
    expect(players["j1"]?.ready).toBe(true);
    expect(players["j2"]?.ready).toBe(false);
  });

  it("una acción de un asiento ajeno (REMOVE_PLAYER de un no anfitrión) no cambia nada", () => {
    const m = conTres();
    const antes = m.nucleo.instantanea();
    m.nucleo.recibir("c2", accion(1, { type: "REMOVE_PLAYER", player: "j3" }));
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(m.salida.ultimo("c2", "error")?.code).toBe("NOT_HOST");
  });

  it("mensajes malformados responden error al emisor (con actionRef solo si el ref es válido)", () => {
    const m = conTres();
    const antes = m.nucleo.instantanea();
    const malos: unknown[] = [
      null,
      undefined,
      42,
      "no es json",
      "[]",
      [],
      {},
      { type: "chat", text: "hola" },
      { type: "action" },
      { type: "action", ref: -1, action: { type: "START_GAME" } },
      { type: "action", ref: 1, action: { type: "NOPE" } },
      { type: "action", ref: 1, action: { type: "SET_READY", ready: "sí" } },
    ];
    for (const x of malos) m.nucleo.recibir("c2", x);
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(m.salida.tipos("c2")).toEqual(malos.map(() => "error"));
    expect(m.salida.de("c1")).toEqual([]);
    const refs = m.salida
      .de("c2")
      .flatMap((x) => (x.type === "error" && x.actionRef !== undefined ? [x.actionRef] : []));
    expect(refs).toEqual([1, 1]);
  });

  it("acepta un mensaje como texto JSON y como bytes", () => {
    const m = conTres();
    m.nucleo.recibir("c2", JSON.stringify(accion(1, { type: "SET_READY", ready: true })));
    expect(m.nucleo.instantanea().estado.players["j2"]?.ready).toBe(true);
    m.nucleo.recibir(
      "c2",
      new TextEncoder().encode(JSON.stringify(accion(2, { type: "SET_READY", ready: false }))),
    );
    expect(m.nucleo.instantanea().estado.players["j2"]?.ready).toBe(false);
  });

  it("una conexión desconocida se ignora sin lanzar", () => {
    const m = conTres();
    const antes = m.nucleo.instantanea();
    m.nucleo.recibir("fantasma", accion(1, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(m.salida.enviados).toEqual([]);
  });
});

describe("NucleoSala: MAX_PAYLOAD_BYTES antes de parsear o validar", () => {
  it("un texto mayor que el máximo se rechaza sin parsearlo", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    const parse = vi.spyOn(JSON, "parse");
    const grande = JSON.stringify({
      ...(accion(1, { type: "SET_READY", ready: true }) as object),
      relleno: "a".repeat(MAX_PAYLOAD_BYTES),
    });
    // JSON perfectamente válido, pero demasiado grande.
    m.nucleo.recibir("c1", grande);
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(m.salida.ultimo("c1", "error")?.code).toBe("INVALID_ACTION");
    expect(m.nucleo.instantanea().estado.players["j1"]?.ready).toBe(false);
  });

  it("cuenta bytes, no caracteres: texto multibyte que excede el límite se rechaza", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    // 3000 caracteres de 3 bytes = 9000 bytes > 8192 (aunque 3000 < 8192 caracteres).
    m.nucleo.recibir("c1", "€".repeat(3000));
    expect(m.salida.ultimo("c1", "error")?.code).toBe("INVALID_ACTION");
  });

  it("bytes o ArrayBuffer mayores que el máximo se rechazan", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    m.nucleo.recibir("c1", new Uint8Array(MAX_PAYLOAD_BYTES + 1));
    m.nucleo.recibir("c1", new ArrayBuffer(MAX_PAYLOAD_BYTES + 1));
    expect(m.salida.tipos("c1")).toEqual(["error", "error"]);
  });

  it("un objeto cuya serialización excede el máximo se rechaza; uno normal pasa", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    m.nucleo.recibir("c1", {
      type: "action",
      ref: 1,
      action: { type: "SET_READY", ready: true },
      x: "a".repeat(MAX_PAYLOAD_BYTES),
    });
    const e = m.salida.ultimo("c1", "error");
    expect(e?.code).toBe("INVALID_ACTION");
    m.nucleo.recibir("c1", accion(2, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().estado.players["j1"]?.ready).toBe(true);
  });

  it("objetos cíclicos u hostiles no lanzan", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    const ciclo: Record<string, unknown> = { type: "action" };
    ciclo["yo"] = ciclo;
    const hostil = {
      get type(): string {
        throw new Error("getter");
      },
    };
    const proxy = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error("proxy");
        },
      },
    );
    expect(() => {
      m.nucleo.recibir("c1", ciclo);
      m.nucleo.recibir("c1", hostil);
      m.nucleo.recibir("c1", proxy);
    }).not.toThrow();
  });
});

describe("NucleoSala: el motor falla (try/catch)", () => {
  it("(e) un motor que lanza deja estado y RNG igual y la sala sigue respondiendo", () => {
    let lanzar = true;
    const motor: Motor = {
      applyAction(state, ...resto) {
        if (lanzar) {
          // Un motor roto: muta lo que recibe y revienta.
          state.hands["j1"] = [];
          state.rngState = [1, 2, 3, 4];
          state.status = "GAME_OVER";
          throw new Error("motor roto");
        }
        return motorReal(state, ...resto);
      },
    };
    const registro = vi.fn();
    const salida = new SalidaEspia();
    const repo = new RepoEspia();
    const nucleo = new NucleoSala({
      codigo: "ABC234",
      config: configDePrueba(),
      semilla: 7,
      reloj: new RelojFalso(),
      salida,
      repo,
      motor,
      registro,
    });
    salida.conectar("c1", "c2");
    nucleo.unirse("c1", { nombre: "Ana" });
    nucleo.unirse("c2", { nombre: "Beto" });
    const antes = nucleo.instantanea();
    const guardadosAntes = repo.guardados.length;
    const rngAntes = repo.ultimo?.estado.rngState;
    expect(rngAntes).toEqual(createRng(7).getState());
    salida.limpiar();

    nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    expect(registro).toHaveBeenCalledTimes(1);
    expect(salida.de("c1")).toEqual([
      { type: "error", code: "INVALID_ACTION", message: expect.any(String), actionRef: 1 },
    ]);
    expect(salida.de("c2")).toEqual([]);
    expect(nucleo.instantanea()).toEqual(antes);
    expect(repo.guardados.length).toBe(guardadosAntes);

    // La sala sigue funcionando y el estado guardado conserva el RNG original.
    lanzar = false;
    nucleo.recibir("c1", accion(2, { type: "SET_READY", ready: true }));
    expect(nucleo.instantanea().seq).toBe(antes.seq + 1);
    expect(repo.ultimo?.estado.rngState).toEqual(rngAntes);
    expect(repo.ultimo?.estado.status).toBe("LOBBY");
    expect(repo.ultimo?.estado.hands).toEqual({});
  });

  it("al motor se le pasa el RNG restaurado de state.rngState y now = reloj.ahora()", () => {
    const llamadas: { rng: number[]; now: number; jugador: string }[] = [];
    const motor: Motor = {
      applyAction(state, jugador, _accion, rng, now): ApplyResult {
        llamadas.push({ rng: rng.getState(), now, jugador });
        return { ok: true, state, events: [], privateEvents: [] };
      },
    };
    const m = montar({ motor, semilla: 99 });
    entrar(m, "c1", "Ana");
    m.reloj.avanzar(1234);
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    expect(llamadas).toEqual([
      { rng: createRng(99).getState(), now: m.reloj.ahora(), jugador: "j1" },
    ]);
  });

  it("GAME_OVER deja la sala viva pero sin aceptar acciones", () => {
    let llamadas = 0;
    const motor: Motor = {
      applyAction(state): ApplyResult {
        llamadas++;
        return {
          ok: true,
          state: { ...state, status: "GAME_OVER" },
          events: [],
          privateEvents: [],
        };
      },
    };
    const m = montar({ motor });
    entrar(m, "c1", "Ana");
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().estado.status).toBe("GAME_OVER");
    const seq = m.nucleo.instantanea().seq;
    m.salida.limpiar();
    m.nucleo.recibir("c1", accion(2, { type: "SET_READY", ready: false }));
    expect(llamadas).toBe(1);
    expect(m.salida.ultimo("c1", "error")).toMatchObject({ code: "INVALID_ACTION", actionRef: 2 });
    expect(m.nucleo.instantanea().seq).toBe(seq);
    // Sigue viva: resync responde y la sala se resume como terminada.
    m.nucleo.recibir("c1", { type: "resync" });
    expect(m.salida.ultimo("c1", "sync")?.state.status).toBe("GAME_OVER");
    expect(m.nucleo.resumen().fase).toBe("terminada");
  });

  it("si el repositorio lanza, se registra, el primer asiento se rechaza (M-1) y la sala sigue", () => {
    const registro = vi.fn();
    const salida = new SalidaEspia();
    const repo = {
      guardar: () => {
        throw new Error("disco lleno");
      },
    };
    const nucleo = new NucleoSala({
      codigo: "ABC234",
      config: configDePrueba(),
      semilla: 1,
      reloj: new RelojFalso(),
      salida,
      repo,
      registro,
    });
    salida.conectar("c1");
    expect(nucleo.unirse("c1", { nombre: "Ana" }).ok).toBe(false);
    expect(registro).toHaveBeenCalled();
    expect(nucleo.instantanea().seq).toBe(0);
    expect(nucleo.resumen().jugadores).toBe(0);
  });

  it("el estado se guarda antes de transmitirse", () => {
    const orden: string[] = [];
    const salida = new SalidaEspia(orden);
    const repo = new RepoEspia(orden);
    const nucleo = new NucleoSala({
      codigo: "ABC234",
      config: configDePrueba(),
      semilla: 1,
      reloj: new RelojFalso(),
      salida,
      repo,
    });
    salida.conectar("c1", "c2");
    nucleo.unirse("c1", { nombre: "Ana" });
    nucleo.unirse("c2", { nombre: "Beto" });
    orden.length = 0;
    nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    expect(orden.slice(0, 3)).toEqual(["guardar", "enviar:private", "enviar:private"]);
    expect(orden[3]).toBe("difundir:events");
    expect(repo.ultimo?.seq).toBe(nucleo.instantanea().seq);
  });
});

describe("NucleoSala: asientos y tokens", () => {
  it("una segunda conexión con el mismo token reemplaza a la primera", () => {
    const m = montar();
    const a = entrar(m, "c1", "Ana");
    if (!a.ok) throw new Error();
    entrar(m, "c2", "Beto");
    m.salida.limpiar();
    const seq0 = m.nucleo.instantanea().seq;

    const r = entrar(m, "c9", "Ana", a.token);
    expect(r).toEqual({ ok: true, token: a.token, rol: "player", player: "j1" });
    expect(m.salida.expulsados).toEqual([
      { conn: "c1", codigo: CIERRE.REEMPLAZADA, motivo: expect.any(String) },
    ]);
    expect(m.salida.ultimo("c9", "sync")?.you).toEqual({ role: "player", player: "j1" });
    expect(m.salida.tipos("c9")).toEqual(["sync", "private"]);
    // Seguía conectada: no hay cambio visible ni seq nuevo.
    expect(m.nucleo.instantanea().seq).toBe(seq0);
    expect(m.nucleo.conectados).toBe(2);

    // La conexión vieja ya no actúa, y su cierre tardío no desconecta al asiento.
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().estado.players["j1"]?.ready).toBe(false);
    m.nucleo.salir("c1", false);
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("connected");
    // La nueva sí actúa.
    m.nucleo.recibir("c9", accion(2, { type: "SET_READY", ready: true }));
    expect(m.nucleo.instantanea().estado.players["j1"]?.ready).toBe(true);
  });

  it("un token no sirve para otra sala ni para otro asiento", () => {
    const a = montar({ codigo: "AAAAAA" });
    const b = montar({ codigo: "BBBBBB" });
    const ra = entrar(a, "c1", "Ana");
    entrar(b, "c1", "Zeta");
    if (!ra.ok) throw new Error();
    // El token de A en B (lobby) es desconocido: cuenta como entrada nueva (j2), no como j1.
    const r = entrar(b, "c2", "Intruso", ra.token);
    expect(r.ok && r.player).toBe("j2");
    expect(b.nucleo.instantanea().estado.players["j1"]?.name).toBe("Zeta");
    // En una partida empezada, un token ajeno no da asiento: se entra como espectador.
    b.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    b.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    b.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    expect(b.nucleo.instantanea().estado.status).not.toBe("LOBBY");
    expect(entrar(b, "c3", "Otro", ra.token)).toEqual({
      ok: true,
      token: "",
      rol: "spectator",
      player: null,
    });
    expect(Object.keys(b.nucleo.instantanea().estado.players)).toEqual(["j1", "j2"]);
  });

  it("un token de otro asiento de la misma sala solo da su propio asiento", () => {
    const m = montar();
    const a = entrar(m, "c1", "Ana");
    const b = entrar(m, "c2", "Beto");
    if (!a.ok || !b.ok) throw new Error();
    expect(a.token).not.toBe(b.token);
    const r = entrar(m, "c3", "Beto", b.token);
    expect(r.ok && r.player).toBe("j2");
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("connected");
  });

  it("tokens inventados no dan asiento en una partida empezada (entran como espectadores)", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    expect(m.nucleo.instantanea().estado.status).not.toBe("LOBBY");
    for (const [i, t] of ["", "0".repeat(32), "x", "a".repeat(10_000)].entries()) {
      expect(entrar(m, "cx" + i, "Colado", t)).toEqual({
        ok: true,
        token: "",
        rol: "spectator",
        player: null,
      });
    }
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1", "j2"]);
    expect(m.nucleo.instantanea().estado.spectators).toBe(4);
  });

  it("nadie entra como jugador a una partida empezada sin su token, pero con él sí", () => {
    const m = montar();
    const a = entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    if (!a.ok) throw new Error();
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    // Sin token: solo se puede mirar (allowSpectators), nunca ocupar un asiento libre.
    expect(m.nucleo.comprobarUnirse({ nombre: "Cami", rol: "player" })).toBeNull();
    expect(entrar(m, "c3", "Cami")).toEqual({
      ok: true,
      token: "",
      rol: "spectator",
      player: null,
    });
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1", "j2"]);
    m.nucleo.salir("c3", true);

    // Ana se cae y vuelve con su token.
    m.nucleo.salir("c1", false);
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("reconnecting");
    m.salida.limpiar();
    const v = entrar(m, "c4", "Ana", a.token);
    expect(v.ok && v.player).toBe("j1");
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("connected");
    // Recibe sync + private (con su mano y misión).
    expect(m.salida.tipos("c4")).toEqual(["sync", "private"]);
    // Los demás ven el evento de reconexión.
    expect(m.salida.ultimo("c2", "events")?.events).toEqual([
      { type: "PLAYER_CONNECTION", player: "j1", status: "connected" },
    ]);
  });

  it("salir sin consentir en el lobby conserva el asiento (reconnecting) y se puede recuperar", () => {
    const m = montar();
    const a = entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    if (!a.ok) throw new Error();
    m.salida.limpiar();
    m.nucleo.salir("c1", false);
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("reconnecting");
    expect(m.salida.ultimo("c2", "events")?.events).toEqual([
      { type: "PLAYER_CONNECTION", player: "j1", status: "reconnecting" },
    ]);
    const v = entrar(m, "c3", "Ana", a.token);
    expect(v.ok && v.player).toBe("j1");
  });

  it("salir a propósito en el lobby libera el asiento, invalida el token y traspasa la anfitrionía", () => {
    const m = montar();
    const a = entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    if (!a.ok) throw new Error();
    m.salida.limpiar();
    m.nucleo.salir("c1", true);
    const { players } = m.nucleo.instantanea().estado;
    expect(Object.keys(players)).toEqual(["j2"]);
    expect(players["j2"]?.isHost).toBe(true);
    expect(m.salida.ultimo("c2", "events")?.state.players["j2"]?.isHost).toBe(true);
    // El token de Ana ya no recupera nada: entra como asiento nuevo (j1 está libre otra vez)
    // y recibe un token distinto.
    const v = entrar(m, "c3", "Ana", a.token);
    expect(v.ok && v.player).toBe("j1");
    expect(v.ok && v.token).not.toBe(a.token);
  });

  it("salir a propósito con la partida empezada conserva el asiento", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    m.nucleo.salir("c2", true);
    expect(m.nucleo.instantanea().estado.players["j2"]?.connection).toBe("reconnecting");
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1", "j2"]);
  });

  it("REMOVE_PLAYER del anfitrión expulsa la conexión del jugador y borra su asiento", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    const b = entrar(m, "c2", "Beto");
    if (!b.ok) throw new Error();
    m.salida.limpiar();
    m.nucleo.recibir("c1", accion(1, { type: "REMOVE_PLAYER", player: "j2" }));
    expect(m.salida.expulsados).toEqual([
      { conn: "c2", codigo: CIERRE.QUITADO, motivo: expect.any(String) },
    ]);
    // Al quitado no se le manda nada más (ni private con datos de la partida).
    expect(m.salida.de("c2")).toEqual([]);
    expect(Object.keys(m.nucleo.instantanea().estado.players)).toEqual(["j1"]);
    expect(m.repo.ultimo?.asientos.map((s) => s.player)).toEqual(["j1"]);
    expect(m.nucleo.conectados).toBe(1);
    // c2 ya no existe para el núcleo.
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    expect(m.salida.de("c2")).toEqual([]);
    // Su token tampoco le devuelve el asiento.
    const v = entrar(m, "c3", "Beto", b.token);
    expect(v.ok && v.token).not.toBe(b.token);
  });

  it("ADD_BOT añade un bot con asiento sin token", () => {
    const m = montar();
    entrar(m, "c1", "Ana");
    m.nucleo.recibir("c1", accion(1, { type: "ADD_BOT" }));
    const { players } = m.nucleo.instantanea().estado;
    expect(players["j2"]).toMatchObject({ isBot: true, name: "Bot 1" });
    expect(m.repo.ultimo?.asientos).toEqual([
      { player: "j1", tokenHash: expect.any(String), bot: false },
      { player: "j2", tokenHash: null, bot: true },
    ]);
  });
});

describe("NucleoSala: espectadores", () => {
  function conDos(config = {}) {
    const m = montar({ config });
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    return m;
  }

  it("un espectador recibe sync (you = spectator), suma al contador y nunca recibe private", () => {
    const m = conDos();
    m.salida.limpiar();
    m.salida.conectar("e1");
    const r = m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    expect(r).toEqual({ ok: true, token: "", rol: "spectator", player: null });
    expect(m.salida.ultimo("e1", "sync")?.you).toEqual({ role: "spectator", player: null });
    expect(m.nucleo.instantanea().estado.spectators).toBe(1);
    expect(m.salida.ultimo("c1", "events")?.state.spectators).toBe(1);

    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("e1", { type: "resync" });
    m.nucleo.recibir("c1", accion(2, { type: "PICK_COLOR", color: "orange" }));
    expect(m.salida.tipos("e1")).not.toContain("private");
    expect(m.salida.tipos("e1")).toContain("events");
  });

  it("las acciones de un espectador se rechazan sin tocar nada", () => {
    const m = conDos();
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    m.salida.limpiar();
    const antes = m.nucleo.instantanea();
    m.nucleo.recibir("e1", accion(5, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("e1", accion(6, { type: "START_GAME" }));
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(m.salida.de("e1")).toEqual([
      { type: "error", code: "INVALID_ACTION", message: expect.any(String), actionRef: 5 },
      { type: "error", code: "INVALID_ACTION", message: expect.any(String), actionRef: 6 },
    ]);
    expect(m.salida.de("c1")).toEqual([]);
  });

  it("un espectador puede entrar a una partida empezada; al salir baja el contador", () => {
    const m = conDos();
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    m.salida.conectar("e1", "e2");
    expect(m.nucleo.unirse("e1", { nombre: "A", rol: "spectator" }).ok).toBe(true);
    expect(m.nucleo.unirse("e2", { nombre: "B", rol: "spectator" }).ok).toBe(true);
    expect(m.nucleo.instantanea().estado.spectators).toBe(2);
    m.nucleo.salir("e1", false);
    expect(m.nucleo.instantanea().estado.spectators).toBe(1);
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("connected");
  });

  it("con allowSpectators = false no entran espectadores", () => {
    const m = conDos({ allowSpectators: false });
    expect(m.nucleo.unirse("e1", { nombre: "A", rol: "spectator" })).toEqual({
      ok: false,
      error: "INVALID_ACTION",
    });
    expect(m.nucleo.instantanea().estado.spectators).toBe(0);
  });

  it("resync devuelve sync (y private a un jugador) solo al que lo pide", () => {
    const m = conDos();
    m.salida.limpiar();
    m.nucleo.recibir("c2", { type: "resync" });
    expect(m.salida.tipos("c2")).toEqual(["sync", "private"]);
    expect(m.salida.de("c1")).toEqual([]);
    expect(m.salida.ultimo("c2", "sync")?.you).toEqual({ role: "player", player: "j2" });
  });
});

describe("NucleoSala: privacidad (foco de revisión 1)", () => {
  /** Tres jugadores en misiones secretas y partida empezada, más un espectador. */
  function partida() {
    const m = montar({ config: { mapId: "mundo", mode: { type: "secret-missions" } } });
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    entrar(m, "c3", "Cami");
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    for (const [i, c] of ["c1", "c2", "c3"].entries()) {
      m.nucleo.recibir(c, accion(i, { type: "SET_READY", ready: true }));
    }
    m.nucleo.recibir("c1", accion(10, { type: "START_GAME" }));
    return m;
  }

  const CONNS = { c1: "j1", c2: "j2", c3: "j3" };

  /** La partida ya pasó la preparación y lleva un buen número de turnos. */
  function partidaEnCurso() {
    const m = partida();
    jugarConBots(m, CONNS, 400);
    return m;
  }

  it("la partida empieza y llega a IN_TURN con bots (sanidad de la prueba)", () => {
    expect(partida().nucleo.instantanea().estado.status).toBe("SETUP_PLACE");
    const m = partidaEnCurso();
    expect(m.nucleo.instantanea().estado.status).toBe("IN_TURN");
    expect(m.nucleo.instantanea().estado.turn).toBeGreaterThan(1);
  });

  it("ningún mensaje contiene deck, seed, rngState, manos, misiones ni colocaciones ocultas", () => {
    const m = partidaEnCurso();
    for (const e of m.salida.enviados) {
      if (e.m.type === "private") {
        // Lo privado lleva la mano y la misión propias, nunca el resto del estado completo.
        expect(
          clavesPresentes(
            e.m.snapshot,
            new Set(["deck", "seed", "rngState", "hands", "missions", "pendingHqChoices"]),
          ),
        ).toEqual([]);
      } else {
        expect(clavesPresentes(e.m, PROHIBIDAS)).toEqual([]);
      }
    }
    expect(clavesPresentes(m.nucleo.instantanea(), PROHIBIDAS)).toEqual([]);
  });

  it("la misión de un jugador solo aparece en los mensajes dirigidos a ese jugador", () => {
    const m = partidaEnCurso();
    const misiones = ["c1", "c2", "c3"].map((c) => {
      const mision = m.salida.ultimo(c, "private")?.snapshot.mission;
      expect(mision).toBeTruthy();
      return JSON.stringify(mision);
    });
    for (const [i, c] of ["c1", "c2", "c3"].entries()) {
      const todo = JSON.stringify(m.salida.de(c));
      expect(todo).toContain(misiones[i] as string);
      for (const [j, otra] of misiones.entries()) {
        if (j !== i && otra !== misiones[i]) expect(todo).not.toContain(otra);
      }
    }
    // El espectador no ve ninguna misión.
    const delMiron = JSON.stringify(m.salida.de("e1"));
    for (const x of misiones) expect(delMiron).not.toContain(x);
    expect(delMiron).not.toContain('"mission"');
  });

  it("las cartas de otros jugadores no aparecen en los mensajes de un jugador", () => {
    const m = partidaEnCurso();
    const manos = m.repo.ultimo?.estado.hands ?? {};
    expect(Object.values(manos).some((h) => h.length > 0)).toBe(true);
    for (const [c, yo] of Object.entries(CONNS)) {
      const texto = JSON.stringify(m.salida.de(c));
      const propias = new Set(
        m.salida
          .de(c)
          .flatMap((x) => (x.type === "private" ? x.snapshot.hand.map((k) => k.id) : [])),
      );
      for (const [otro, mano] of Object.entries(manos)) {
        if (otro === yo) continue;
        for (const carta of mano) {
          if (!propias.has(carta.id)) expect(texto).not.toContain(JSON.stringify(carta.id));
        }
      }
    }
  });

  it("los espectadores jamás reciben private, ni en sync ni tras resync", () => {
    const m = partidaEnCurso();
    m.nucleo.recibir("e1", { type: "resync" });
    expect(m.salida.tipos("e1")).not.toContain("private");
  });

  it("los eventos privados (misión) van solo a su dueño", () => {
    const m = partidaEnCurso();
    const eventosDe = (c: string) =>
      m.salida.de(c).flatMap((x) => (x.type === "private" ? x.events : []));
    const m1 = eventosDe("c1").find((ev) => ev.type === "MISSION_ASSIGNED");
    const m2 = eventosDe("c2").find((ev) => ev.type === "MISSION_ASSIGNED");
    expect(m1).toBeTruthy();
    expect(m2).toBeTruthy();
    expect(JSON.stringify(m1)).not.toBe(JSON.stringify(m2));
    expect(eventosDe("e1")).toEqual([]);
  });

  it("resumen() solo expone lo público", () => {
    const m = partida();
    expect(Object.keys(m.nucleo.resumen()).sort()).toEqual([
      "admiteEspectadores",
      "fase",
      "jugadores",
      "maxPlayers",
    ]);
    expect(m.nucleo.resumen().fase).toBe("en-curso");
  });
});

describe("NucleoSala: construcción y reloj", () => {
  it("rechaza una configuración inválida", () => {
    expect(
      () =>
        new NucleoSala({
          codigo: "ABC234",
          config: configDePrueba({ mapId: "no-existe" }),
          semilla: 1,
          reloj: new RelojFalso(),
          salida: new SalidaEspia(),
        }),
    ).toThrow(RangeError);
  });

  it("t de los mensajes sale del reloj inyectado y no se programan temporizadores", () => {
    const m = montar();
    m.reloj.avanzar(5000);
    entrar(m, "c1", "Ana");
    expect(m.salida.ultimo("c1", "sync")?.t).toBe(m.reloj.ahora());
    m.reloj.avanzar(1000);
    m.nucleo.recibir("c1", accion(1, { type: "SET_READY", ready: true }));
    expect(m.salida.ultimo("c1", "events")?.t).toBe(m.reloj.ahora());
    expect(m.reloj.pendientes).toBe(0);
  });

  it("sin repositorio también funciona", () => {
    const nucleo = new NucleoSala({
      codigo: "ABC234",
      config: configDePrueba(),
      semilla: 1,
      reloj: new RelojFalso(),
      salida: new SalidaEspia(),
    });
    expect(nucleo.unirse("c1", { nombre: "Ana" }).ok).toBe(true);
  });

  it("resumen de un lobby", () => {
    const m = montar({ config: { maxPlayers: 4, allowSpectators: false } });
    entrar(m, "c1", "Ana");
    expect(m.nucleo.resumen()).toEqual({
      fase: "lobby",
      jugadores: 1,
      maxPlayers: 4,
      admiteEspectadores: false,
    });
  });
});
