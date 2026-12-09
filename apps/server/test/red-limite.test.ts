// Límite de salas con un servidor real (en su propio archivo: el matchmaker de Colyseus es global).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { iniciarServidor, type ServidorEnMarcha } from "../src/servidor";

let servidor: ServidorEnMarcha;

beforeAll(async () => {
  servidor = await iniciarServidor({ puerto: 0, maxSalas: 2 });
});

afterAll(async () => {
  await servidor.cerrar();
});

describe("límite de salas", () => {
  it("peticiones simultáneas no superan MAX_SALAS ni repiten código", async () => {
    const url = `http://127.0.0.1:${servidor.puerto}/api/salas`;
    const rs = await Promise.all([1, 2, 3, 4].map(() => fetch(url, { method: "POST" })));
    expect(rs.map((r) => r.status).sort()).toEqual([201, 201, 503, 503]);
    const codigos = (await Promise.all(
      rs.filter((r) => r.status === 201).map((r) => r.json()),
    )) as { codigo: string }[];
    expect(new Set(codigos.map((c) => c.codigo)).size).toBe(2);
  });

  it("al llegar a MAX_SALAS, POST /api/salas responde 503 y no crea otra", async () => {
    const url = `http://127.0.0.1:${servidor.puerto}/api/salas`;
    expect((await fetch(url, { method: "POST" })).status).toBe(503);
  });
});
