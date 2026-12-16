// SesionRemota: cerrojo, errores, caídas, saltos de seq y espectadores (servidor falso en memoria).
import { describe, expect, it } from "vitest";
import { applyPreset, nextActors, validActions } from "@territorios/shared";
import type { Action, GameConfig, MensajeCliente } from "@territorios/shared";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { ServidorFalso } from "./servidor-falso";

const tick = () => Promise.resolve();
const esperarMs = (ms: number) => new Promise((r) => setTimeout(r, ms));

const BASE_CONFIG: GameConfig = applyPreset(
  {
    preset: "recommended",
    mapId: "prueba",
    maxPlayers: 6,
    mode: { type: "world-conquest" },
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "recommended",
);
// Estas pruebas cubren la colocación simultánea, que el motor conserva aunque ningún preset la use (ADR-0029).
const CONFIG: GameConfig = { ...BASE_CONFIG, initialPlacement: "simultaneous" };

/** Servidor de 3 jugadores en la colocación inicial, una sesión de j1 y la de un espectador. */
function montar(
  opciones: { manual?: boolean; esperaCerrojoMs?: number; reloj?: () => number } = {},
) {
  const servidor = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 21 });
  servidor.manual = opciones.manual ?? false;
  const sesion = new SesionRemota({
    conectar: servidor.puente("j1"),
    ...(opciones.esperaCerrojoMs ? { esperaCerrojoMs: opciones.esperaCerrojoMs } : {}),
    ...(opciones.reloj ? { reloj: opciones.reloj } : {}),
  });
  servidor.vaciar();
  const cliente = servidor.clientes[0] as (typeof servidor.clientes)[number];
  return { servidor, sesion, cliente };
}

const acciones = (c: { enviados: MensajeCliente[] }) =>
  c.enviados.filter((m) => m.type === "action");
const colocar = (sesion: SesionRemota, territorio?: string): Action => {
  const a = sesion
    .vista("j1")
    .acciones.find(
      (x) => x.type === "PLACE" && (territorio === undefined || x.territory === territorio),
    );
  if (!a) throw new Error("no hay PLACE");
  return { ...a, count: 1 } as Action;
};

describe("SesionRemota: estado y roles", () => {
  it("sin sync no hay vista; con sync y private la sesión está lista", () => {
    const nada = new SesionRemota({ conectar: () => ({ enviar() {}, cerrar() {} }) });
    expect(nada.lista()).toBe(false);
    expect(nada.conexion()).toBe("conectando");
    expect(nada.quienDecide()).toEqual([]);
    expect(() => nada.vista("")).toThrow("aún no hay estado del servidor");
    const { sesion, servidor } = montar();
    expect(sesion.lista()).toBe(true);
    expect(sesion.conexion()).toBe("conectada");
    expect(sesion.yo()).toBe("j1");
    expect(sesion.rol()).toBe("player");
    expect(sesion.seq()).toBe(servidor.seq);
    expect(sesion.quienDecide()).toEqual(nextActors(servidor.state));
  });

  it("un jugador solo envía como él mismo; otro asiento o un rechazo previo no sale a la red", () => {
    const { sesion, cliente } = montar();
    expect(sesion.enviar("j2", { type: "END_PHASE" })).toEqual({
      ok: false,
      error: "INVALID_ACTION",
    });
    // Una acción que la Vista no lista (END_PHASE en la colocación) no se envía.
    expect(sesion.enviar("j1", { type: "END_PHASE" })).toEqual({
      ok: false,
      error: "INVALID_ACTION",
    });
    expect(acciones(cliente)).toHaveLength(0);
  });

  it("el plazo se corrige con el reloj del servidor (t)", () => {
    let ahora = 5_000;
    const { servidor, sesion } = montar({ reloj: () => ahora });
    // El servidor marca t = 1_000_000 y el reloj local va 5_000: desfase 995_000.
    servidor.mutarPublico((s) => ({ ...s, turnDeadline: 1_010_000 }));
    ahora = 5_000;
    expect(sesion.plazo()).toEqual({ restante: 10_000 });
    ahora = 9_000;
    expect(sesion.plazo()).toEqual({ restante: 6_000 });
    ahora = 50_000;
    expect(sesion.plazo()).toEqual({ restante: 0 });
    servidor.mutarPublico((s) => ({ ...s, turnDeadline: null }));
    expect(sesion.plazo()).toBeNull();
  });
});

