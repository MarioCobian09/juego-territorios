import { beforeEach, describe, expect, it } from "vitest";
import {
  codigoDeUrl,
  enlaceDeSala,
  urlPublicaConfigurada,
  esCodigoValido,
  fijarSalaEnUrl,
  guardarApodo,
  leerApodo,
  normalizarCodigo,
} from "../../src/net/enlace";

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

describe("código de sala", () => {
  it("normaliza: mayúsculas, sin espacios ni guiones, tope de 6", () => {
    expect(normalizarCodigo("abc234")).toBe("ABC234");
    expect(normalizarCodigo(" abc 234 ")).toBe("ABC234");
    expect(normalizarCodigo("abc-234")).toBe("ABC234");
    expect(normalizarCodigo("ABC234XYZ")).toBe("ABC234");
  });

  it("al pegar un enlace completo se queda con el código", () => {
    expect(normalizarCodigo("https://juego.example/?sala=abc234")).toBe("ABC234");
    expect(normalizarCodigo("https://juego.example/?x=1&sala=K7M9PQ&y=2")).toBe("K7M9PQ");
  });

  it("acepta exactamente 6 símbolos del alfabeto sin ambiguos", () => {
    expect(esCodigoValido("ABC234")).toBe(true);
    expect(esCodigoValido("K7M9PQ")).toBe(true);
    expect(esCodigoValido("ABC23")).toBe(false);
    expect(esCodigoValido("ABC2345")).toBe(false);
    expect(esCodigoValido("ABC231")).toBe(false); // el 1 es ambiguo
    expect(esCodigoValido("ABC230")).toBe(false); // el 0 también
    expect(esCodigoValido("ABCI23")).toBe(false); // I, L y O también
    expect(esCodigoValido("abc234")).toBe(false); // sin normalizar no vale
    expect(esCodigoValido("")).toBe(false);
  });

  it("lee ?sala= de la dirección (en minúsculas también) y descarta lo mal formado", () => {
    expect(codigoDeUrl("?sala=ABC234")).toBe("ABC234");
    expect(codigoDeUrl("?sala=abc234")).toBe("ABC234");
    expect(codigoDeUrl("?otro=1&sala=ABC234")).toBe("ABC234");
    expect(codigoDeUrl("?sala=ABC")).toBeNull();
    expect(codigoDeUrl("?sala=")).toBeNull();
    expect(codigoDeUrl("")).toBeNull();
  });

  it("el enlace de invitación es la dirección de la aplicación con ?sala=", () => {
    expect(enlaceDeSala("ABC234", { origin: "https://juego.example", pathname: "/" })).toBe(
      "https://juego.example/?sala=ABC234",
    );
    expect(enlaceDeSala("ABC234", { origin: "http://192.168.1.5:5173", pathname: "/x/" })).toBe(
      "http://192.168.1.5:5173/x/?sala=ABC234",
    );
  });

  it("PUBLIC_URL (meta inyectada por el servidor) manda sobre location.origin; sin ella o mal formada, no", () => {
    const meta = (c: string | null) => ({
      querySelector: () => (c === null ? null : { getAttribute: () => c }),
    });
    expect(urlPublicaConfigurada(meta("https://juego.ejemplo.com/") as never)).toBe(
      "https://juego.ejemplo.com",
    );
    expect(urlPublicaConfigurada(meta(null) as never)).toBeNull();
    expect(urlPublicaConfigurada(meta("javascript:alert(1)") as never)).toBeNull();
    expect(urlPublicaConfigurada(meta("  ") as never)).toBeNull();
    const loc = { origin: "http://localhost:2567", pathname: "/" };
    expect(enlaceDeSala("ABC234", loc, "https://juego.ejemplo.com")).toBe(
      "https://juego.ejemplo.com/?sala=ABC234",
    );
    expect(enlaceDeSala("ABC234", loc, null)).toBe("http://localhost:2567/?sala=ABC234");
  });

  it("fija y quita ?sala= de la dirección sin recargar ni tocar otros parámetros", () => {
    window.history.replaceState(null, "", "/?auto=1");
    fijarSalaEnUrl("ABC234");
    expect(window.location.search).toBe("?auto=1&sala=ABC234");
    fijarSalaEnUrl("K7M9PQ");
    expect(window.location.search).toBe("?auto=1&sala=K7M9PQ");
    fijarSalaEnUrl(null);
    expect(window.location.search).toBe("?auto=1");
    fijarSalaEnUrl(null);
    expect(window.location.search).toBe("?auto=1");
  });
});

describe("apodo", () => {
  it("se recuerda en localStorage", () => {
    expect(leerApodo()).toBe("");
    guardarApodo("Ana");
    expect(leerApodo()).toBe("Ana");
    expect(localStorage.getItem("territorios:apodo")).toBe("Ana");
  });
});
