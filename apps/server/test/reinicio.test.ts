// Reinicio real del servidor (Fase 2, Tarea 6; SPEC-ARQ-001 CA-3): una partida a medias, se apaga
// el servidor, se levanta otro con la misma base y la partida continúa hasta GAME_OVER con los
// mismos asientos y tokens. Servidores y clientes reales en puertos efímeros; base en un archivo.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { afterEach, describe, expect, it } from "vitest";
import {
  botAction,
  createRng,
  estadoDeMirada,
  type Action,
  type MensajeServidor,
  type PrivateSnapshot,
  type PublicGameState,
  type Rng,
} from "@territorios/shared";
import { iniciarServidor, type ServidorEnMarcha } from "../src/servidor";

const carpetas: string[] = [];
const servidores: ServidorEnMarcha[] = [];
const salas: Room[] = [];

afterEach(async () => {
  for (const r of salas.splice(0)) {
    try {
      await r.leave();
    } catch {
      /* ya cerrada */
    }
  }
  for (const s of servidores.splice(0)) {
    try {
      await s.cerrar();
    } catch {
      /* ya cerrado */
    }
  }
  (globalThis as { gc?: () => void }).gc?.();
  for (const d of carpetas.splice(0)) {
    try {
      rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
    } catch {
      /* libsql suelta el archivo al recoger la basura; si no, queda en la carpeta temporal */
    }
  }
});

interface Jugador {
  nombre: string;
  room: Room | null;
  token: string | null;
  player: string | null;
  estado: PublicGameState | null;
  snapshot: PrivateSnapshot | null;
  seq: number;
  errores: MensajeServidor[];
  cierres: number[];
  /** Ganador anunciado por el evento `GAME_OVER`. */
  ganador: string | null;
}

function nuevoJugador(nombre: string): Jugador {
  return {
    nombre,
    room: null,
    token: null,
    player: null,
    estado: null,
    snapshot: null,
    seq: -1,
    errores: [],
    cierres: [],
    ganador: null,
  };
}

async function esperar(cond: () => boolean, ms = 5000): Promise<void> {
  const fin = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fin) throw new Error("tiempo agotado esperando la condición");
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function conectar(
  s: ServidorEnMarcha,
  roomId: string,
  j: Jugador,
  opciones: Record<string, unknown>,
): Promise<void> {
  const client = new Client(`ws://127.0.0.1:${s.puerto}`);
  const room = await client.joinById(roomId, opciones);
  salas.push(room);
  j.room = room;
  j.seq = -1;
  j.estado = null;
  j.snapshot = null;
  j.cierres = [];
  for (const tipo of ["sync", "events", "private", "error"] as const) {
    room.onMessage(tipo, (m: MensajeServidor) => {
      if (m.type === "sync" || m.type === "events") {
        j.estado = m.state;
        j.seq = m.seq;
        if (m.type === "sync" && m.you.role === "player") j.player = m.you.player;
        if (m.type === "events") {
          for (const e of m.events) if (e.type === "GAME_OVER") j.ganador = e.winner;
        }
      } else if (m.type === "private") {
        j.snapshot = m.snapshot;
      } else if (m.type === "error") {
        j.errores.push(m);
      }
    });
  }
  room.onMessage("token", (m: { token: string; player: string | null }) => {
    j.token = m.token;
    j.player = m.player;
  });
  room.onLeave((code) => j.cierres.push(code));
  await esperar(() => j.estado !== null);
}

async function crearSala(s: ServidorEnMarcha): Promise<{ codigo: string; roomId: string }> {
  const base = `http://127.0.0.1:${s.puerto}`;
  const r = await fetch(`${base}/api/salas`, { method: "POST" });
  expect(r.status).toBe(201);
  const { codigo } = (await r.json()) as { codigo: string };
  return { codigo, roomId: await roomIdDe(s, codigo) };
}

async function roomIdDe(s: ServidorEnMarcha, codigo: string): Promise<string> {
  const g = await fetch(`http://127.0.0.1:${s.puerto}/api/salas/${codigo}`);
  expect(g.status).toBe(200);
  return ((await g.json()) as { roomId: string }).roomId;
}