describe("SesionRemota: cerrojo contra el doble envío (D12)", () => {
  it("SPEC-ARQ-005: el segundo envío seguido se descarta hasta la siguiente seq", async () => {
    const { servidor, sesion, cliente } = montar({ manual: true });
    const a = colocar(sesion);
    expect(sesion.enviar("j1", a)).toEqual({ ok: true, eventos: [] });
    await tick();
    expect(sesion.enviar("j1", a)).toEqual({ ok: true, eventos: [], descartada: true }); // descartado
    expect(acciones(cliente)).toHaveLength(1);
    expect(acciones(cliente)[0]).toEqual({ type: "action", ref: 1, action: a });
    const seqAntes = sesion.seq();

    servidor.vaciar(); // llega el events de la seq siguiente: el cerrojo se suelta
    expect(sesion.seq()).toBe(seqAntes + 1);
    expect(sesion.enviar("j1", colocar(sesion))).toEqual({ ok: true, eventos: [] });
    expect(acciones(cliente)).toHaveLength(2);
    expect(acciones(cliente)[1]).toMatchObject({ ref: 2 });
  });

  it("las jugadas de un lote (misma tanda síncrona) entran todas, aunque no estén en la lista antes de la primera", async () => {
    const { servidor, sesion, cliente } = montar({ manual: true });
    const total = sesion.vista("j1").colocacion?.propios ?? 0;
    const [t] = sesion
      .vista("j1")
      .acciones.flatMap((x) => (x.type === "PLACE" ? [x.territory] : []));
    expect(total).toBeGreaterThan(1);
    expect(sesion.enviar("j1", { type: "PLACE", territory: t as string, count: total })).toEqual({
      ok: true,
      eventos: [],
    });
    // Todo colocado: CONFIRM_PLACEMENT aún no está en `acciones`, pero va en el mismo lote.
    expect(sesion.enviar("j1", { type: "CONFIRM_PLACEMENT" })).toEqual({ ok: true, eventos: [] });
    expect(acciones(cliente).map((m) => (m.type === "action" ? m.ref : -1))).toEqual([1, 2]);
    await tick();
    servidor.vaciar();
    expect(servidor.errores).toEqual([]);
    expect(servidor.state.setup?.confirmed).toEqual(["j1"]);
    expect(sesion.vista("j1").acciones).toEqual([]);
  });

  it("un cambio ajeno (entra un espectador) no suelta el cerrojo; la respuesta propia sí", async () => {
    const { servidor, sesion, cliente } = montar({ manual: true });
    servidor.retenerEntrada = true;
    sesion.enviar("j1", colocar(sesion));
    await tick();
    // Un espectador entra antes de que el servidor atienda la jugada: seq sube sin eventos de juego.
    servidor.mutarPublico((s) => ({ ...s, spectators: 1 }));
    servidor.vaciar();
    expect(sesion.seq()).toBe(servidor.seq);
    sesion.enviar("j1", colocar(sesion));
    expect(acciones(cliente)).toHaveLength(1); // sigue cerrado
    // Llega la respuesta propia (seq siguiente, con ARMIES_PLACED): ahora sí se suelta.
    servidor.procesar();
    servidor.vaciar();
    sesion.enviar("j1", colocar(sesion));
    expect(acciones(cliente)).toHaveLength(2);
  });

  it("si el servidor no responde, el cerrojo se suelta solo y avisa", async () => {
    const { sesion, cliente } = montar({ manual: true, esperaCerrojoMs: 15 });
    sesion.enviar("j1", colocar(sesion));
    await esperarMs(40);
    expect(sesion.ultimoError()).toEqual({
      code: "SIN_RESPUESTA",
      mensaje: "El servidor no respondió a tu jugada. Inténtalo de nuevo.",
    });
    sesion.enviar("j1", colocar(sesion));
    expect(acciones(cliente)).toHaveLength(2);
  });
});

