// Prueba de red: un servidor real en un puerto efímero y clientes de Colyseus (@colyseus/sdk).
import { Client, type Room } from "@colyseus/sdk";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { MensajeServidor } from "@territorios/shared";
import { iniciarServidor, type ServidorEnMarcha } from "../src/servidor";

let servidor: ServidorEnMarcha;
let base: string;
const abiertas: Room[] = [];

beforeAll(async () => {
  servidor = await iniciarServidor({ puerto: 0, maxSalas: 50 });
  base = `http://127.0.0.1:${servidor.puerto}`;
});

afterAll(async () => {
  for (const r of abiertas) {
    try {
      await r.leave();
    } catch {
      /* ya cerrada */
    }
  }
  await servidor.cerrar();
});

interface Conectado {
  room: Room;
  mensajes: MensajeServidor[];
  token: { token: string; role: string; player: string | null } | null;
  cierres: { code: number; reason?: string }[];
}

async function crearSala(): Promise<{ codigo: string; roomId: string }> {
  const r = await fetch(`${base}/api/salas`, { method: "POST" });
  expect(r.status).toBe(201);
  const { codigo } = (await r.json()) as { codigo: string };
  const g = await fetch(`${base}/api/salas/${codigo}`);
  expect(g.status).toBe(200);
  const { roomId } = (await g.json()) as { roomId: string };
  return { codigo, roomId };
}

async function conectar(roomId: string, opciones: Record<string, unknown>): Promise<Conectado> {
  const client = new Client(`ws://127.0.0.1:${servidor.puerto}`);
  const room = await client.joinById(roomId, opciones);
  abiertas.push(room);
  const c: Conectado = { room, mensajes: [], token: null, cierres: [] };
  for (const tipo of ["sync", "events", "private", "error"] as const) {
    room.onMessage(tipo, (m: MensajeServidor) => c.mensajes.push(m));
  }
  room.onMessage("token", (m: Conectado["token"]) => (c.token = m));
  room.onLeave((code, reason) => c.cierres.push({ code, ...(reason ? { reason } : {}) }));
  return c;
}

async function esperar(cond: () => boolean, ms = 3000): Promise<void> {
  const fin = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fin) throw new Error("tiempo agotado esperando la condición");
    await new Promise((r) => setTimeout(r, 10));
  }
}

const seqDe = (c: Conectado): number | undefined =>
  [...c.mensajes].reverse().find((m) => m.type === "sync" || m.type === "events")?.seq as
    number | undefined;

