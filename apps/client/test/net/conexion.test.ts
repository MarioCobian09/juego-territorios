// Conexión con el servidor: el SDK de Colyseus se sustituye por uno falso en memoria.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MensajeCliente, MensajeServidor } from "@territorios/shared";
import { conectarColyseus, type Caida, type EstadoConexion } from "../../src/net/conexion";
import { guardarAsiento, leerAsiento } from "../../src/net/identidad";

const falso = vi.hoisted(() => {
  class SalaFalsa {
    reconnection = { enabled: true };
    manejadores: Record<string, (m: unknown) => void> = {};
    alSalir: ((codigo: number, razon?: string) => void)[] = [];
    enviados: [string, unknown][] = [];
    salio = false;
    /** Con qué se llamó a `leave`: `false` es un corte; lo demás, salir a propósito. */
    consentido: boolean | undefined;
    onMessage(tipo: string, cb: (m: unknown) => void) {
      this.manejadores[tipo] = cb;
    }
    onLeave(cb: (codigo: number, razon?: string) => void) {
      this.alSalir.push(cb);
    }
    onError() {}
    send(tipo: string, m: unknown) {
      this.enviados.push([tipo, m]);
    }
    async leave(consentido = true) {
      this.salio = true;
      this.consentido = consentido;
    }
    /** El servidor (o la red) cierra la conexión. */
    cerrarCon(codigo: number) {
      for (const cb of this.alSalir) cb(codigo);
    }
  }
  const estado = {
    uniones: [] as { roomId: string; opciones: Record<string, unknown> }[],
    salas: [] as SalaFalsa[],
    fallo: null as Error | null,
  };
  class Client {
    constructor(public url: string) {}
    async joinById(roomId: string, opciones: Record<string, unknown>) {
      estado.uniones.push({ roomId, opciones });
      if (estado.fallo) throw estado.fallo;
      const s = new SalaFalsa();
      estado.salas.push(s);
      return s;
    }
  }
  return { estado, Client, SalaFalsa };
});

vi.mock("@colyseus/sdk", () => ({ Client: falso.Client }));

const RESUMEN = {
  roomId: "R1",
  fase: "lobby",
  jugadores: 1,
  maxPlayers: 6,
  admiteEspectadores: true,
};
let respuestaSala: () => Response;
const fetchFalso = vi.fn(async () => respuestaSala());

async function esperar(cond: () => boolean, ms = 2000): Promise<void> {
  const fin = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fin) throw new Error("tiempo agotado");
    await new Promise((r) => setTimeout(r, 2));
  }
}

/** Conexiones abiertas por la prueba: se cierran al acabar para soltar sus escuchas de la página. */
const abiertas: { cerrar(): void }[] = [];
afterEach(() => {
  for (const e of abiertas.splice(0)) e.cerrar();
});

function abrir(extra: Partial<Parameters<typeof conectarColyseus>[0]> = {}) {
  const estados: EstadoConexion[] = [];
  const caidas: Caida[] = [];
  const mensajes: MensajeServidor[] = [];
  const enlace = conectarColyseus({
    codigo: "ABC234",
    nombre: "Ana",
    base: "http://servidor:2567",
    fetch: fetchFalso as unknown as typeof fetch,
    retardo: () => 1,
    ...extra,
  })({
    mensaje: (m) => mensajes.push(m),
    estado: (e, c) => {
      estados.push(e);
      if (c) caidas.push(c);
    },
  });
  abiertas.push(enlace);
  return { enlace, estados, caidas, mensajes };
}
const ultimaSala = () => falso.estado.salas.at(-1) as InstanceType<typeof falso.SalaFalsa>;

beforeEach(() => {
  localStorage.clear();
  falso.estado.uniones = [];
  falso.estado.salas = [];
  falso.estado.fallo = null;
  fetchFalso.mockReset();
  fetchFalso.mockImplementation(async () => respuestaSala());
  respuestaSala = () => new Response(JSON.stringify(RESUMEN), { status: 200 });
});