describe("SesionRemota: errores del servidor (D12)", () => {
  it("un error con actionRef llega a ultimoError, suelta el cerrojo y se puede descartar", async () => {
    const { servidor, sesion, cliente } = montar();
    servidor.rechazarProxima = "WRONG_PHASE";
    expect(sesion.enviar("j1", colocar(sesion))).toEqual({ ok: true, eventos: [] });
    expect(sesion.ultimoError()).toEqual({
      code: "WRONG_PHASE",
      mensaje: "Esa jugada no se puede hacer en esta fase.",
      ref: 1,
    });
    await tick();
    expect(sesion.enviar("j1", colocar(sesion))).toEqual({ ok: true, eventos: [] });
    expect(acciones(cliente)).toHaveLength(2); // el cerrojo estaba suelto
    let avisos = 0;
    sesion.suscribir(() => avisos++);
    sesion.descartarError();
    expect(sesion.ultimoError()).toBeNull();
    expect(avisos).toBe(1);
  });

  it("RATE_LIMITED y los errores sin actionRef son un descarte global: sueltan el cerrojo", async () => {
    for (const [code, ref] of [
      ["RATE_LIMITED", 1],
      ["INVALID_ACTION", undefined],
    ] as const) {
      const { servidor, sesion, cliente } = montar({ manual: true });
      sesion.enviar("j1", colocar(sesion));
      await tick();
      servidor.inyectarError(cliente, code, ref);
      servidor.vaciar();
      // El cerrojo se soltó por el error, aunque no hubo events.
      sesion.enviar("j1", colocar(sesion));
      expect(acciones(cliente), code).toHaveLength(2);
    }
  });

  it("un INVALID_ACTION usa el texto del servidor (p. ej. «no se pudo guardar»)", () => {
    const { servidor, sesion, cliente } = montar();
    servidor.inyectarError(cliente, "INVALID_ACTION", 9);
    expect(sesion.ultimoError()).toEqual({
      code: "INVALID_ACTION",
      mensaje: "error INVALID_ACTION",
      ref: 9,
    });
  });
});

