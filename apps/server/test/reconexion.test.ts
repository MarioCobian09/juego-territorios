// Reconexión (Fase 2, Tarea 5, ADR-0027): `reconnecting` → `away` tras RECONNECT_SECONDS, vuelta
// con token, reemplazo de la conexión anterior (4009), enfriamiento del límite de tasa por
// asiento, privacidad de la reconexión y entradas/salidas de espectadores sin amplificación.
import { describe, expect, it } from "vitest";
import type { GameState, MensajeServidor } from "@territorios/shared";
import { CIERRE } from "../src/rooms/tipos";
import {
  SIN_LIMITE,
  accion,
  arrancar,
  entrar,
  estadoCompleto,
  eventosDe,
  jugadaDe,
  montar,
  type Montaje,
} from "./ayudas";

const conexion = (m: Montaje, p: string) => estadoCompleto(m).players[p]?.connection;

/** 3 humanos, sin límite de tiempo, en plena partida. */
function partida(extra: Parameters<typeof montar>[0] = {}) {
  const m = montar({
    config: { turnTimerSeconds: null, initialPlacement: "one-by-one" },
    limite: SIN_LIMITE,
    ...extra,
  });
  const tokens = arrancar(m, 3);
  m.salida.limpiar();
  return { m, tokens };
}

describe("vencimiento de la reconexión", () => {
  it("(e) una caída en t=0: reconnecting; a los 120 000 ms, away; ni un ms antes", () => {
    const { m } = partida();
    m.nucleo.salir("c2", false);
    expect(conexion(m, "j2")).toBe("reconnecting");
    const e1 = m.salida.ultimo("c1", "events");
    expect(e1?.events).toEqual([
      { type: "PLAYER_CONNECTION", player: "j2", status: "reconnecting" },
    ]);
    m.reloj.avanzar(119_999);
    expect(conexion(m, "j2")).toBe("reconnecting");
    m.salida.limpiar();
    m.reloj.avanzar(1);
    expect(conexion(m, "j2")).toBe("away");
    expect(m.salida.ultimo("c1", "events")?.events).toEqual([
      { type: "PLAYER_CONNECTION", player: "j2", status: "away" },
    ]);
  });

  it("(e) si vuelve a los 60 000 ms nunca pasa a away", () => {
    const { m, tokens } = partida();
    m.nucleo.salir("c2", false);
    m.reloj.avanzar(60_000);
    const v = entrar(m, "c2b", "Jugador2", tokens["c2"]);
    expect(v.ok && v.player).toBe("j2");
    expect(conexion(m, "j2")).toBe("connected");
    expect(m.salida.tipos("c1").filter((t) => t === "events")).toHaveLength(2); // caída + vuelta
    m.reloj.avanzar(120_000);
    expect(conexion(m, "j2")).toBe("connected");
    expect(eventosDe(m, "c1").filter((e) => e.type === "PLAYER_CONNECTION")).toEqual([
      { type: "PLAYER_CONNECTION", player: "j2", status: "reconnecting" },
      { type: "PLAYER_CONNECTION", player: "j2", status: "connected" },
    ]);
    expect(m.reloj.pendientes).toBe(0);
  });

  it("un `away` que vuelve recupera el asiento, y el siguiente corte reinicia el plazo", () => {
    const { m, tokens } = partida();
    m.nucleo.salir("c2", false);
    m.reloj.avanzar(120_000);
    expect(conexion(m, "j2")).toBe("away");
    const v = entrar(m, "c2b", "Jugador2", tokens["c2"]);
    expect(v.ok && v.player).toBe("j2");
    expect(conexion(m, "j2")).toBe("connected");
    expect(m.salida.ultimo("c1", "events")?.events).toEqual([
      { type: "PLAYER_CONNECTION", player: "j2", status: "connected" },
    ]);
    m.nucleo.salir("c2b", false);
    m.reloj.avanzar(119_999);
    expect(conexion(m, "j2")).toBe("reconnecting");
    m.reloj.avanzar(1);
    expect(conexion(m, "j2")).toBe("away");
  });

  it("`reconnectSeconds` se respeta (aquí 30 s)", () => {
    const { m } = partida({ reconnectSeconds: 30 });
    m.nucleo.salir("c3", false);
    m.reloj.avanzar(29_999);
    expect(conexion(m, "j3")).toBe("reconnecting");
    m.reloj.avanzar(1);
    expect(conexion(m, "j3")).toBe("away");
  });

  it("caídas de varios jugadores tienen cada una su propio plazo", () => {
    const { m } = partida();
    m.nucleo.salir("c2", false);
    m.reloj.avanzar(50_000);
    m.nucleo.salir("c3", false);
    m.reloj.avanzar(70_000);
    expect(conexion(m, "j2")).toBe("away");
    expect(conexion(m, "j3")).toBe("reconnecting");
    m.reloj.avanzar(50_000);
    expect(conexion(m, "j3")).toBe("away");
  });

  it("una salida consentida en plena partida también conserva el asiento (reconnecting → away)", () => {
    const { m } = partida();
    m.nucleo.salir("c2", true);
    expect(conexion(m, "j2")).toBe("reconnecting");
    m.reloj.avanzar(120_000);
    expect(conexion(m, "j2")).toBe("away");
  });

  it("reconnecting y away no cambian `seq` por otra cosa y no tocan el resto del estado", () => {
    const { m } = partida();
    const antes = estadoCompleto(m);
    const seq = m.nucleo.instantanea().seq;
    m.nucleo.salir("c2", false);
    m.reloj.avanzar(120_000);
    expect(m.nucleo.instantanea().seq).toBe(seq + 2);
    const despues: GameState = estadoCompleto(m);
    expect({ ...despues, players: {} }).toEqual({ ...antes, players: {} });
  });
});

