// Arranque de punta a punta en un solo puerto (Fase 2, Tarea 9; SPEC-ARQ-004 CA-1, SPEC-ARQ-001 CA-3
// a nivel de proceso): el mismo puerto sirve el cliente, la API y el WebSocket, y reabrir el
// servidor sobre el mismo archivo SQLite conserva la partida en curso.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { afterEach, describe, expect, it } from "vitest";
import type { MensajeServidor, PublicGameState } from "@territorios/shared";
import { iniciarServidor, type ServidorEnMarcha } from "../src/servidor";

const INDICE = `<!doctype html><html><head></head><body><div id="raiz"></div></body></html>`;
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

const temporal = (): string => {
  const d = mkdtempSync(join(tmpdir(), "territorios-arranque-"));
  carpetas.push(d);
  return d;
};

function clienteFalso(): string {
  const dist = join(temporal(), "dist");
  mkdirSync(dist);
  writeFileSync(join(dist, "index.html"), INDICE);
  return dist;
}

async function levantar(base: string, dist: string): Promise<ServidorEnMarcha> {
  const s = await iniciarServidor({ puerto: 0, maxSalas: 10, base, carpetaCliente: dist });
  servidores.push(s);
  return s;
}

async function esperar(cond: () => boolean, ms = 5000): Promise<void> {
  const fin = Date.now() + ms;
  while (!cond()) {
    if (Date.now() > fin) throw new Error("tiempo agotado esperando la condición");
    await new Promise((r) => setTimeout(r, 5));
  }
}

interface Mirilla {
  room: Room;
  estado: PublicGameState | null;
  token: string | null;
  cierres: number[];
}

async function unirse(
  s: ServidorEnMarcha,
  roomId: string,
  opciones: Record<string, unknown>,
): Promise<Mirilla> {
  // El WebSocket va al MISMO puerto que sirve los estáticos.
  const room = await new Client(`ws://127.0.0.1:${s.puerto}`).joinById(roomId, opciones);
  salas.push(room);
  const m: Mirilla = { room, estado: null, token: null, cierres: [] };
  for (const tipo of ["sync", "events"] as const) {
    room.onMessage(tipo, (msg: MensajeServidor) => {
      if (msg.type === "sync" || msg.type === "events") m.estado = msg.state;
    });
  }
  room.onMessage("token", (t: { token: string }) => (m.token = t.token));
  room.onLeave((c) => m.cierres.push(c));
  await esperar(() => m.estado !== null);
  return m;
}

describe("un solo puerto", () => {
  it("con host 127.0.0.1 escucha solo en loopback (modo túnel)", async () => {
    const s = await iniciarServidor({
      puerto: 0,
      maxSalas: 2,
      carpetaCliente: clienteFalso(),
      host: "127.0.0.1",
    });
    servidores.push(s);
    expect(s.host).toBe("127.0.0.1");
    expect((await fetch(`http://127.0.0.1:${s.puerto}/`)).status).toBe(200);
  });

  it("el mismo puerto sirve el cliente, la API y el WebSocket", async () => {
    const dist = clienteFalso();
    const s = await levantar(`file:${join(temporal(), "p.sqlite")}`, dist);
    const base = `http://127.0.0.1:${s.puerto}`;
    expect(await (await fetch(`${base}/`)).text()).toBe(INDICE);
    expect(await (await fetch(`${base}/cualquier-ruta?sala=ABC234`)).text()).toBe(INDICE);
    expect((await fetch(`${base}/api/salas/ABCDEF`)).status).toBe(404);

    const { codigo } = (await (await fetch(`${base}/api/salas`, { method: "POST" })).json()) as {
      codigo: string;
    };
    const { roomId } = (await (await fetch(`${base}/api/salas/${codigo}`)).json()) as {
      roomId: string;
    };
    const ana = await unirse(s, roomId, { nombre: "Ana" });
    expect(ana.estado?.status).toBe("LOBBY");
    expect(Object.keys(ana.estado?.players ?? {})).toHaveLength(1);
  });

  it("cerrar y reabrir sobre el mismo SQLite conserva la partida en curso (SPEC-ARQ-001 CA-3)", async () => {
    const dist = clienteFalso();
    const url = `file:${join(temporal(), "partidas.sqlite")}`;
    const s1 = await levantar(url, dist);
    const base1 = `http://127.0.0.1:${s1.puerto}`;
    const { codigo } = (await (await fetch(`${base1}/api/salas`, { method: "POST" })).json()) as {
      codigo: string;
    };
    const { roomId } = (await (await fetch(`${base1}/api/salas/${codigo}`)).json()) as {
      roomId: string;
    };
    const ana = await unirse(s1, roomId, { nombre: "Ana" });
    const beto = await unirse(s1, roomId, { nombre: "Beto" });
    await esperar(() => ana.token !== null && beto.token !== null);
    ana.room.send("action", {
      type: "action",
      ref: 1,
      action: {
        type: "UPDATE_CONFIG",
        config: {
          mapId: "prueba",
          mode: { type: "turn-limit", rounds: 2 },
          turnTimerSeconds: null,
          initialPlacement: "simultaneous",
        },
      },
    });
    await esperar(() => ana.estado?.config.mapId === "prueba");
    beto.room.send("action", {
      type: "action",
      ref: 2,
      action: { type: "SET_READY", ready: true },
    });
    await esperar(() => ana.estado?.players["j2"]?.ready === true);
    ana.room.send("action", { type: "action", ref: 3, action: { type: "START_GAME" } });
    await esperar(() => ana.estado?.status !== "LOBBY");
    const estadoAntes = ana.estado?.status;
    const tokenAna = ana.token as string;

    // Cierre ordenado (lo mismo que hacen SIGINT/SIGTERM con `senales: true`): guarda y cierra.
    await s1.cerrar();
    servidores.splice(servidores.indexOf(s1), 1);
    await esperar(() => ana.cierres.length > 0);

    const s2 = await levantar(url, dist);
    const resumen = (await (
      await fetch(`http://127.0.0.1:${s2.puerto}/api/salas/${codigo}`)
    ).json()) as { fase: string; jugadores: number; roomId: string };
    expect(resumen).toMatchObject({ fase: "en-curso", jugadores: 2 });
    // Con su token Ana vuelve a su asiento y al mismo estado de la partida.
    const ana2 = await unirse(s2, resumen.roomId, { nombre: "Ana", token: tokenAna });
    expect(ana2.estado?.status).toBe(estadoAntes);
    expect(ana2.estado?.players["j1"]?.name).toBe("Ana");
    // Y el cliente sigue sirviéndose en el servidor nuevo.
    expect(await (await fetch(`http://127.0.0.1:${s2.puerto}/`)).text()).toBe(INDICE);
  });
});
