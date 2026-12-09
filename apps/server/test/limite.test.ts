// Límite de tasa (D13): por conexión en el núcleo y por IP en POST /api/salas. Todo con
// `RelojFalso`: ningún temporizador real.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { crearApp, type GestorSalas } from "../src/http/app";
import { limitePorIp } from "../src/http/limiteHttp";
import { contadorDescartes, limiteTasa } from "../src/rooms/limite";
import { CIERRE } from "../src/rooms/tipos";
import { RelojFalso, accion, entrar, montar, type Montaje } from "./ayudas";

describe("limiteTasa (cubo de fichas)", () => {
  it("las 20 primeras llamadas en el mismo instante pasan y la 21.ª no", () => {
    const l = limiteTasa(new RelojFalso(), { capacidad: 20, porSegundo: 20 });
    for (let i = 0; i < 20; i++) expect(l.intentar(), `llamada ${i + 1}`).toBe(true);
    expect(l.intentar()).toBe(false);
    expect(l.intentar()).toBe(false);
  });

  it("tras 100 ms entran exactamente 2 más", () => {
    const r = new RelojFalso();
    const l = limiteTasa(r, { capacidad: 20, porSegundo: 20 });
    for (let i = 0; i < 20; i++) l.intentar();
    r.avanzar(100);
    expect([l.intentar(), l.intentar(), l.intentar()]).toEqual([true, true, false]);
  });

  it("la reposición se acumula sin pasar de la capacidad", () => {
    const r = new RelojFalso();
    const l = limiteTasa(r, { capacidad: 20, porSegundo: 20 });
    for (let i = 0; i < 20; i++) l.intentar();
    r.avanzar(3_600_000);
    let pasan = 0;
    for (let i = 0; i < 100; i++) if (l.intentar()) pasan++;
    expect(pasan).toBe(20);
  });

  it("un ritmo sostenido de 20/s nunca se bloquea; uno de 40/s sí", () => {
    const r = new RelojFalso();
    const l = limiteTasa(r, { capacidad: 20, porSegundo: 20 });
    for (let i = 0; i < 1000; i++) {
      r.avanzar(50);
      expect(l.intentar()).toBe(true);
    }
    const r2 = new RelojFalso();
    const l2 = limiteTasa(r2, { capacidad: 20, porSegundo: 20 });
    let bloqueos = 0;
    for (let i = 0; i < 400; i++) {
      r2.avanzar(25);
      if (!l2.intentar()) bloqueos++;
    }
    expect(bloqueos).toBeGreaterThan(100);
  });

  it("si el reloj retrocede no regala fichas", () => {
    const r = new RelojFalso(1_000_000);
    const l = limiteTasa(r, { capacidad: 2, porSegundo: 1 });
    l.intentar();
    l.intentar();
    r.avanzar(-500);
    expect(l.intentar()).toBe(false);
  });

  it("opciones inválidas lanzan RangeError", () => {
    const r = new RelojFalso();
    for (const o of [
      { capacidad: 0, porSegundo: 1 },
      { capacidad: NaN, porSegundo: 1 },
      { capacidad: 1, porSegundo: 0 },
      { capacidad: 1, porSegundo: -1 },
      { capacidad: Infinity, porSegundo: 1 },
    ]) {
      expect(() => limiteTasa(r, o)).toThrow(RangeError);
    }
  });

  it("contadorDescartes avisa al llegar al máximo y reinicia al vencer la ventana", () => {
    const r = new RelojFalso();
    const c = contadorDescartes(r, 3, 10_000);
    expect([c.registrar(), c.registrar(), c.registrar()]).toEqual([false, false, true]);
    r.avanzar(10_000);
    expect([c.registrar(), c.registrar()]).toEqual([false, false]);
  });
});

/** Pareja de jugadores en un lobby y un espectador. */
function sala(): Montaje {
  const m = montar({ limite: { capacidad: 20, porSegundo: 20 } });
  entrar(m, "c1", "Ana");
  entrar(m, "c2", "Beto");
  m.salida.conectar("e1");
  m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
  m.salida.limpiar();
  return m;
}

const ruido = (i: number) => accion(i, { type: "SET_READY", ready: true });
const errores = (m: Montaje, c: string) => m.salida.de(c).filter((x) => x.type === "error");