let ref = 1;
function enviar(j: Jugador, action: Action): void {
  j.room?.send("action", { type: "action", ref: ref++, action });
}

/** Un humano juega con la política del bot mirando solo lo que su cliente sabe. Devuelve si jugó. */
async function jugarUnPaso(js: Jugador[], rng: Rng): Promise<boolean> {
  for (const j of js) {
    if (j.estado === null || j.snapshot === null || j.player === null) continue;
    let a: Action;
    try {
      a = botAction(estadoDeMirada(j.estado, j.snapshot, j.player), j.player, rng);
    } catch {
      continue; // no le toca
    }
    const antes = Math.max(...js.map((x) => x.seq));
    enviar(j, a);
    await esperar(() => js.every((x) => x.seq > antes) || j.errores.length > 0);
    if (j.errores.length > 0) throw new Error(`rechazada: ${JSON.stringify(j.errores[0])}`);
    return true;
  }
  return false;
}

const nuevaCarpeta = (): string => {
  const d = mkdtempSync(join(tmpdir(), "territorios-reinicio-"));
  carpetas.push(d);
  return d;
};

async function levantar(base: string): Promise<ServidorEnMarcha> {
  const s = await iniciarServidor({ puerto: 0, maxSalas: 10, base });
  servidores.push(s);
  return s;
}

