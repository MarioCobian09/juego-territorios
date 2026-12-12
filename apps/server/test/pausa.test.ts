// Pausa de las partidas abandonadas (revisión final, I1), ráfaga de mensajes (I4) y límite por IP
// de las consultas (I3). Reloj falso: sin esperas reales salvo la prueba con servidor.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client, type Room } from "@colyseus/sdk";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MensajeServidor, PublicGameState } from "@territorios/shared";
import { crearApp, type GestorSalas } from "../src/http/app";
import { salasVivas } from "../src/rooms/GameRoom";
import { ESPERA_PARTIDA_SIN_HUMANOS_MS, NucleoSala } from "../src/rooms/NucleoSala";
import { LIMITE_MENSAJES } from "../src/rooms/limite";
import { iniciarServidor, type ServidorEnMarcha } from "../src/servidor";
import {
  RelojFalso,
  RepoEspia,
  SIN_LIMITE,
  SalidaEspia,
  accion,
  arrancar,
  configDePrueba,
  entrar,
  montar,
} from "./ayudas";

const MIN30 = ESPERA_PARTIDA_SIN_HUMANOS_MS; // 10 min (nombre histórico de la constante local)

describe("I1: partida en curso sin ningún humano conectado durante 10 min", () => {
  function enCurso(alEliminar: () => void) {
    const m = montar({ limite: SIN_LIMITE, alEliminar, config: { turnTimerSeconds: 30 } });
    const tokens = arrancar(m, 2, 1);
    return { m, tokens };
  }

  it("se cierra a los 10 min, ni antes: sin plazos, ausentes ni bots y sin escribir en la base", () => {
    const alEliminar = vi.fn();
    const { m } = enCurso(alEliminar);
    m.nucleo.salir("c1", true);
    m.nucleo.salir("c2", true);
    m.reloj.avanzar(MIN30 - 1);
    expect(alEliminar).not.toHaveBeenCalled();
    m.reloj.avanzar(1);
    expect(alEliminar).toHaveBeenCalledTimes(1);
    // Pausada: no queda ningún temporizador (plazo, ausente, bot, reconexión) y no se escribe más.
    expect(m.reloj.pendientes).toBe(0);
    const guardados = m.repo.guardados.length;
    m.reloj.avanzar(24 * 60 * 60 * 1000);
    expect(m.repo.guardados.length).toBe(guardados);
    expect(m.reloj.pendientes).toBe(0);
  });

  it("a los 10 min la partida queda marcada como abandonada (no se recupera al reiniciar)", () => {
    const { m } = enCurso(vi.fn());
    m.nucleo.salir("c1", true);
    m.nucleo.salir("c2", true);
    m.reloj.avanzar(MIN30 - 1);
    expect(m.repo.abandonadas).toBe(0);
    m.reloj.avanzar(1);
    expect(m.repo.abandonadas).toBe(1);
  });

  it("un humano que vuelve antes de los 10 min cancela el cierre", () => {
    const alEliminar = vi.fn();
    const { m, tokens } = enCurso(alEliminar);
    m.nucleo.salir("c1", true);
    m.nucleo.salir("c2", true);
    m.reloj.avanzar(MIN30 - 60_000);
    expect(entrar(m, "c9", "Jugador1", tokens["c1"]).ok).toBe(true);
    m.reloj.avanzar(2 * MIN30);
    expect(alEliminar).not.toHaveBeenCalled();
  });

  it("espectadores sin ningún jugador conectado tampoco impiden la pausa", () => {
    const alEliminar = vi.fn();
    const { m } = enCurso(alEliminar);
    m.salida.conectar("e1");
    m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
    m.nucleo.salir("c1", true);
    m.nucleo.salir("c2", true);
    m.reloj.avanzar(MIN30);
    expect(alEliminar).toHaveBeenCalledTimes(1);
  });
});