describe("núcleo: límite de mensajes por conexión", () => {
  it("las 20 primeras pasan y la 21.ª recibe RATE_LIMITED solo ella y sin tocar el estado", () => {
    const m = sala();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", { type: "resync" });
    expect(errores(m, "c1")).toEqual([]);
    const antes = m.nucleo.instantanea();
    m.nucleo.recibir("c1", accion(77, { type: "SET_READY", ready: false }));
    expect(errores(m, "c1")).toEqual([
      { type: "error", code: "RATE_LIMITED", message: expect.any(String) },
    ]);
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(errores(m, "c2")).toEqual([]);
    expect(m.salida.expulsados).toEqual([]);
  });

  it("un solo aviso por segundo aunque sigan los mensajes", () => {
    const m = sala();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", { type: "resync" });
    for (let i = 0; i < 40; i++) m.nucleo.recibir("c1", ruido(i));
    expect(errores(m, "c1")).toHaveLength(1);
    m.reloj.avanzar(999);
    for (let i = 0; i < 40; i++) m.nucleo.recibir("c1", ruido(i)); // 999 ms: aún no
    expect(errores(m, "c1").length).toBeLessThanOrEqual(2);
    m.reloj.avanzar(1);
    for (let i = 0; i < 25; i++) m.nucleo.recibir("c1", ruido(i)); // pasa el segundo
    const avisos = errores(m, "c1");
    expect(avisos.length).toBeGreaterThanOrEqual(2);
    expect(avisos.every((a) => a.type === "error" && a.code === "RATE_LIMITED")).toBe(true);
  });

  it("tras 100 ms entran 2 más", () => {
    const m = sala();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", { type: "resync" });
    m.nucleo.recibir("c1", { type: "resync" }); // 21.ª: descartada
    m.salida.limpiar();
    m.reloj.avanzar(100);
    m.nucleo.recibir("c1", { type: "resync" });
    m.nucleo.recibir("c1", { type: "resync" });
    m.nucleo.recibir("c1", { type: "resync" });
    expect(m.salida.tipos("c1").filter((t) => t === "sync")).toHaveLength(2);
    expect(errores(m, "c1")).toEqual([]); // el aviso de la 21.ª fue hace menos de 1 s
  });

  it("201 mensajes descartados en 10 s expulsan con el código 4008", () => {
    const m = sala();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", { type: "resync" });
    for (let i = 0; i < 200; i++) m.nucleo.recibir("c1", ruido(i));
    expect(m.salida.expulsados).toEqual([]);
    m.nucleo.recibir("c1", ruido(999)); // el 201.º
    expect(m.salida.expulsados).toHaveLength(1);
    expect(m.salida.expulsados[0]).toMatchObject({ conn: "c1", codigo: CIERRE.DEMASIADO_RAPIDO });
    expect(CIERRE.DEMASIADO_RAPIDO).toBe(4008);
    // Su asiento se conserva como reconectando y la conexión ya no cuenta.
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("reconnecting");
    const n = m.salida.de("c1").length;
    m.nucleo.recibir("c1", ruido(1));
    expect(m.salida.de("c1")).toHaveLength(n);
  });

  it("un asiento expulsado por tasa se recupera con su token", () => {
    const m = montar({ limite: { capacidad: 20, porSegundo: 20 } });
    const a = entrar(m, "c1", "Ana");
    entrar(m, "c2", "Beto");
    for (let i = 0; i < 221; i++) m.nucleo.recibir("c1", { type: "resync" });
    expect(m.salida.expulsados).toHaveLength(1);
    if (!a.ok) throw new Error();
    const v = entrar(m, "c3", "Ana", a.token);
    expect(v.ok && v.player).toBe("j1");
    expect(m.nucleo.instantanea().estado.players["j1"]?.connection).toBe("connected");
  });

  it("201 descartes repartidos en más de 10 s no expulsan", () => {
    const m = sala();
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", { type: "resync" });
    for (let i = 0; i < 150; i++) m.nucleo.recibir("c1", ruido(i));
    m.reloj.avanzar(10_000);
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", { type: "resync" });
    for (let i = 0; i < 150; i++) m.nucleo.recibir("c1", ruido(i));
    expect(m.salida.expulsados).toEqual([]);
  });

  it("un espectador que inunda también se expulsa y baja el contador", () => {
    const m = sala();
    for (let i = 0; i < 221; i++) m.nucleo.recibir("e1", { type: "resync" });
    expect(m.salida.expulsados[0]).toMatchObject({ conn: "e1", codigo: 4008 });
    expect(m.nucleo.instantanea().estado.spectators).toBe(0);
  });

  it("el límite es por conexión: la inundación de una no frena a las demás", () => {
    const m = sala();
    for (let i = 0; i < 100; i++) m.nucleo.recibir("c1", ruido(i));
    m.salida.limpiar();
    m.nucleo.recibir("c2", accion(1, { type: "SET_READY", ready: true }));
    expect(errores(m, "c2")).toEqual([]);
    expect(m.nucleo.instantanea().estado.players["j2"]?.ready).toBe(true);
    expect(m.salida.ultimo("c1", "events")?.state.players["j2"]?.ready).toBe(true);
  });

  it("también cuentan los mensajes malformados, enormes e inválidos", () => {
    const m = sala();
    const basura: unknown[] = ["no json", "x".repeat(20_000), null, 7, [], { type: "?" }];
    for (let i = 0; i < 20; i++) m.nucleo.recibir("c1", basura[i % basura.length]);
    m.salida.limpiar();
    m.nucleo.recibir("c1", "no json");
    expect(errores(m, "c1")).toEqual([
      { type: "error", code: "RATE_LIMITED", message: expect.any(String) },
    ]);
  });

  it("acepta una capacidad y un ritmo propios", () => {
    const m = montar();
    const nucleo = new (m.nucleo.constructor as new (o: unknown) => typeof m.nucleo)({
      codigo: "XYZ234",
      config: m.nucleo.instantanea().estado.config,
      semilla: 1,
      reloj: m.reloj,
      salida: m.salida,
      limite: { capacidad: 2, porSegundo: 1 },
    });
    m.salida.conectar("z1");
    nucleo.unirse("z1", { nombre: "Zed" });
    m.salida.limpiar();
    nucleo.recibir("z1", { type: "resync" });
    nucleo.recibir("z1", { type: "resync" });
    nucleo.recibir("z1", { type: "resync" });
    expect(m.salida.tipos("z1")).toEqual(["sync", "private", "sync", "private", "error"]);
  });
});

