// Servidor estático mínimo para previsualizar los mapas generados.
// Uso: node tools/mapas/servir.mjs  →  http://localhost:5180/  (vista previa animada)
// Sirve primero tools/mapas/vista/ (la página) y luego assets/mapas/ (SVG y datos generados).
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const roots = [path.resolve(here, "vista"), path.resolve(here, "../../assets/mapas")];
const types = { ".svg": "image/svg+xml", ".html": "text/html; charset=utf-8", ".json": "application/json", ".png": "image/png", ".js": "text/javascript", ".css": "text/css" };
const PORT = Number(process.env.PORT) || 5180;

http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "vista-previa.html";
  for (const root of roots) {
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) continue;
    res.writeHead(200, { "Content-Type": types[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    return fs.createReadStream(file).pipe(res);
  }
  res.writeHead(404); res.end("No encontrado");
}).listen(PORT, () => console.log(`Vista previa en http://localhost:${PORT}/`));