describe("conectarColyseus", () => {
  it("resuelve el código, se une con nombre y token guardado y reenvía mensajes", async () => {
    guardarAsiento("ABC234", { token: "tok-1", nombre: "Ana" });
    const { enlace, estados, mensajes } = abrir();
    await esperar(() => estados.includes("conectada"));
    expect(estados).toEqual(["conectando", "conectada"]);
    expect(fetchFalso).toHaveBeenCalledWith("http://servidor:2567/api/salas/ABC234", {
      method: "GET",
    });
    expect(falso.estado.uniones).toEqual([
      { roomId: "R1", opciones: { nombre: "Ana", token: "tok-1" } },
    ]);
    expect(ultimaSala().reconnection.enabled).toBe(false);

    const sync = { type: "sync", seq: 3, t: 1, state: {}, you: { role: "player", player: "j1" } };
    ultimaSala().manejadores["sync"]?.(sync);
    expect(mensajes).toEqual([sync]);

    const accion: MensajeCliente = { type: "action", ref: 7, action: { type: "END_PHASE" } };
    enlace.enviar(accion);
    enlace.enviar({ type: "resync" });
    expect(ultimaSala().enviados).toEqual([
      ["action", accion],
      ["resync", { type: "resync" }],
    ]);
  });

  it("sin token guardado se une solo con el nombre; como espectador no manda el token", async () => {
    const a = abrir();
    await esperar(() => a.estados.includes("conectada"));
    expect(falso.estado.uniones[0]?.opciones).toEqual({ nombre: "Ana" });
    a.enlace.cerrar();

    guardarAsiento("ABC234", { token: "tok-1", nombre: "Ana" });
    const b = abrir({ rol: "spectator" });
    await esperar(() => b.estados.includes("conectada"));
    expect(falso.estado.uniones[1]?.opciones).toEqual({ nombre: "Ana", rol: "spectator" });
  });

  it("guarda el token que llega y lo borra cuando llega token vacío", async () => {
    const { estados } = abrir();
    await esperar(() => estados.includes("conectada"));
    ultimaSala().manejadores["token"]?.({
      type: "token",
      token: "nuevo",
      role: "player",
      player: "j2",
    });
    expect(leerAsiento("ABC234")).toEqual({ token: "nuevo", nombre: "Ana" });
    ultimaSala().manejadores["token"]?.({
      type: "token",
      token: "",
      role: "spectator",
      player: null,
    });
    expect(leerAsiento("ABC234")).toBeNull();
  });

  it("una caída de red pasa a reconectando y vuelve a unirse con el token", async () => {
    guardarAsiento("ABC234", { token: "tok-1", nombre: "Ana" });
    const { estados } = abrir();
    await esperar(() => estados.includes("conectada"));
    ultimaSala().cerrarCon(1006);
    await esperar(() => falso.estado.uniones.length === 2 && estados.at(-1) === "conectada");
    expect(estados).toEqual(["conectando", "conectada", "reconectando", "conectada"]);
    expect(falso.estado.uniones[1]).toEqual({
      roomId: "R1",
      opciones: { nombre: "Ana", token: "tok-1" },
    });
    expect(falso.estado.salas).toHaveLength(2);
  });

  it("si el servidor reinició (otro roomId) se resuelve el código de nuevo", async () => {
    const { estados } = abrir();
    await esperar(() => estados.includes("conectada"));
    respuestaSala = () =>
      new Response(JSON.stringify({ ...RESUMEN, roomId: "R2" }), { status: 200 });
    ultimaSala().cerrarCon(1001);
    await esperar(() => falso.estado.uniones.length === 2);
    expect(falso.estado.uniones[1]?.roomId).toBe("R2");
  });

  it.each([
    [4009, "reemplazada", /otro dispositivo/],
    [4002, "quitado", /anfitrión te quitó/],
    [4003, "rechazada", /no pudo guardar tu entrada/],
    [4008, "limite", /demasiados mensajes/],
  ] as const)("el cierre %i no reconecta y deja la causa %s", async (codigo, causa, texto) => {
    const { estados, caidas } = abrir();
    await esperar(() => estados.includes("conectada"));
    ultimaSala().cerrarCon(codigo);
    await new Promise((r) => setTimeout(r, 30));
    expect(estados).toEqual(["conectando", "conectada", "caida"]);
    expect(caidas).toHaveLength(1);
    expect(caidas[0]?.causa).toBe(causa);
    expect(caidas[0]?.codigo).toBe(codigo);
    expect(caidas[0]?.mensaje).toMatch(texto);
    expect(falso.estado.uniones).toHaveLength(1); // ningún reintento
  });

  it("4001 (apagado ordenado de Colyseus) sí reconecta", async () => {
    const { estados } = abrir();
    await esperar(() => estados.includes("conectada"));
    ultimaSala().cerrarCon(4001);
    await esperar(() => falso.estado.uniones.length === 2);
    expect(estados).not.toContain("caida");
  });

  it("4002 borra el asiento guardado", async () => {
    guardarAsiento("ABC234", { token: "tok-1", nombre: "Ana" });
    const { estados } = abrir();
    await esperar(() => estados.includes("conectada"));
    ultimaSala().cerrarCon(4002);
    expect(leerAsiento("ABC234")).toBeNull();
  });

  it("un servidor que acepta y cierra al instante no repone los reintentos (el retardo crece)", async () => {
    const esperas: number[] = [];
    const { estados } = abrir({
      retardo: (n) => {
        esperas.push(n);
        return 1;
      },
      estableMs: 10_000,
    });
    await esperar(() => estados.includes("conectada"));
    for (let i = 0; i < 3; i++) {
      const n = falso.estado.salas.length;
      ultimaSala().cerrarCon(1006);
      await esperar(() => falso.estado.salas.length === n + 1);
    }
    expect(esperas).toEqual([0, 1, 2]);
  });

  it("tras una conexión estable los reintentos se reponen", async () => {
    const esperas: number[] = [];
    const { estados } = abrir({
      retardo: (n) => {
        esperas.push(n);
        return 1;
      },
      estableMs: 5,
    });
    await esperar(() => estados.includes("conectada"));
    for (let i = 0; i < 2; i++) {
      const n = falso.estado.salas.length;
      await new Promise((r) => setTimeout(r, 25));
      ultimaSala().cerrarCon(1006);
      await esperar(() => falso.estado.salas.length === n + 1);
    }
    expect(esperas).toEqual([0, 0]);
  });

  it("tras 12 reintentos con la sala no disponible se rinde con un aviso claro", async () => {
    const { estados, caidas } = abrir({ intentosSalaNoDisponible: 12 });
    await esperar(() => estados.includes("conectada"));
    respuestaSala = () => new Response("{}", { status: 404 });
    ultimaSala().cerrarCon(1006);
    await esperar(() => estados.includes("caida"));
    expect(fetchFalso.mock.calls.length).toBe(1 + 12);
    expect(caidas[0]?.mensaje).toBe("La sala ya no existe o el servidor no responde.");
  });

  it("una sala inexistente en la primera conexión es una caída definitiva", async () => {
    respuestaSala = () => new Response("{}", { status: 404 });
    const { estados, caidas } = abrir();
    await esperar(() => estados.includes("caida"));
    expect(caidas[0]).toEqual({
      causa: "sala-inexistente",
      mensaje: "No existe una sala con ese código.",
    });
    expect(falso.estado.uniones).toHaveLength(0);
  });

  it("una partida terminada (roomId vacío) cae con «La partida ya terminó.», sin unirse ni reintentar", async () => {
    respuestaSala = () =>
      new Response(JSON.stringify({ ...RESUMEN, roomId: "", fase: "terminada" }), { status: 200 });
    const { estados, caidas } = abrir();
    await esperar(() => estados.includes("caida"));
    expect(caidas[0]).toEqual({ causa: "sala-terminada", mensaje: "La partida ya terminó." });
    await new Promise((r) => setTimeout(r, 30));
    expect(fetchFalso).toHaveBeenCalledTimes(1); // sin bucle de reintentos
    expect(falso.estado.uniones).toHaveLength(0);
  });

  it("GAME_FULL al unirse es un rechazo definitivo con texto claro", async () => {
    falso.estado.fallo = new Error("GAME_FULL");
    const { estados, caidas } = abrir();
    await esperar(() => estados.includes("caida"));
    expect(caidas[0]?.causa).toBe("no-admitido");
    expect(caidas[0]?.mensaje).toBe(
      "La sala está llena o la partida ya empezó y no admite espectadores.",
    );
    expect(falso.estado.uniones).toHaveLength(1);
  });

  it("sin red en la primera conexión se rinde tras 4 intentos; ya conectado reintenta sin límite", async () => {
    fetchFalso.mockRejectedValue(new TypeError("fallo de red"));
    const a = abrir();
    await esperar(() => a.estados.includes("caida"));
    expect(fetchFalso).toHaveBeenCalledTimes(5); // el primero + 4 reintentos
    expect(a.caidas[0]?.causa).toBe("sin-red");
    fetchFalso.mockReset();
    fetchFalso.mockImplementation(async () => respuestaSala());

    const b = abrir();
    await esperar(() => b.estados.includes("conectada"));
    fetchFalso.mockRejectedValue(new TypeError("fallo de red"));
    ultimaSala().cerrarCon(1006);
    const antes = fetchFalso.mock.calls.length;
    await esperar(() => fetchFalso.mock.calls.length >= antes + 8);
    expect(b.estados.at(-1)).toBe("reconectando");
    b.enlace.cerrar();
  });

  it("cerrar() sale de la sala y no reintenta", async () => {
    const { enlace, estados } = abrir();
    await esperar(() => estados.includes("conectada"));
    const sala = ultimaSala();
    enlace.cerrar();
    expect(sala.salio).toBe(true);
    sala.cerrarCon(4000);
    await new Promise((r) => setTimeout(r, 20));
    expect(estados).toEqual(["conectando", "conectada"]);
    expect(falso.estado.uniones).toHaveLength(1);
  });
});

