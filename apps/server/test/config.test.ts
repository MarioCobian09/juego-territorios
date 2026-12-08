import { describe, expect, it } from "vitest";
import { leerConfig } from "../src/config";

describe("leerConfig", () => {
  it("valores por defecto", () => {
    expect(leerConfig({})).toEqual({
      puerto: 2567,
      maxSalas: 50,
      reconnectSeconds: 120,
      dataDir: "./data",
      databaseUrl: "file:./data/dev.sqlite",
      publicUrl: undefined,
      trustProxy: 0,
    });
  });

  it("lee las variables de entorno", () => {
    const c = leerConfig({
      PORT: "8080",
      MAX_SALAS: "5",
      RECONNECT_SECONDS: "30",
      DATA_DIR: "/datos",
      DATABASE_URL: "file:/otra/base.sqlite",
      PUBLIC_URL: "https://juego.ejemplo.com",
      TRUST_PROXY: "1",
    });
    expect(c).toEqual({
      puerto: 8080,
      maxSalas: 5,
      reconnectSeconds: 30,
      dataDir: "/datos",
      databaseUrl: "file:/otra/base.sqlite",
      publicUrl: "https://juego.ejemplo.com",
      trustProxy: 1,
    });
  });

  it("sin DATABASE_URL la base va dentro de DATA_DIR", () => {
    expect(leerConfig({ DATA_DIR: "/datos" }).databaseUrl).toBe("file:/datos/dev.sqlite");
  });

  it("rechaza valores inválidos con un mensaje claro", () => {
    expect(() => leerConfig({ PORT: "abc" })).toThrow(/PORT/);
    expect(() => leerConfig({ PORT: "70000" })).toThrow(/PORT/);
    expect(() => leerConfig({ MAX_SALAS: "0" })).toThrow(/MAX_SALAS/);
    expect(() => leerConfig({ RECONNECT_SECONDS: "1.5" })).toThrow(/RECONNECT_SECONDS/);
  });

  it("variables vacías cuentan como no definidas", () => {
    expect(leerConfig({ PORT: "", PUBLIC_URL: "  " }).puerto).toBe(2567);
  });
});
