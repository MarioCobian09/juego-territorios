// Límite por IP del emparejamiento de Colyseus (`POST /matchmake/...`, I3). Colyseus atiende esas
// rutas con su propio enrutador ANTES que Express, así que el límite no puede ir en `crearApp`:
// se envuelven los escuchas de `request` del servidor HTTP para consultarlo primero.
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import { relojReal, type Reloj } from "../rooms/reloj";
import { LIMITE_CONSULTA, limitePorIp, type OpcionesLimiteHttp } from "./limiteHttp";

/**
 * IP del cliente igual que `trust proxy` de Express: con `trustProxy` N se salta los N últimos
 * saltos de `X-Forwarded-For` (el valor que añadió el proxy de confianza); con 0 se usa el socket.
 */
export function ipDeSolicitud(req: IncomingMessage, trustProxy: number): string {
  if (trustProxy > 0) {
    const cabecera = req.headers["x-forwarded-for"];
    const texto = Array.isArray(cabecera) ? cabecera.join(",") : cabecera;
    const partes = (texto ?? "")
      .split(",")
      .map((p) => p.trim())
      .filter((p) => p !== "");
    const ip = partes[Math.max(0, partes.length - trustProxy)];
    if (ip) return ip;
  }
  return req.socket.remoteAddress ?? "desconocida";
}

/**
 * Hace que cada `POST /matchmake/...` pase antes por el límite; pasado el tope responde 429. Debe
 * llamarse después de que Colyseus haya instalado sus escuchas (tras `listen`).
 */
export function limitarMatchmake(
  server: Server,
  o: { trustProxy: number; reloj?: Reloj; limite?: OpcionesLimiteHttp },
): void {
  const limite = limitePorIp(o.reloj ?? relojReal, o.limite ?? LIMITE_CONSULTA);
  const originales = server.listeners("request") as ((
    req: IncomingMessage,
    res: ServerResponse,
  ) => void)[];
  server.removeAllListeners("request");
  server.on("request", (req: IncomingMessage, res: ServerResponse) => {
    if (req.method === "POST" && (req.url ?? "").startsWith("/matchmake/")) {
      const espera = limite.intentar(ipDeSolicitud(req, o.trustProxy));
      if (espera !== null) {
        res.writeHead(429, {
          "Content-Type": "application/json",
          "Retry-After": String(Math.ceil(espera / 1000)),
          // Mismas cabeceras de CORS que Colyseus: el cliente debe poder leer el rechazo.
          "Access-Control-Allow-Origin": "*",
        });
        res.end(JSON.stringify({ error: "Demasiadas consultas desde tu red. Espera un poco." }));
        return;
      }
    }
    for (const f of originales) f.call(server, req, res);
  });
}