describe("servidor real", () => {
  it("SPEC-ARQ-001: crear sala por HTTP, resolver el código, unirse con dos clientes y ver el mismo seq", async () => {
    const { codigo, roomId } = await crearSala();
    expect(codigo).toMatch(/^[2-9A-HJKMNP-Z]{6}$/);
    const resumen = await (await fetch(`${base}/api/salas/${codigo}`)).json();
    expect(resumen).toEqual({
      roomId,
      fase: "lobby",
      jugadores: 0,
      maxPlayers: 6,
      admiteEspectadores: true,
    });

    const a = await conectar(roomId, { nombre: "Ana" });
    await esperar(() => a.mensajes.some((m) => m.type === "sync") && a.token !== null);
    expect(a.token).toMatchObject({ role: "player", player: "j1" });
    expect(a.token?.token).toMatch(/^[0-9a-f]{32}$/);
    const sync = a.mensajes.find((m) => m.type === "sync");
    expect(sync?.type === "sync" && sync.you).toEqual({ role: "player", player: "j1" });

    const b = await conectar(roomId, { nombre: "Beto" });
    await esperar(() => b.mensajes.some((m) => m.type === "sync"));
    // Ana ve entrar a Beto con un events; los dos acaban en el mismo seq.
    await esperar(() => seqDe(a) !== undefined && seqDe(a) === seqDe(b));
    expect(seqDe(a)).toBe(seqDe(b));

    // Una acción de Beto: ambos reciben el mismo seq, y solo Beto ve el error de una rechazada.
    b.room.send("action", { type: "action", ref: 1, action: { type: "SET_READY", ready: true } });
    await esperar(() => seqDe(a) === (seqDe(b) ?? 0) && (seqDe(a) ?? 0) > 2);
    const ev = a.mensajes.filter((m) => m.type === "events").pop();
    expect(ev?.type === "events" && ev.state.players["j2"]?.ready).toBe(true);

    b.room.send("action", { type: "action", ref: 2, action: { type: "START_GAME" } });
    await esperar(() => b.mensajes.some((m) => m.type === "error"));
    const err = b.mensajes.find((m) => m.type === "error");
    expect(err).toMatchObject({ code: "NOT_HOST", actionRef: 2 });
    expect(a.mensajes.some((m) => m.type === "error")).toBe(false);

    // El resumen HTTP refleja a los dos jugadores.
    const res2 = await (await fetch(`${base}/api/salas/${codigo}`)).json();
    expect(res2).toMatchObject({ fase: "lobby", jugadores: 2 });
  });

  it("GET /api/salas/ZZZZZZ → 404", async () => {
    const r = await fetch(`${base}/api/salas/ZZZZZZ`);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: "Sala no encontrada" });
  });

  it("un jugador que vuelve con su token recupera el asiento y reemplaza a la conexión anterior", async () => {
    const { roomId } = await crearSala();
    const a = await conectar(roomId, { nombre: "Ana" });
    await esperar(() => a.token !== null);
    const token = a.token?.token as string;

    const a2 = await conectar(roomId, { nombre: "Ana", token });
    await esperar(() => a2.mensajes.some((m) => m.type === "sync"));
    const sync = a2.mensajes.find((m) => m.type === "sync");
    expect(sync?.type === "sync" && sync.you).toEqual({ role: "player", player: "j1" });
    // No se vuelve a entregar el token en una reentrada.
    expect(a2.token).toBeNull();
    // La primera conexión se cierra con el código de «reemplazada».
    await esperar(() => a.cierres.length > 0);
    expect(a.cierres[0]?.code).toBe(4001);
  });

  it("la sala llena rechaza antes de entrar, con el código del error", async () => {
    const { roomId } = await crearSala();
    const cs: Conectado[] = [];
    for (let i = 1; i <= 6; i++) cs.push(await conectar(roomId, { nombre: `J${i}` }));
    await expect(conectar(roomId, { nombre: "Sobra" })).rejects.toThrow(/GAME_FULL/);
    // Pero un espectador sí cabe (allowSpectators por defecto).
    const e = await conectar(roomId, { nombre: "Mirón", rol: "spectator" });
    await esperar(() => e.mensajes.some((m) => m.type === "sync"));
    expect(e.mensajes.some((m) => m.type === "private")).toBe(false);
  });

  it("el emparejamiento público no ve las salas: join/joinOrCreate sin roomId se rechazan, joinById funciona", async () => {
    const { roomId } = await crearSala();
    const client = new Client(`ws://127.0.0.1:${servidor.puerto}`);
    await expect(client.join("partida", { nombre: "Intruso" })).rejects.toThrow();
    await expect(client.joinOrCreate("partida", { nombre: "Intruso" })).rejects.toThrow();
    const c = await conectar(roomId, { nombre: "Ana" });
    await esperar(() => c.mensajes.some((m) => m.type === "sync"));
  });

  it("no se puede crear una sala saltándose POST /api/salas", async () => {
    const client = new Client(`ws://127.0.0.1:${servidor.puerto}`);
    await expect(client.create("partida", { codigo: "ABC234", semilla: 1 })).rejects.toThrow();
    expect((await fetch(`${base}/api/salas/ABC234`)).status).toBe(404);
  });

  it("un mensaje por encima de maxPayload no llega a la sala (la conexión se cierra)", async () => {
    const { roomId } = await crearSala();
    const a = await conectar(roomId, { nombre: "Ana" });
    await esperar(() => a.mensajes.some((m) => m.type === "sync"));
    a.room.send("action", {
      type: "action",
      ref: 1,
      action: { type: "SET_READY", ready: true },
      x: "a".repeat(20_000),
    });
    await esperar(() => a.cierres.length > 0);
    expect(a.cierres[0]?.code).toBeGreaterThanOrEqual(1000);
  });
});