describe("SPEC-ARQ-001 CA-3: reinicio real del servidor", () => {
  it("una partida a medias sobrevive a apagar y volver a levantar el servidor: mismos asientos y tokens, hasta GAME_OVER", async () => {
    const url = `file:${join(nuevaCarpeta(), "partidas.sqlite")}`;
    const s1 = await levantar(url);
    const { codigo, roomId } = await crearSala(s1);

    const ana = nuevoJugador("Ana");
    const beto = nuevoJugador("Beto");
    await conectar(s1, roomId, ana, { nombre: "Ana" });
    await conectar(s1, roomId, beto, { nombre: "Beto" });
    await esperar(() => ana.token !== null && beto.token !== null);
    const tokenAna = ana.token as string;
    const tokenBeto = beto.token as string;
    expect([ana.player, beto.player]).toEqual(["j1", "j2"]);

    enviar(ana, {
      type: "UPDATE_CONFIG",
      config: {
        mapId: "prueba",
        mode: { type: "turn-limit", rounds: 2 },
        turnTimerSeconds: null,
        initialPlacement: "simultaneous",
      },
    });
    await esperar(() => ana.estado?.config.mapId === "prueba");
    enviar(beto, { type: "SET_READY", ready: true });
    await esperar(() => ana.estado?.players["j2"]?.ready === true);
    enviar(ana, { type: "START_GAME" });
    await esperar(() => ana.estado?.status !== "LOBBY" && ana.snapshot !== null);
    await esperar(() => beto.snapshot !== null);

    // A mitad de la partida: ya en el primer turno, con algunas acciones hechas.
    const rng = createRng(2024);
    let hechas = 0;
    while (hechas < 14 || ana.estado?.status !== "IN_TURN") {
      if (!(await jugarUnPaso([ana, beto], rng))) throw new Error("nadie pudo jugar");
      hechas++;
      expect(ana.estado?.status).not.toBe("GAME_OVER");
    }
    const turnoAntes = ana.estado?.turn as number;
    const territoriosAntes = JSON.stringify(ana.estado?.territories);
    const seqAntes = ana.seq;

    // Se apaga el servidor (las salas se eliminan, los clientes se caen).
    await s1.cerrar();
    await esperar(() => ana.cierres.length > 0 && beto.cierres.length > 0);
    servidores.splice(servidores.indexOf(s1), 1);

    // Otro servidor con la misma base: la sala está con el mismo código.
    const s2 = await levantar(url);
    const resumen = await (await fetch(`http://127.0.0.1:${s2.puerto}/api/salas/${codigo}`)).json();
    expect(resumen).toMatchObject({ fase: "en-curso", jugadores: 2 });
    const roomId2 = (resumen as { roomId: string }).roomId;
    expect(roomId2).not.toBe(roomId);

    // Con sus tokens vuelven a los mismos asientos y a lo mismo que dejaron.
    const ana2 = nuevoJugador("Ana");
    const beto2 = nuevoJugador("Beto");
    await conectar(s2, roomId2, ana2, { nombre: "Ana", token: tokenAna });
    await conectar(s2, roomId2, beto2, { nombre: "Beto", token: tokenBeto });
    await esperar(() => ana2.snapshot !== null && beto2.snapshot !== null);
    expect([ana2.player, beto2.player]).toEqual(["j1", "j2"]);
    expect(ana2.token).toBeNull(); // el token no se vuelve a entregar
    expect(ana2.estado?.turn).toBe(turnoAntes);
    expect(JSON.stringify(ana2.estado?.territories)).toBe(territoriosAntes);
    expect(ana2.seq).toBeGreaterThanOrEqual(seqAntes);

    // Un token inventado no da asiento: solo un espectador.
    const intruso = nuevoJugador("Intruso");
    await conectar(s2, roomId2, intruso, { nombre: "Intruso", token: "f".repeat(32) });
    expect(intruso.player).toBeNull();
    expect(intruso.token).toBe(""); // el cliente debe borrar su token
    await intruso.room?.leave();

    // La partida sigue hasta el final.
    for (let i = 0; i < 3000 && ana2.estado?.status !== "GAME_OVER"; i++) {
      if (!(await jugarUnPaso([ana2, beto2], rng))) throw new Error("nadie pudo jugar");
    }
    expect(ana2.estado?.status).toBe("GAME_OVER");
    await esperar(() => ana2.ganador !== null && beto2.ganador === ana2.ganador);
    expect(["j1", "j2"]).toContain(ana2.ganador);
    const fin = await (await fetch(`http://127.0.0.1:${s2.puerto}/api/salas/${codigo}`)).json();
    expect(fin).toMatchObject({ fase: "terminada" });
  }, 60_000);

  it("un lobby con asientos y bots sobrevive al reinicio", async () => {
    const url = `file:${join(nuevaCarpeta(), "lobby.sqlite")}`;
    const s1 = await levantar(url);
    const { codigo, roomId } = await crearSala(s1);
    const ana = nuevoJugador("Ana");
    await conectar(s1, roomId, ana, { nombre: "Ana" });
    await esperar(() => ana.token !== null);
    enviar(ana, { type: "ADD_BOT" });
    await esperar(() => Object.keys(ana.estado?.players ?? {}).length === 2);
    await s1.cerrar();
    servidores.splice(servidores.indexOf(s1), 1);

    const s2 = await levantar(url);
    const roomId2 = await roomIdDe(s2, codigo);
    const ana2 = nuevoJugador("Ana");
    await conectar(s2, roomId2, ana2, { nombre: "Ana", token: ana.token as string });
    expect(ana2.player).toBe("j1");
    expect(Object.keys(ana2.estado?.players ?? {}).sort()).toEqual(["j1", "j2"]);
    expect(ana2.estado?.players["j2"]?.isBot).toBe(true);
    // Hay un asiento libre más y se puede seguir configurando.
    const carla = nuevoJugador("Carla");
    await conectar(s2, roomId2, carla, { nombre: "Carla" });
    await esperar(() => carla.token !== null);
    expect(carla.player).toBe("j3");
  }, 30_000);

  it("las salas terminadas y la base vacía no impiden arrancar; un código ocupado en la base no se reutiliza", async () => {
    const url = `file:${join(nuevaCarpeta(), "vacia.sqlite")}`;
    const s1 = await levantar(url);
    const { codigo } = await crearSala(s1);
    await s1.cerrar();
    servidores.splice(servidores.indexOf(s1), 1);
    const s2 = await levantar(url);
    // La sala (lobby vacío) se recuperó con su código; crear otra no repite ese código.
    expect((await fetch(`http://127.0.0.1:${s2.puerto}/api/salas/${codigo}`)).status).toBe(200);
    const otra = await crearSala(s2);
    expect(otra.codigo).not.toBe(codigo);
  }, 30_000);
});