describe("I4: el límite de ráfaga se aplica al llegar el mensaje", () => {
  it("la ráfaga de D13 son 50 mensajes: el 51.º se descarta con RATE_LIMITED", () => {
    expect(LIMITE_MENSAJES.capacidad).toBe(50);
    const m = montar();
    entrar(m, "c1", "Ana");
    m.salida.limpiar();
    for (let i = 0; i < 50; i++) m.nucleo.recibir("c1", { type: "resync" });
    expect(m.salida.tipos("c1").filter((t) => t === "sync")).toHaveLength(50);
    m.nucleo.recibir("c1", { type: "resync" });
    const errores = m.salida.de("c1").filter((x) => x.type === "error");
    expect(errores).toHaveLength(1);
    expect(errores[0]).toMatchObject({ code: "RATE_LIMITED" });
  });

  it("con un guardado lento retenido la cola no crece más allá de la ráfaga", async () => {
    const reloj = new RelojFalso();
    const salida = new SalidaEspia();
    let soltar: () => void = () => {};
    const repo = new RepoEspia();
    // El primer guardado no termina hasta que la prueba lo suelta; los demás son inmediatos.
    let primero = true;
    repo.guardar = () => {
      if (!primero) return;
      primero = false;
      return new Promise<void>((r) => (soltar = r));
    };
    const n = new NucleoSala({
      codigo: "ABC234",
      config: configDePrueba(),
      semilla: 1,
      reloj,
      salida,
      repo,
    });
    salida.conectar("c1");
    n.unirse("c1", { nombre: "Ana" }); // su entrada se guarda: queda un guardado en curso
    expect(n.ocupado).toBe(true);
    for (let i = 0; i < 5000; i++) n.recibir("c1", accion(i, { type: "SET_READY", ready: true }));
    // Sin el límite al llegar habría 5000 en cola; con él, solo la ráfaga (más lo de la entrada).
    expect(n.enCola).toBeLessThanOrEqual(LIMITE_MENSAJES.capacidad + 2);
    soltar();
    await n.libre();
  });
});