describe("lobby: vencimiento de la reconexión (decisión de la Tarea 5)", () => {
  it("en el lobby, al vencer libera el asiento (como salir a propósito) y traspasa la anfitrionía", () => {
    const m = montar({ limite: SIN_LIMITE });
    const a = entrar(m, "c1", "Ana");
    const b = entrar(m, "c2", "Beto");
    if (!a.ok || !b.ok) throw new Error();
    m.nucleo.salir("c1", false); // el anfitrión se cae
    expect(estadoCompleto(m).players["j1"]?.connection).toBe("reconnecting");
    m.reloj.avanzar(119_999);
    expect(Object.keys(estadoCompleto(m).players)).toEqual(["j1", "j2"]);
    m.reloj.avanzar(1);
    const e = estadoCompleto(m);
    expect(Object.keys(e.players)).toEqual(["j2"]);
    expect(e.players["j2"]?.isHost).toBe(true);
    // Su token ya no sirve: vuelve como asiento nuevo.
    const v = entrar(m, "c3", "Ana", a.token);
    expect(v.ok && v.token).not.toBe(a.token);
    expect(v.ok && v.player).toBe("j1"); // el id libre se reutiliza
  });

  it("si la partida empieza antes de vencer, el vencimiento lo pasa a away (conserva el asiento)", () => {
    const m = montar({ config: { turnTimerSeconds: null }, limite: SIN_LIMITE });
    entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    entrar(m, "c3", "Cami");
    m.nucleo.recibir("c3", accion(1, { type: "SET_READY", ready: true }));
    m.nucleo.recibir("c2", accion(2, { type: "SET_READY", ready: true }));
    m.nucleo.salir("c3", false);
    m.nucleo.recibir("c1", accion(3, { type: "START_GAME" }));
    expect(estadoCompleto(m).status).not.toBe("LOBBY");
    m.reloj.avanzar(120_000);
    expect(conexion(m, "j3")).toBe("away");
  });

  it("el lobby vacío tras liberar los asientos se elimina 30 min después", () => {
    let eliminada = 0;
    const m = montar({ limite: SIN_LIMITE, alEliminar: () => eliminada++ });
    entrar(m, "c1", "Ana");
    m.nucleo.salir("c1", false);
    m.reloj.avanzar(120_000);
    expect(m.nucleo.resumen().jugadores).toBe(0);
    m.reloj.avanzar(30 * 60 * 1000);
    expect(eliminada).toBe(1);
  });
});

