// Estáticos del cliente y cabeceras de seguridad (Fase 2, Tarea 9; SPEC-ARQ-004 CA-1).
// Se sirve una carpeta temporal que imita a `apps/client/dist` (índice + un archivo con hash).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { crearApp, type GestorSalas } from "../src/http/app";
import { inyectarUrlPublica } from "../src/http/estaticos";

const INDICE = `<!doctype html><html><head><title>Territorios</title></head><body><div id="raiz"></div></body></html>`;
const gestor: GestorSalas = {
  maximo: 3,
  total: () => 0,
  crear: () => Promise.reject(new Error("no se usa")),
  consultar: () => null,
};

let carpeta: string;
beforeAll(() => {
  carpeta = mkdtempSync(join(tmpdir(), "territorios-dist-"));
  mkdirSync(join(carpeta, "assets"));
  writeFileSync(join(carpeta, "index.html"), INDICE);
  writeFileSync(join(carpeta, "assets", "index-AbC123.js"), "console.log('hola');");
  writeFileSync(join(carpeta, "favicon.svg"), "<svg xmlns='http://www.w3.org/2000/svg'/>");
});
afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

let servidor: Server | undefined;
afterEach(async () => {
  await new Promise<void>((ok) => (servidor ? servidor.close(() => ok()) : ok()));
  servidor = undefined;
});

async function arrancar(publicUrl?: string): Promise<string> {
  const app = crearApp(gestor, { carpetaCliente: carpeta, ...(publicUrl ? { publicUrl } : {}) });
  await new Promise<void>((ok) => {
    servidor = app.listen(0, "127.0.0.1", () => ok());
  });
  return `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}`;
}

describe("estáticos del cliente", () => {
  it("GET / devuelve el index.html compilado, sin caché", async () => {
    const base = await arrancar();
    const r = await fetch(`${base}/`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/text\/html/);
    expect(r.headers.get("cache-control")).toBe("no-cache");
    expect(await r.text()).toBe(INDICE);
  });

  it("una ruta desconocida (y `?sala=`) devuelve también el index.html", async () => {
    const base = await arrancar();
    for (const ruta of ["/sala-inexistente", "/?sala=ABC234", "/a/b/c"]) {
      const r = await fetch(`${base}${ruta}`);
      expect(r.status, ruta).toBe(200);
      expect(await r.text(), ruta).toBe(INDICE);
    }
  });

  it("GET /api/salas/ABCDEF es un 404 JSON, no el index.html", async () => {
    const base = await arrancar();
    const r = await fetch(`${base}/api/salas/ABCDEF`);
    expect(r.status).toBe(404);
    expect(r.headers.get("content-type")).toMatch(/application\/json/);
    expect(await r.json()).toEqual({ error: "Sala no encontrada" });
    const otra = await fetch(`${base}/api/otra-cosa`);
    expect(otra.status).toBe(404);
    expect(await otra.json()).toEqual({ error: "No encontrado" });
  });

  it("los archivos con hash llevan caché larga e immutable; un archivo que no existe da 404", async () => {
    const base = await arrancar();
    const r = await fetch(`${base}/assets/index-AbC123.js`);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
    expect((await fetch(`${base}/assets/no-existe-1.js`)).status).toBe(404);
    expect((await fetch(`${base}/favicon.ico`)).status).toBe(404);
    // Un archivo fuera de assets/ no se cachea por años.
    expect((await fetch(`${base}/favicon.svg`)).headers.get("cache-control")).toBe("no-cache");
  });

  it("las cabeceras de seguridad están en el HTML y en la API", async () => {
    const base = await arrancar();
    for (const ruta of ["/", "/assets/index-AbC123.js", "/api/salas/ABCDEF"]) {
      const h = (await fetch(`${base}${ruta}`)).headers;
      expect(h.get("x-content-type-options"), ruta).toBe("nosniff");
      expect(h.get("referrer-policy"), ruta).toBe("no-referrer");
      const csp = h.get("content-security-policy") ?? "";
      expect(csp, ruta).toContain("connect-src 'self'");
      expect(csp, ruta).toContain("frame-ancestors 'none'");
      expect(csp, ruta).toContain("default-src 'self'");
    }
  });

  it("PUBLIC_URL se inyecta como <meta> (escapada) en el index.html", async () => {
    const base = await arrancar('https://juego.ejemplo.com/"><script>x</script>');
    const html = await (await fetch(`${base}/`)).text();
    expect(html).toContain(
      '<meta name="public-url" content="https://juego.ejemplo.com/&quot;&gt;&lt;script&gt;x&lt;/script&gt;" />',
    );
    expect(html).not.toContain("<script>x</script>");
    expect(inyectarUrlPublica(INDICE, undefined)).toBe(INDICE);
  });

  it("sin cliente compilado el arranque falla con un mensaje claro", () => {
    expect(() => crearApp(gestor, { carpetaCliente: join(carpeta, "no-existe") })).toThrow(
      /corepack pnpm build/,
    );
  });
});
