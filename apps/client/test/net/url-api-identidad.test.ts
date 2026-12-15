import { beforeEach, describe, expect, it, vi } from "vitest";
import { consultarSala, crearSala, ErrorApi } from "../../src/net/api";
import {
  asientosGuardados,
  borrarAsiento,
  claveAsiento,
  guardarAsiento,
  leerAsiento,
} from "../../src/net/identidad";
import { urlServidor } from "../../src/net/url";

const LOC = { protocol: "http:", hostname: "192.168.1.20", origin: "http://192.168.1.20:5173" };

describe("urlServidor (D17)", () => {
  it("VITE_SERVIDOR manda y pierde la barra final", () => {
    expect(urlServidor({ VITE_SERVIDOR: "https://juego.example/", PUERTO_DEV: 2567 }, LOC)).toBe(
      "https://juego.example",
    );
  });
  it("en desarrollo sin VITE_SERVIDOR: mismo hostname y puerto 2567", () => {
    expect(urlServidor({ PUERTO_DEV: 2567 }, LOC)).toBe("http://192.168.1.20:2567");
    expect(urlServidor({ PUERTO_DEV: 2567, VITE_SERVIDOR: "  " }, LOC)).toBe(
      "http://192.168.1.20:2567",
    );
  });
  it("en producción sin VITE_SERVIDOR: el mismo origen", () => {
    expect(urlServidor({}, { protocol: "https:", hostname: "a.b", origin: "https://a.b" })).toBe(
      "https://a.b",
    );
  });
});

describe("identidad del asiento", () => {
  beforeEach(() => localStorage.clear());

  it("guarda, lee y borra con la clave territorios:asiento:<codigo>", () => {
    expect(claveAsiento("ABC234")).toBe("territorios:asiento:ABC234");
    expect(leerAsiento("ABC234")).toBeNull();
    expect(guardarAsiento("ABC234", { token: "t0k3n", nombre: "Ana" })).toBe(true);
    expect(JSON.parse(localStorage.getItem("territorios:asiento:ABC234") as string)).toEqual({
      token: "t0k3n",
      nombre: "Ana",
    });
    expect(leerAsiento("ABC234")).toEqual({ token: "t0k3n", nombre: "Ana" });
    expect(leerAsiento("OTRA22")).toBeNull();
    borrarAsiento("ABC234");
    expect(leerAsiento("ABC234")).toBeNull();
  });

  it("lista los asientos guardados para poder volver a sus salas", () => {
    expect(asientosGuardados()).toEqual([]);
    guardarAsiento("ABC234", { token: "a", nombre: "Ana" });
    guardarAsiento("XYZ789", { token: "b", nombre: "Beto" });
    localStorage.setItem("otra-cosa", "x");
    localStorage.setItem(claveAsiento("MALO22"), "no json");
    expect(asientosGuardados().sort((p, q) => p.codigo.localeCompare(q.codigo))).toEqual([
      { codigo: "ABC234", nombre: "Ana" },
      { codigo: "XYZ789", nombre: "Beto" },
    ]);
  });

  it("un valor corrupto o con la forma equivocada es null", () => {
    for (const malo of ["no json", "[]", '{"token":3,"nombre":"x"}', '{"token":"","nombre":"x"}']) {
      localStorage.setItem(claveAsiento("ABC234"), malo);
      expect(leerAsiento("ABC234")).toBeNull();
    }
  });
});

const respuesta = (estado: number, cuerpo?: unknown, cabeceras: Record<string, string> = {}) =>
  new Response(cuerpo === undefined ? null : JSON.stringify(cuerpo), {
    status: estado,
    headers: cabeceras,
  });

describe("api", () => {
  it("crearSala: POST /api/salas → codigo", async () => {
    const f = vi.fn(async () => respuesta(201, { codigo: "ABC234" }));
    await expect(crearSala({ base: "http://s:1", fetch: f })).resolves.toEqual({
      codigo: "ABC234",
    });
    expect(f).toHaveBeenCalledWith("http://s:1/api/salas", { method: "POST" });
  });

  it("crearSala: 429 con Retry-After y 503 dan errores con texto en español", async () => {
    const e429 = await crearSala({
      base: "http://s",
      fetch: async () => respuesta(429, { error: "x" }, { "Retry-After": "42" }),
    }).catch((e: unknown) => e);
    expect(e429).toBeInstanceOf(ErrorApi);
    expect(e429).toMatchObject({
      tipo: "limite",
      estado: 429,
      message: "Has creado demasiadas salas. Inténtalo de nuevo en 42 s.",
    });
    const e503 = await crearSala({ base: "http://s", fetch: async () => respuesta(503, {}) }).catch(
      (e: unknown) => e,
    );
    expect(e503).toMatchObject({ tipo: "llena", estado: 503 });
  });

  it("un fallo de red se convierte en ErrorApi de tipo red", async () => {
    const e = await crearSala({
      base: "http://s",
      fetch: async () => {
        throw new TypeError("failed to fetch");
      },
    }).catch((x: unknown) => x);
    expect(e).toMatchObject({ tipo: "red", message: "No se pudo conectar con el servidor." });
  });

  it("consultarSala: normaliza el código, devuelve el resumen y null en 404", async () => {
    const resumen = {
      roomId: "r1",
      fase: "lobby",
      jugadores: 2,
      maxPlayers: 6,
      admiteEspectadores: true,
    };
    const f = vi.fn(async () => respuesta(200, resumen));
    await expect(consultarSala(" abc234 ", { base: "http://s", fetch: f })).resolves.toEqual(
      resumen,
    );
    expect(f).toHaveBeenCalledWith("http://s/api/salas/ABC234", { method: "GET" });
    await expect(
      consultarSala("ZZZZZZ", { base: "http://s", fetch: async () => respuesta(404, {}) }),
    ).resolves.toBeNull();
    await expect(
      consultarSala("ABC234", {
        base: "http://s",
        fetch: async () => respuesta(200, { roomId: 3 }),
      }),
    ).rejects.toMatchObject({ tipo: "respuesta" });
  });
});