describe("HTTP: límite por IP en POST /api/salas", () => {
  const MIN = 60_000;

  it("10 altas pasan y la 11.ª en 10 min es 429 (con Retry-After)", async () => {
    const reloj = new RelojFalso();
    const { base, cerrar } = await arrancar(reloj);
    try {
      for (let i = 0; i < 10; i++) {
        expect((await fetch(`${base}/api/salas`, { method: "POST" })).status, `alta ${i + 1}`).toBe(
          201,
        );
      }
      const r = await fetch(`${base}/api/salas`, { method: "POST" });
      expect(r.status).toBe(429);
      expect(Number(r.headers.get("retry-after"))).toBe(600);
      expect(await r.json()).toEqual({ error: expect.any(String) });
      // Un GET no cuenta ni se bloquea.
      expect((await fetch(`${base}/api/salas/ABC234`)).status).toBe(404);
      reloj.avanzar(10 * MIN - 1);
      expect((await fetch(`${base}/api/salas`, { method: "POST" })).status).toBe(429);
      reloj.avanzar(1);
      expect((await fetch(`${base}/api/salas`, { method: "POST" })).status).toBe(201);
    } finally {
      await cerrar();
    }
  });

  it("X-Forwarded-For no sirve para saltarse el límite", async () => {
    const { base, cerrar } = await arrancar(new RelojFalso());
    try {
      for (let i = 0; i < 10; i++) {
        await fetch(`${base}/api/salas`, {
          method: "POST",
          headers: { "x-forwarded-for": `1.1.1.${i}` },
        });
      }
      const r = await fetch(`${base}/api/salas`, {
        method: "POST",
        headers: { "x-forwarded-for": "9.9.9.9" },
      });
      expect(r.status).toBe(429);
    } finally {
      await cerrar();
    }
  });

  it("limitePorIp: cada IP tiene su cuenta y la ventana se desliza", () => {
    const r = new RelojFalso();
    const l = limitePorIp(r, { maximo: 2, ventanaMs: 1000 });
    expect(l.intentar("a")).toBeNull();
    r.avanzar(400);
    expect(l.intentar("a")).toBeNull();
    expect(l.intentar("a")).toBe(600); // faltan 600 ms para que salga la primera
    expect(l.intentar("b")).toBeNull();
    r.avanzar(600);
    expect(l.intentar("a")).toBeNull(); // salió la primera
    expect(l.intentar("a")).toBe(400);
  });

  it("los intentos rechazados no prolongan el bloqueo", () => {
    const r = new RelojFalso();
    const l = limitePorIp(r, { maximo: 1, ventanaMs: 1000 });
    l.intentar("a");
    for (let i = 0; i < 50; i++) {
      r.avanzar(10);
      l.intentar("a");
    }
    r.avanzar(500);
    expect(l.intentar("a")).toBeNull();
  });

  it("no recuerda más de 10 000 IPs a la vez", () => {
    const r = new RelojFalso();
    const l = limitePorIp(r, { maximo: 1, ventanaMs: 600_000 });
    for (let i = 0; i < 12_000; i++) expect(l.intentar(`ip${i}`)).toBeNull();
    // La más antigua se olvidó; la más reciente sigue limitada.
    expect(l.intentar("ip0")).toBeNull();
    expect(l.intentar("ip11999")).not.toBeNull();
  });

  let servidor: Server | undefined;
  afterEach(async () => {
    await new Promise<void>((ok) => (servidor ? servidor.close(() => ok()) : ok()));
    servidor = undefined;
  });

  async function arrancar(reloj: RelojFalso) {
    let n = 0;
    const g: GestorSalas = {
      maximo: 1000,
      total: () => 0,
      crear: async () => ({ codigo: `ABCD${String(n++).padStart(2, "2")}` }),
      consultar: () => null,
    };
    const app = crearApp(g, { reloj });
    await new Promise<void>((ok) => {
      servidor = app.listen(0, "127.0.0.1", () => ok());
    });
    const base = `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}`;
    return {
      base,
      cerrar: async () => {
        await new Promise<void>((ok) => (servidor ? servidor.close(() => ok()) : ok()));
        servidor = undefined;
      },
    };
  }
});