describe("volver a la página: resync y conexión muerta (revisión final, I2)", () => {
  const disparar = {
    visibilitychange: () => document.dispatchEvent(new Event("visibilitychange")),
    online: () => window.dispatchEvent(new Event("online")),
    pageshow: () => window.dispatchEvent(new Event("pageshow")),
  };

  for (const [nombre, evento] of Object.entries(disparar)) {
    it(`${nombre}: envía resync y, si llega el sync, no toca la conexión`, async () => {
      const { estados } = abrir({ esperaSyncMs: 30 });
      await esperar(() => estados.includes("conectada"));
      const sala = ultimaSala();
      evento();
      expect(sala.enviados).toEqual([["resync", { type: "resync" }]]);
      sala.manejadores["sync"]?.({ type: "sync", seq: 1, t: 1, state: {}, you: {} });
      await new Promise((r) => setTimeout(r, 60));
      expect(sala.salio).toBe(false);
      expect(falso.estado.uniones).toHaveLength(1);
      expect(estados).toEqual(["conectando", "conectada"]);
    });

    it(`${nombre}: si no llega sync en el plazo, cierra la sala y reintenta con el token`, async () => {
      guardarAsiento("ABC234", { token: "tok-1", nombre: "Ana" });
      const { estados } = abrir({ esperaSyncMs: 20 });
      await esperar(() => estados.includes("conectada"));
      const muerta = ultimaSala();
      evento();
      await esperar(() => falso.estado.uniones.length === 2 && estados.at(-1) === "conectada");
      expect(muerta.salio).toBe(true);
      // Red lenta no es «salir»: el servidor no debe abrir la votación ni quitar el asiento.
      expect(muerta.consentido).toBe(false);
      expect(estados).toEqual(["conectando", "conectada", "reconectando", "conectada"]);
      expect(falso.estado.uniones[1]?.opciones).toEqual({ nombre: "Ana", token: "tok-1" });
      // La conexión vieja ya no cuenta: su cierre tardío no provoca otro reintento.
      muerta.cerrarCon(1006);
      await new Promise((r) => setTimeout(r, 30));
      expect(falso.estado.uniones).toHaveLength(2);
    });
  }

  it("con la pestaña oculta no se comprueba nada", async () => {
    const { estados } = abrir({ esperaSyncMs: 20 });
    await esperar(() => estados.includes("conectada"));
    const sala = ultimaSala();
    const original = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState");
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    try {
      disparar.visibilitychange();
    } finally {
      delete (document as unknown as Record<string, unknown>)["visibilityState"];
      if (original) Object.defineProperty(Document.prototype, "visibilityState", original);
    }
    expect(sala.enviados).toEqual([]);
  });

  it("tras cerrar() los eventos de la página ya no hacen nada", async () => {
    const { enlace, estados } = abrir({ esperaSyncMs: 20 });
    await esperar(() => estados.includes("conectada"));
    const sala = ultimaSala();
    enlace.cerrar();
    disparar.online();
    expect(sala.enviados).toEqual([]);
  });
});
