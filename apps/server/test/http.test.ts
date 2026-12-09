import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { crearApp, type GestorSalas } from "../src/http/app";
import type { ResumenSala } from "../src/rooms/tipos";

/** Gestor falso en memoria. */
function gestorFalso(maximo = 3) {
  const salas = new Map<string, ResumenSala & { roomId: string }>();
  let n = 0;
  const g: GestorSalas & { salas: typeof salas; falla: boolean } = {
    maximo,
    salas,
    falla: false,
    total: () => salas.size,
    async crear() {
      if (g.falla) throw new Error("secreto interno: /etc/passwd");
      const codigo = `ABCD2${"23456789"[n++]}`;
      salas.set(codigo, {
        roomId: `rid-${n}`,
        fase: "lobby",
        jugadores: 0,
        maxPlayers: 6,
        admiteEspectadores: true,
      });
      return { codigo };
    },
    consultar: (c) => salas.get(c) ?? null,
  };
  return g;
}

let servidor: Server | undefined;
afterEach(async () => {
  await new Promise<void>((ok) => (servidor ? servidor.close(() => ok()) : ok()));
  servidor = undefined;
});

async function arrancar(g: GestorSalas): Promise<string> {
  const app = crearApp(g);
  await new Promise<void>((ok) => {
    servidor = app.listen(0, "127.0.0.1", () => ok());
  });
  return `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}`;
}

describe("API HTTP", () => {
  it("POST /api/salas crea una sala y devuelve solo { codigo }", async () => {
    const g = gestorFalso();
    const base = await arrancar(g);
    const r = await fetch(`${base}/api/salas`, { method: "POST" });
    expect(r.status).toBe(201);
    const cuerpo = (await r.json()) as { codigo: string };
    expect(Object.keys(cuerpo)).toEqual(["codigo"]);
    expect(g.salas.has(cuerpo.codigo)).toBe(true);
  });

  it("GET /api/salas/:codigo devuelve roomId, fase, jugadores, maxPlayers y admiteEspectadores", async () => {
    const g = gestorFalso();
    const base = await arrancar(g);
    const { codigo } = (await (await fetch(`${base}/api/salas`, { method: "POST" })).json()) as {
      codigo: string;
    };
    const r = await fetch(`${base}/api/salas/${codigo}`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({
      roomId: "rid-1",
      fase: "lobby",
      jugadores: 0,
      maxPlayers: 6,
      admiteEspectadores: true,
    });
  });

  it("el código no distingue mayúsculas de minúsculas", async () => {
    const g = gestorFalso();
    const base = await arrancar(g);
    const { codigo } = (await (await fetch(`${base}/api/salas`, { method: "POST" })).json()) as {
      codigo: string;
    };
    const r = await fetch(`${base}/api/salas/${String(codigo).toLowerCase()}`);
    expect(r.status).toBe(200);
  });

  it("SPEC-ARQ-001: GET /api/salas/ZZZZZZ → 404 sin revelar nada más", async () => {
    const base = await arrancar(gestorFalso());
    const r = await fetch(`${base}/api/salas/ZZZZZZ`);
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: "Sala no encontrada" });
  });

  it("un código con mal formato da el mismo 404 que uno inexistente", async () => {
    const base = await arrancar(gestorFalso());
    const a = await fetch(`${base}/api/salas/ZZZZZZ`);
    for (const malo of [
      "",
      "abc",
      "ABC12",
      "ABCDEFGH",
      "OOOOOO",
      "%00%00%00",
      "..%2F..%2Fx",
      "ZZZZZZ%20",
    ]) {
      const r = await fetch(`${base}/api/salas/${malo}`);
      expect([404]).toContain(r.status);
      if (malo !== "") expect(await r.text()).toBe(JSON.stringify(await a.clone().json()));
    }
  });

  it("al llegar a MAX_SALAS, POST responde 503 y no crea otra", async () => {
    const g = gestorFalso(2);
    const base = await arrancar(g);
    expect((await fetch(`${base}/api/salas`, { method: "POST" })).status).toBe(201);
    expect((await fetch(`${base}/api/salas`, { method: "POST" })).status).toBe(201);
    const r = await fetch(`${base}/api/salas`, { method: "POST" });
    expect(r.status).toBe(503);
    expect(g.salas.size).toBe(2);
  });

  it("un fallo al crear responde 500 genérico, sin filtrar el detalle", async () => {
    const g = gestorFalso();
    g.falla = true;
    const base = await arrancar(g);
    const r = await fetch(`${base}/api/salas`, { method: "POST" });
    expect(r.status).toBe(500);
    const texto = await r.text();
    expect(texto).not.toContain("passwd");
    expect(texto).not.toContain("secreto");
  });

  it("rutas y métodos desconocidos de la API dan 404 y no exponen la tecnología", async () => {
    const base = await arrancar(gestorFalso());
    const r = await fetch(`${base}/api/otra`);
    expect(r.status).toBe(404);
    expect(r.headers.get("x-powered-by")).toBeNull();
    expect((await fetch(`${base}/api/salas`)).status).toBe(404); // GET sin código
    expect((await fetch(`${base}/api/salas/ABC234`, { method: "DELETE" })).status).toBe(404);
  });
});