describe("SesionRemota: caídas y saltos de seq", () => {
  it("SPEC-ARQ-002 CA-3: un salto de seq pide resync y la vista vuelve a ser consistente", () => {
    const { servidor, sesion, cliente } = montar();
    cliente.perder = 1; // se pierde el events de la seq siguiente
    servidor.mutarPublico((s) => ({ ...s, spectators: 1 }));
    expect(sesion.seq()).toBe(servidor.seq - 1);
    servidor.mutarPublico((s) => ({ ...s, spectators: 2 })); // llega la seq+2: salto
    expect(servidor.resyncs).toBe(1);
    expect(cliente.enviados.at(-1)).toEqual({ type: "resync" });
    expect(sesion.seq()).toBe(servidor.seq);
    expect(sesion.vista("j1").publico.spectators).toBe(2);
    expect(sesion.vista("j1").acciones).toEqual(validActions(servidor.state, "j1"));
  });

  it("un resync sin nada nuevo (latido) no toca la vista ni avisa a la interfaz", () => {
    const { servidor, sesion, cliente } = montar();
    const antes = sesion.vista("j1");
    let avisos = 0;
    sesion.suscribir(() => avisos++);
    servidor.sincronizar(cliente);
    expect(avisos).toBe(0);
    expect(sesion.vista("j1")).toBe(antes);
  });

  it("tras un sync con cambios nunca se avisa con la vista sin acciones (falta el private)", () => {
    const { servidor, sesion, cliente } = montar();
    cliente.perder = 1;
    servidor.mutarPublico((s) => ({ ...s, spectators: 1 }));
    const vistas: number[] = [];
    sesion.suscribir(() => vistas.push(sesion.vista("j1").acciones.length));
    servidor.sincronizar(cliente);
    expect(vistas).toHaveLength(1);
    expect(vistas[0]).toBeGreaterThan(0);
  });

  it("un private de una seq aún no aplicada no notifica hasta que llega su events", () => {
    const { servidor, sesion, cliente } = montar({ manual: true });
    servidor.mutarPublico((s) => ({ ...s, spectators: 1 }));
    servidor.vaciar();
    let avisos = 0;
    sesion.suscribir(() => avisos++);
    // Un cambio con private: llegan private (seq n+1) y luego events (seq n+1).
    servidor.rechazarProxima = null;
    const antes = cliente.recibidos.length;
    sesion.enviar("j1", colocar(sesion));
    servidor.vaciar();
    const tipos = cliente.recibidos.slice(antes).map((m) => m.type);
    expect(tipos).toEqual(["private", "events"]);
    expect(avisos).toBe(1); // solo el events notifica
  });

  it("un cambio solo público (sin private) conserva el private anterior y las acciones", () => {
    const { servidor, sesion, cliente } = montar();
    const antes = cliente.recibidos.length;
    servidor.mutarPublico((s) => ({ ...s, spectators: 4 }));
    expect(cliente.recibidos.slice(antes).map((m) => m.type)).toEqual(["events"]);
    expect(sesion.vista("j1").publico.spectators).toBe(4);
    expect(sesion.vista("j1").acciones).toEqual(validActions(servidor.state, "j1"));
    expect(sesion.vista("j1").colocacion).not.toBeNull();
  });

  it("SPEC-ARQ-001 CA-3: una caída pasa a reconectando; al volver se pide sync y todo se resincroniza", () => {
    const { servidor, sesion, cliente } = montar();
    const avisos: string[] = [];
    sesion.suscribir(() => avisos.push(sesion.conexion()));
    servidor.caer(cliente);
    expect(sesion.conexion()).toBe("reconectando");
    expect(sesion.enviar("j1", colocar(sesion))).toEqual({ ok: false, error: "INVALID_ACTION" });
    // Mientras tanto la partida avanza sin que el cliente se entere.
    servidor.mutarPublico((s) => ({ ...s, spectators: 1 }));
    servidor.mutarPublico((s) => ({ ...s, spectators: 2 }));
    expect(sesion.seq()).toBe(servidor.seq - 2);

    servidor.volver(cliente);
    expect(sesion.conexion()).toBe("conectada");
    expect(avisos[0]).toBe("reconectando");
    expect(avisos.filter((a) => a === "reconectando")).toHaveLength(1);
    expect(avisos.at(-1)).toBe("conectada");
    expect(cliente.enviados.at(-1)).toEqual({ type: "resync" });
    expect(sesion.seq()).toBe(servidor.seq);
    expect(sesion.vista("j1").publico.spectators).toBe(2);
    expect(sesion.vista("j1").acciones).toEqual(validActions(servidor.state, "j1"));
    expect(sesion.enviar("j1", colocar(sesion))).toEqual({ ok: true, eventos: [] });
  });

  it("la caída definitiva queda en caida() y cerrar() suelta la conexión", () => {
    const { sesion } = montar();
    const sin = { causa: "limite", codigo: 4008, mensaje: "Se cerró tu conexión." } as const;
    // El puente notifica a la sesión como lo haría `conectarColyseus`.
    const servidor2 = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 3 });
    const s2 = new SesionRemota({ conectar: servidor2.puente("j2") });
    servidor2.clientes[0]?.oyentes?.estado("caida", sin);
    expect(s2.conexion()).toBe("caida");
    expect(s2.caida()).toEqual(sin);
    sesion.cerrar();
    expect(sesion.conexion()).toBe("caida");
  });
});