describe("reemplazo y vuelta con token", () => {
  it("la vuelta recibe sync, private y la seq actual; no se le reenvía el token", () => {
    const { m, tokens } = partida();
    m.nucleo.salir("c2", false);
    m.salida.limpiar();
    const seq = m.nucleo.instantanea().seq;
    const v = entrar(m, "c2b", "Jugador2", tokens["c2"]);
    expect(v).toEqual({ ok: true, token: tokens["c2"], rol: "player", player: "j2" });
    const mensajes = m.salida.de("c2b");
    expect(mensajes.map((x) => x.type)).toEqual(["sync", "private"]);
    const [sync, priv] = mensajes as [
      Extract<MensajeServidor, { type: "sync" }>,
      Extract<MensajeServidor, { type: "private" }>,
    ];
    expect(sync.seq).toBe(seq + 1); // la propia vuelta ya es un cambio de estado
    expect(sync.you).toEqual({ role: "player", player: "j2" });
    expect(priv.seq).toBe(sync.seq);
    expect(sync.state.players["j2"]?.connection).toBe("connected");
  });

  it("una segunda conexión con el mismo token expulsa a la primera con 4009", () => {
    const { m, tokens } = partida();
    const v = entrar(m, "c2b", "Jugador2", tokens["c2"]);
    expect(v.ok && v.player).toBe("j2");
    expect(m.salida.expulsados).toEqual([
      expect.objectContaining({ conn: "c2", codigo: CIERRE.REEMPLAZADA }),
    ]);
    expect(CIERRE.REEMPLAZADA).toBe(4009);
    expect(m.salida.expulsados[0]?.motivo).toMatch(/otro/);
    // La conexión vieja ya no existe: nada de lo que mande hace efecto ni recibe respuesta.
    const n = m.salida.de("c2").length;
    m.nucleo.recibir("c2", accion(1, { type: "END_PHASE" }));
    expect(m.salida.de("c2")).toHaveLength(n);
    // Y su cierre posterior (Colyseus llama a `salir`) no deja al jugador en reconnecting.
    m.nucleo.salir("c2", false);
    expect(conexion(m, "j2")).toBe("connected");
    expect(m.reloj.pendientes).toBe(0);
  });

  it("la conexión reemplazada no recibe nada más: ni difusiones ni private", () => {
    const { m, tokens } = partida();
    entrar(m, "c2b", "Jugador2", tokens["c2"]);
    m.salida.limpiar();
    // Una acción cualquiera de otro jugador difunde events + private.
    const e = estadoCompleto(m);
    const actor = e.currentPlayer as string;
    m.nucleo.recibir(`c${actor.slice(1)}`, accion(1, { type: "CLAIM", territory: "x" }));
    m.nucleo.recibir("c3", { type: "resync" });
    m.nucleo.salir("c1", false); // otra caída: se difunde
    expect(m.salida.de("c2")).toEqual([]);
    expect(m.salida.de("c2b").length).toBeGreaterThan(0);
  });

  it("un token de otro asiento solo da su propio asiento y uno de otra sala no da ninguno", () => {
    const { m: a, tokens } = partida();
    const { m: b } = partida({ codigo: "ZZZ999" });
    // El token de A no existe en B: se entra como espectador, sin tocar los asientos de B.
    const r = entrar(b, "x1", "Intruso", tokens["c1"]);
    expect(r).toEqual({ ok: true, token: "", rol: "spectator", player: null });
    expect(estadoCompleto(b).players["j1"]?.connection).toBe("connected");
    // Un token inventado tampoco.
    const r2 = entrar(a, "x2", "Intruso", "0".repeat(32));
    expect(r2).toEqual({ ok: true, token: "", rol: "spectator", player: null });
    // El token de j3 en una conexión nueva da j3, nunca j1.
    const r3 = entrar(a, "x3", "Cami", tokens["c3"]);
    expect(r3.ok && r3.player).toBe("j3");
    expect(conexion(a, "j1")).toBe("connected");
  });

  it("un espectador no puede reclamar un asiento con el token de otro", () => {
    const { m, tokens } = partida();
    m.salida.conectar("e1");
    const e = m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    expect(e).toEqual({ ok: true, token: "", rol: "spectator", player: null });
    m.salida.limpiar();
    const turno = estadoCompleto(m).turn;
    // Con su conexión de espectador no puede volver a unirse (ni con un token ajeno).
    const r = m.nucleo.unirse("e1", { nombre: "Mirón", token: tokens["c1"] as string });
    expect(r).toEqual({ ok: false, error: "INVALID_ACTION" });
    expect(m.salida.expulsados).toEqual([]);
    expect(m.salida.de("c1")).toEqual([]);
    // Tampoco puede actuar en nombre de nadie.
    m.nucleo.recibir("e1", accion(1, { type: "END_PHASE" }));
    expect(m.salida.ultimo("e1", "error")?.code).toBe("INVALID_ACTION");
    m.nucleo.recibir("e1", { type: "action", ref: 2, action: { type: "END_PHASE" }, player: "j1" });
    expect(m.salida.ultimo("e1", "error")?.code).toBe("INVALID_ACTION");
    expect(estadoCompleto(m).turn).toBe(turno);
    // Sigue siendo espectador: resync sin private, y el asiento j1 es de su conexión.
    m.nucleo.recibir("e1", { type: "resync" });
    expect(m.salida.tipos("e1")).toContain("sync");
    expect(m.salida.tipos("e1")).not.toContain("private");
    expect(conexion(m, "j1")).toBe("connected");
  });
});

