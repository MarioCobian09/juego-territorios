// Punto de entrada. Desde la raíz: `corepack pnpm start` (sirve el cliente compilado y el WebSocket
// en un solo puerto), `corepack pnpm start:tunel` (igual, detrás de `cloudflared`) o
// `corepack pnpm dev` (servidor con recarga + Vite).
//   --tunel        confía en 1 salto de proxy (`TRUST_PROXY=1`) y escucha solo en 127.0.0.1 (`HOST`),
//                  salvo que esas variables digan otra cosa: cloudflared conecta desde la propia PC.
//   --sin-cliente  solo API y WebSocket (lo usa `dev`: el cliente lo sirve Vite en 5173).
import { fileURLToPath } from "node:url";
import { entornoDeArranque, leerConfig } from "./config";
import { iniciarServidor } from "./servidor";

const args = new Set(process.argv.slice(2));
const tunel = args.has("--tunel");
const sinCliente = args.has("--sin-cliente");

const config = leerConfig(entornoDeArranque(process.env, tunel));
// `CLIENTE_DIST`: otra compilación del cliente (la usan las pruebas, para no tocar `dist`).
const carpetaCliente =
  process.env["CLIENTE_DIST"] ?? fileURLToPath(new URL("../../client/dist", import.meta.url));

try {
  const servidor = await iniciarServidor({
    puerto: config.puerto,
    maxSalas: config.maxSalas,
    reconnectSeconds: config.reconnectSeconds,
    base: config.databaseUrl,
    trustProxy: config.trustProxy,
    ...(config.host ? { host: config.host } : {}),
    ...(config.publicUrl ? { publicUrl: config.publicUrl } : {}),
    ...(sinCliente ? {} : { carpetaCliente }),
    senales: true,
  });
  console.log(
    `Servidor de Territorios escuchando en http://localhost:${servidor.puerto}` +
      (sinCliente ? " (solo API y WebSocket)" : "") +
      (config.trustProxy > 0 ? ` (proxy de confianza: ${config.trustProxy})` : ""),
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
