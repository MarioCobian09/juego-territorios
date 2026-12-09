// `trust proxy` y el límite de altas por IP (Fase 2, Tarea 9; arrastre de la revisión de la Tarea 4).
// Un servidor real en un puerto efímero; el «proxy» es la propia prueba, que manda `X-Forwarded-For`.
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { crearApp, type GestorSalas } from "../src/http/app";

const gestor: GestorSalas = {
  maximo: 1000,
  total: () => 0,
  crear: () => Promise.resolve({ codigo: "ABC234" }),
  consultar: () => null,
};

let servidor: Server | undefined;
afterEach(async () => {
  await new Promise<void>((ok) => (servidor ? servidor.close(() => ok()) : ok()));
  servidor = undefined;
});

async function arrancar(trustProxy?: number): Promise<string> {
  const app = crearApp(gestor, {
    limiteCreacion: { maximo: 2, ventanaMs: 600_000 },
    ...(trustProxy === undefined ? {} : { trustProxy }),
  });
  await new Promise<void>((ok) => {
    servidor = app.listen(0, "127.0.0.1", () => ok());
  });
  return `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}`;
}

async function crear(base: string, xff?: string): Promise<number> {
  const r = await fetch(`${base}/api/salas`, {
    method: "POST",
    ...(xff ? { headers: { "X-Forwarded-For": xff } } : {}),
  });
  return r.status;
}

describe("trust proxy y el límite de POST /api/salas por IP", () => {
  it("con 1 salto de confianza el límite cuenta por la IP real de X-Forwarded-For", async () => {
    const base = await arrancar(1);
    expect(await crear(base, "203.0.113.5")).toBe(201);
    expect(await crear(base, "203.0.113.5")).toBe(201);
    expect(await crear(base, "203.0.113.5")).toBe(429); // la misma IP real: tope
    // Otra IP real detrás del mismo proxy tiene su propio cupo.
    expect(await crear(base, "198.51.100.7")).toBe(201);
  });

  it("con 1 salto, una IP falsa a la izquierda no sirve para esquivar el límite", async () => {
    // El proxy (túnel) añade la IP real a la derecha; lo que el cliente escribió queda a la izquierda.
    const base = await arrancar(1);
    expect(await crear(base, "1.1.1.1, 203.0.113.5")).toBe(201);
    expect(await crear(base, "2.2.2.2, 203.0.113.5")).toBe(201);
    expect(await crear(base, "3.3.3.3, 203.0.113.5")).toBe(429);
  });

  it("sin proxy de confianza (por defecto) X-Forwarded-For se ignora y cuenta la IP del socket", async () => {
    const base = await arrancar();
    expect(await crear(base, "10.0.0.1")).toBe(201);
    expect(await crear(base, "10.0.0.2")).toBe(201);
    expect(await crear(base, "10.0.0.3")).toBe(429); // cambiar el encabezado no da cupo nuevo
    expect(await crear(base)).toBe(429);
  });

  it("con trustProxy 0 explícito pasa lo mismo", async () => {
    const base = await arrancar(0);
    expect(await crear(base, "10.0.0.1")).toBe(201);
    expect(await crear(base, "10.0.0.2")).toBe(201);
    expect(await crear(base, "10.0.0.3")).toBe(429);
  });
});