describe("privacidad en la reconexión", () => {
  it("el reconectado recibe solo su private; los demás no reciben ninguno; la reemplazada, nada", () => {
    const m = montar({
      config: { mode: { type: "secret-missions" }, turnTimerSeconds: null },
      limite: SIN_LIMITE,
    });
    const tokens = arrancar(m, 3);
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    const e = estadoCompleto(m);
    const ajenos = (yo: string): string[] =>
      Object.keys(e.players)
        .filter((p) => p !== yo)
        .flatMap((p) => [
          ...(e.hands[p] ?? []).map((c) => c.id),
          ...(e.missions?.[p] ? [e.missions[p].id] : []),
        ]);
    const mios = (yo: string): string[] => [
      ...(e.hands[yo] ?? []).map((c) => c.id),
      ...(e.missions?.[yo] ? [e.missions[yo].id] : []),
    ];
    m.nucleo.salir("c2", false);
    m.salida.limpiar();

    // Reconecta j2 desde otra conexión; mientras, j2 todavía tiene la vieja "fantasma" c2.
    const v = entrar(m, "c2b", "Jugador2", tokens["c2"]);
    expect(v.ok && v.player).toBe("j2");

    // El reconectado: sync + private propios, sin ninguna carta ni misión ajena.
    const suyos = m.salida.de("c2b");
    expect(suyos.map((x) => x.type)).toEqual(["sync", "private"]);
    const priv = suyos[1] as Extract<MensajeServidor, { type: "private" }>;
    expect(priv.snapshot.hand.map((c) => c.id)).toEqual((e.hands["j2"] ?? []).map((c) => c.id));
    expect(priv.snapshot.mission?.id).toBe(e.missions?.["j2"]?.id);
    const texto = JSON.stringify(suyos);
    for (const id of ajenos("j2")) {
      if (mios("j2").includes(id)) continue;
      expect(texto, `filtró ${id}`).not.toContain(JSON.stringify(id));
    }
    // Los demás jugadores y el espectador solo reciben `events` públicos (ningún private).
    for (const c of ["c1", "c3", "e1"]) {
      expect(m.salida.tipos(c)).toEqual(["events"]);
    }
    expect(JSON.stringify(m.salida.de("e1"))).not.toContain("snapshot");
    // Un espectador que se une después no se lleva nada privado de nadie.
    m.salida.conectar("e2");
    m.nucleo.unirse("e2", { nombre: "Otro", rol: "spectator" });
    const delEspectador = JSON.stringify(m.salida.de("e2"));
    for (const id of [...ajenos("j2"), ...mios("j2")]) {
      expect(delEspectador).not.toContain(JSON.stringify(id));
    }
    expect(m.salida.tipos("e2")).toEqual(["sync"]);
  });
});