describe("I3: límite por IP de las consultas de sala y del emparejamiento", () => {
  let servidor: Server | undefined;
  afterEach(async () => {
    await new Promise<void>((ok) => (servidor ? servidor.close(() => ok()) : ok()));
    servidor = undefined;
  });
  const gestor: GestorSalas = {
    maximo: 1000,
    total: () => 0,
    crear: () => Promise.resolve({ codigo: "ABC234" }),
    consultar: () => null,
  };
  async function levantar(): Promise<string> {
    const app = crearApp(gestor, {
      reloj: new RelojFalso(),
      limiteCreacion: { maximo: 2, ventanaMs: 600_000 },
      limiteConsulta: { maximo: 3, ventanaMs: 60_000 },
    });
    await new Promise<void>((ok) => {
      servidor = app.listen(0, "127.0.0.1", () => ok());
    });
    return `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}`;
  }

  it("GET /api/salas/:codigo da 429 al pasar el tope, con su propio cubo", async () => {
    const base = await levantar();
    const estados: number[] = [];
    for (let i = 0; i < 5; i++) estados.push((await fetch(`${base}/api/salas/ABC234`)).status);
    expect(estados).toEqual([404, 404, 404, 429, 429]);
    // El cupo de altas no se tocó.
    expect((await fetch(`${base}/api/salas`, { method: "POST" })).status).toBe(201);
  });

  it("con el servidor real, el límite también cubre /matchmake de Colyseus", async () => {
    const s = await iniciarServidor({ puerto: 0, maxSalas: 2 });
    try {
      let c429 = 0;
      for (let i = 0; i < 70; i++) {
        const r = await fetch(`http://127.0.0.1:${s.puerto}/matchmake/joinById/zzz`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        if (r.status === 429) c429++;
      }
      expect(c429).toBeGreaterThanOrEqual(5); // 60 por minuto y por IP; las 10 últimas se rechazan
    } finally {
      await s.cerrar();
    }
  });
});

describe("I1: una partida pausada vuelve a la memoria cuando alguien la consulta", () => {
  const carpetas: string[] = [];
  const salas: Room[] = [];
  const servidores: ServidorEnMarcha[] = [];
  afterEach(async () => {
    for (const r of salas.splice(0)) await r.leave().catch(() => undefined);
    for (const s of servidores.splice(0)) await s.cerrar().catch(() => undefined);
    for (const d of carpetas.splice(0)) {
      try {
        rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
      } catch {
        /* libsql suelta el archivo al recoger la basura */
      }
    }
  });
  const esperar = async (cond: () => boolean, ms = 5000): Promise<void> => {
    const fin = Date.now() + ms;
    while (!cond()) {
      if (Date.now() > fin) throw new Error("tiempo agotado esperando la condición");
      await new Promise((r) => setTimeout(r, 10));
    }
  };

  it("la sala sale de memoria con su fila intacta y GET /api/salas/:codigo la recupera con reanudar()", async () => {
    const dir = mkdtempSync(join(tmpdir(), "territorios-pausa-"));
    carpetas.push(dir);
    const s = await iniciarServidor({
      puerto: 0,
      maxSalas: 4,
      base: `file:${join(dir, "p.sqlite").replaceAll("\\", "/")}`,
    });
    servidores.push(s);
    const base = `http://127.0.0.1:${s.puerto}`;
    const { codigo } = (await (await fetch(`${base}/api/salas`, { method: "POST" })).json()) as {
      codigo: string;
    };
    const roomId = (
      (await (await fetch(`${base}/api/salas/${codigo}`)).json()) as { roomId: string }
    ).roomId;
    const unir = async (nombre: string, token?: string) => {
      const room = await new Client(`ws://127.0.0.1:${s.puerto}`).joinById(roomId, {
        nombre,
        ...(token ? { token } : {}),
      });
      salas.push(room);
      const v: { estado: PublicGameState | null; token: string | null } = {
        estado: null,
        token: null,
      };
      for (const t of ["sync", "events"] as const) {
        room.onMessage(t, (m: MensajeServidor) => {
          if (m.type === "sync" || m.type === "events") v.estado = m.state;
        });
      }
      room.onMessage("token", (m: { token: string }) => (v.token = m.token));
      await esperar(() => v.estado !== null);
      return { room, v };
    };
    const ana = await unir("Ana");
    const beto = await unir("Beto");
    await esperar(() => ana.v.token !== null && beto.v.token !== null);
    ana.room.send("action", {
      type: "action",
      ref: 1,
      action: {
        type: "UPDATE_CONFIG",
        config: {
          mapId: "prueba",
          mode: { type: "turn-limit", rounds: 2 },
          turnTimerSeconds: null,
        },
      },
    });
    await esperar(() => ana.v.estado?.config.mapId === "prueba");
    beto.room.send("action", {
      type: "action",
      ref: 2,
      action: { type: "SET_READY", ready: true },
    });
    await esperar(() => ana.v.estado?.players["j2"]?.ready === true);
    ana.room.send("action", { type: "action", ref: 3, action: { type: "START_GAME" } });
    await esperar(() => ana.v.estado?.status !== "LOBBY");
    const tokenAna = ana.v.token as string;
    const turno = ana.v.estado?.turn;

    // Pausa: la sala sale de memoria (lo que hace `alEliminar` a los 30 min), la fila se queda.
    await ana.room.leave();
    await beto.room.leave();
    const viva = salasVivas.get(codigo);
    expect(viva).toBeDefined();
    await viva?.disconnect();
    expect(salasVivas.has(codigo)).toBe(false);

    // Dos consultas a la vez recrean UNA sola sala.
    const [r1, r2] = await Promise.all([
      fetch(`${base}/api/salas/${codigo}`).then((r) => r.json()),
      fetch(`${base}/api/salas/${codigo}`).then((r) => r.json()),
    ]);
    const a = r1 as { fase: string; roomId: string; jugadores: number };
    expect(a).toMatchObject({ fase: "en-curso", jugadores: 2 });
    expect((r2 as { roomId: string }).roomId).toBe(a.roomId);
    expect(salasVivas.has(codigo)).toBe(true);

    // Con su token Ana vuelve a su asiento y a la misma partida.
    const room = await new Client(`ws://127.0.0.1:${s.puerto}`).joinById(a.roomId, {
      nombre: "Ana",
      token: tokenAna,
    });
    salas.push(room);
    let estado: PublicGameState | null = null;
    room.onMessage("sync", (m: MensajeServidor) => {
      if (m.type === "sync") estado = m.state;
    });
    await esperar(() => estado !== null);
    expect((estado as unknown as PublicGameState).status).not.toBe("LOBBY");
    expect((estado as unknown as PublicGameState).turn).toBe(turno);
    expect((estado as unknown as PublicGameState).players["j1"]?.name).toBe("Ana");
  });
});
