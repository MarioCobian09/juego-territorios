// Estáticos del cliente compilado y cabeceras de seguridad (SPEC-ARQ-004 §1, CA-1 y CA-3).
// El mismo puerto sirve el cliente, la API y el WebSocket; no hay ninguna URL fija en el cliente.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import express, { type Express, type NextFunction, type Request, type Response } from "express";

/**
 * Política de contenido: todo del mismo origen. `connect-src 'self'` cubre la API y el WebSocket
 * (`ws(s)` del mismo host). Los estilos en línea los usa React (`style=`) y el SVG de los mapas.
 */
export const CABECERA_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** Cabeceras de seguridad para todas las respuestas (API incluida). */
export function cabecerasDeSeguridad(_req: Request, res: Response, next: NextFunction): void {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Content-Security-Policy": CABECERA_CSP,
  });
  next();
}

const UN_ANIO = 31_536_000;

function escaparAtributo(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Pone `PUBLIC_URL` en el `index.html` como `<meta name="public-url">`; el cliente la usa para el
 * enlace de invitación (si falta, usa `location.origin`).
 */
export function inyectarUrlPublica(html: string, publicUrl: string | undefined): string {
  if (!publicUrl) return html;
  const meta = `<meta name="public-url" content="${escaparAtributo(publicUrl)}" />`;
  return html.includes("</head>") ? html.replace("</head>", () => `  ${meta}\n  </head>`) : html;
}

/** Prefijos que no son del cliente: la API y las rutas HTTP de Colyseus. */
const PREFIJOS_DEL_SERVIDOR = ["/api", "/matchmake", "/__healthcheck"];

function esDelServidor(ruta: string): boolean {
  return PREFIJOS_DEL_SERVIDOR.some((p) => ruta === p || ruta.startsWith(`${p}/`));
}

/**
 * Sirve `carpeta` (el `dist/` del cliente). Los archivos de `assets/` llevan hash en el nombre:
 * caché de un año. `index.html` va con `no-cache`. Una ruta desconocida sin extensión que no es del
 * servidor devuelve `index.html` (para `?sala=…` y rutas del cliente); una con extensión da 404.
 */
export function montarEstaticos(
  app: Express,
  carpeta: string,
  opciones: { publicUrl?: string | undefined } = {},
): void {
  const archivoIndex = join(carpeta, "index.html");
  if (!existsSync(archivoIndex)) {
    throw new Error(`No hay cliente compilado en ${carpeta}. Ejecuta antes «corepack pnpm build».`);
  }
  const indice = inyectarUrlPublica(readFileSync(archivoIndex, "utf8"), opciones.publicUrl);
  const enviarIndice = (_req: Request, res: Response): void => {
    res.set("Cache-Control", "no-cache");
    res.type("html").send(indice);
  };

  app.get(["/", "/index.html"], enviarIndice);
  app.use(
    express.static(carpeta, {
      index: false,
      fallthrough: true,
      setHeaders(res, ruta) {
        const enAssets = /[\\/]assets[\\/]/.test(ruta);
        res.set("Cache-Control", enAssets ? `public, max-age=${UN_ANIO}, immutable` : "no-cache");
      },
    }),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (esDelServidor(req.path)) return next();
    if (/\.[^/]+$/.test(req.path)) {
      res.status(404).type("text").send("No encontrado");
      return;
    }
    enviarIndice(req, res);
  });
}