describe("enfriamiento del límite de tasa por asiento (4008)", () => {
  const ruido = { type: "resync" };

  function expulsado() {
    const m = montar({
      config: { turnTimerSeconds: null },
      limite: { capacidad: 20, porSegundo: 20 },
    });
    const a = entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    if (!a.ok) throw new Error();
    for (let i = 0; i < 221; i++) m.nucleo.recibir("c1", ruido); // 20 pasan, 201 se descartan
    expect(m.salida.expulsados).toEqual([
      expect.objectContaining({ conn: "c1", codigo: CIERRE.DEMASIADO_RAPIDO }),
    ]);
    return { m, token: a.token };
  }

  it("reconectar con el token no repone el cubo ni resetea los descartes: el primer exceso expulsa otra vez", () => {
    const { m, token } = expulsado();
    entrar(m, "c3", "Ana", token);
    m.salida.limpiar();
    m.nucleo.recibir("c3", ruido);
    expect(m.salida.expulsados).toEqual([
      expect.objectContaining({ conn: "c3", codigo: CIERRE.DEMASIADO_RAPIDO }),
    ]);
  });

  it("ni resetea el contador de descartes: el siguiente descarte vuelve a expulsar (4008)", () => {
    const { m, token } = expulsado();
    entrar(m, "c3", "Ana", token);
    for (let i = 0; i < 3; i++) m.nucleo.recibir("c3", ruido);
    expect(m.salida.expulsados).toHaveLength(2);
    expect(m.salida.expulsados[1]).toMatchObject({ conn: "c3", codigo: CIERRE.DEMASIADO_RAPIDO });
    // Y puede repetirse: volver otra vez sigue en enfriamiento.
    entrar(m, "c4", "Ana", token);
    m.nucleo.recibir("c4", ruido);
    expect(m.salida.expulsados[2]).toMatchObject({ conn: "c4", codigo: CIERRE.DEMASIADO_RAPIDO });
    expect(conexion(m, "j1")).toBe("reconnecting");
  });

  it("pasada la ventana de 10 s el asiento vuelve a empezar con el cubo lleno", () => {
    const { m, token } = expulsado();
    m.reloj.avanzar(10_000);
    entrar(m, "c3", "Ana", token);
    m.salida.limpiar();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c3", ruido);
    expect(m.salida.tipos("c3").filter((t) => t === "sync")).toHaveLength(20);
    expect(m.salida.expulsados).toEqual([]);
    m.nucleo.recibir("c3", ruido); // la 21.ª sí se descarta
    expect(m.salida.ultimo("c3", "error")?.code).toBe("RATE_LIMITED");
  });

  it("el límite es del asiento: reemplazar la conexión tampoco repone fichas", () => {
    const m = montar({
      config: { turnTimerSeconds: null },
      limite: { capacidad: 20, porSegundo: 20 },
    });
    const a = entrar(m, "c1", "Ana");
    if (!a.ok) throw new Error();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", ruido); // vacía el cubo
    entrar(m, "c2", "Ana", a.token); // reemplazo (4009), sin tiempo transcurrido
    m.salida.limpiar();
    m.nucleo.recibir("c2", ruido);
    expect(m.salida.ultimo("c2", "error")?.code).toBe("RATE_LIMITED");
    m.reloj.avanzar(1000);
    m.salida.limpiar();
    m.nucleo.recibir("c2", ruido);
    expect(m.salida.tipos("c2")).toEqual(["sync", "private"]);
  });
});

describe("entradas y salidas de espectadores sin amplificación", () => {
  it("no reenvían `private` a los jugadores: solo un `events` público con el contador", () => {
    const { m } = partida();
    for (let i = 0; i < 5; i++) {
      const c = `e${i}`;
      m.salida.conectar(c);
      m.nucleo.unirse(c, { nombre: `M${i}`, rol: "spectator" });
    }
    for (let i = 0; i < 5; i++) m.nucleo.salir(`e${i}`, true);
    for (const c of ["c1", "c2", "c3"]) {
      const tipos = m.salida.tipos(c);
      expect(tipos.filter((t) => t === "private")).toEqual([]);
      expect(tipos.filter((t) => t === "events")).toHaveLength(10);
    }
    const ultimo = m.salida.ultimo("c1", "events");
    expect(ultimo?.state.spectators).toBe(0);
    expect(ultimo?.events).toEqual([]);
    // El contador sube y baja en orden.
    const conteo = m.salida.de("c1").map((x) => (x.type === "events" ? x.state.spectators : -1));
    expect(conteo).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1, 0]);
  });

  it("una acción de juego sigue enviando private a cada jugador, antes del events", () => {
    const { m } = partida();
    const actor = estadoCompleto(m).currentPlayer as string;
    const c = `c${actor.slice(1)}`;
    m.nucleo.recibir(c, accion(1, jugadaDe(m, c, actor)));
    for (const x of ["c1", "c2", "c3"]) {
      expect(m.salida.tipos(x)).toEqual(["private", "events"]);
    }
  });
});