describe("SesionRemota: espectador", () => {
  it("SPEC-ARQ-002 CA-2: nunca recibe private, no tiene acciones y no puede enviar", () => {
    const servidor = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 21 });
    const jugador = new SesionRemota({ conectar: servidor.puente("j1") });
    const espectador = new SesionRemota({ conectar: servidor.puente(null) });
    expect(espectador.rol()).toBe("spectator");
    expect(espectador.yo()).toBe("");
    expect(espectador.lista()).toBe(true);
    // Una jugada del jugador: el espectador ve el events pero no hay private para él.
    const a = colocar(jugador);
    jugador.enviar("j1", a);
    const v = espectador.vista("");
    expect(v.yo).toBe("");
    expect(v.mano).toEqual([]);
    expect(v.mision).toBeNull();
    expect(v.progreso).toBeNull();
    expect(v.acciones).toEqual([]);
    expect(v.colocacion).toBeNull();
    expect(v.ayudas.refuerzos()).toBeNull();
    expect(v.ayudas.canje()).toBeNull();
    expect(v.ayudas.dados("n1")).toBeNull();
    expect(v.ayudas.desgloseRefuerzos()).toBeNull();
    expect(v.ayudas.minimoConquista()).toBeNull();
    expect(v.ayudas.moverTropas("n1")).toBeNull();
    expect(v.ayudas.probabilidad("n1", "s1")).toBe(0);
    expect(v.publico).toEqual(jugador.vista("j1").publico);
    for (const accion of [a, { type: "END_PHASE" } as Action, { type: "START_GAME" } as Action]) {
      expect(espectador.enviar("", accion)).toEqual({ ok: false, error: "INVALID_ACTION" });
      expect(espectador.enviar("j1", accion)).toEqual({ ok: false, error: "INVALID_ACTION" });
    }
    const cliente = servidor.clientes[1] as (typeof servidor.clientes)[number];
    expect(cliente.enviados.filter((m) => m.type === "action")).toEqual([]);
    expect(cliente.recibidos.map((m) => m.type)).not.toContain("private");
    expect(cliente.recibidos.map((m) => m.type)).toEqual(["sync", "events"]);
  });

  it("el espectador ve lo mismo que un jugador, sin las cartas de nadie, y quienDecide sigue el turno", () => {
    const servidor = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 21 });
    const espectador = new SesionRemota({ conectar: servidor.puente(null) });
    expect(espectador.vista("").publico.players["j2"]?.name).toBe("Jugador 2");
    expect(espectador.quienDecide()).toEqual(nextActors(servidor.state));
  });
});

describe("SesionRemota: modo Reinos", () => {
  it("la puja sale hacia el servidor aunque `validActions` esté vacío, y no se puede repetir", () => {
    const config: GameConfig = {
      ...BASE_CONFIG,
      mapId: "europa",
      mode: { type: "reinos" },
      initialPlacement: "automatic",
    };
    const servidor = new ServidorFalso({ config, jugadores: 3, semilla: 4 });
    const sesion = new SesionRemota({ conectar: servidor.puente("j1") });
    servidor.vaciar();
    const pujar: Action = { type: "REINOS", jugada: { tipo: "PUJAR", oro: 2 } };
    expect(sesion.enviar("j1", pujar).ok).toBe(true);
    servidor.vaciar();
    expect(sesion.vista("j1").reinos?.jugadores["j1"]).toMatchObject({ listo: true, puja: 2 });
    return tick().then(() => {
      expect(sesion.enviar("j1", pujar)).toMatchObject({ ok: false, error: "NOT_YOUR_TURN" });
    });
  });
});
