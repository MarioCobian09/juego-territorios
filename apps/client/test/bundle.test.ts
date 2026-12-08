// @vitest-environment node
// SPEC-ARQ-004 CA-3: el cliente compilado no lleva ninguna URL fija. Se compila a una carpeta
// temporal (sin tocar `dist/`) y se busca `localhost` y `2567` en todos los archivos.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterAll, describe, expect, it } from "vitest";

const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const salida = mkdtempSync(join(tmpdir(), "territorios-bundle-"));

afterAll(() => {
  rmSync(salida, { recursive: true, force: true });
});

/**
 * Cadenas del SDK de Colyseus (`@colyseus/sdk`), de terceros, que no son una URL fija del juego:
 * - el punto de conexión por defecto de `new Client()` sin argumentos; el juego siempre pasa la URL
 *   explícita (`urlServidorActual`), así que nunca se usa;
 * - el respaldo del nombre de host al derivar el punto de conexión si `window.location.hostname`
 *   está vacío (no ocurre en un navegador real).
 * Se quitan solo estas formas exactas; cualquier otra aparición hace fallar la prueba.
 */
const CADENAS_DEL_SDK = ["ws://127.0.0.1:2567", "window?.location?.hostname||`localhost`"];

function sinCadenasDelSdk(texto: string): string {
  return CADENAS_DEL_SDK.reduce((t, c) => t.split(c).join(""), texto);
}

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const ruta = join(dir, n);
    return statSync(ruta).isDirectory() ? archivos(ruta) : [ruta];
  });
}

describe("SPEC-ARQ-004 CA-3: sin URLs fijas en el bundle", () => {
  it("el cliente compilado no contiene «localhost» ni el puerto 2567", async () => {
    // Vitest fija NODE_ENV=test; la compilación de producción (la de `corepack pnpm build`) no.
    const antes = process.env["NODE_ENV"];
    process.env["NODE_ENV"] = "production";
    try {
      await build({
        root: RAIZ,
        mode: "production",
        logLevel: "silent",
        build: { outDir: salida, emptyOutDir: true },
      });
    } finally {
      if (antes === undefined) delete process.env["NODE_ENV"];
      else process.env["NODE_ENV"] = antes;
    }
    const lista = archivos(salida).filter((f) => /\.(js|css|html|map)$/.test(f));
    expect(lista.length).toBeGreaterThan(1);
    for (const f of lista) {
      const texto = sinCadenasDelSdk(readFileSync(f, "utf8"));
      expect(texto, f).not.toMatch(/localhost/i);
      expect(texto, f).not.toContain("2567");
    }
  }, 120_000);
});
