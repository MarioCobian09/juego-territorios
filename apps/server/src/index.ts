// Punto de entrada: `corepack pnpm dev:server` (desarrollo) o `corepack pnpm --filter @territorios/server start`.
import { leerConfig } from "./config";
import { iniciarServidor } from "./servidor";

const config = leerConfig();
const servidor = await iniciarServidor({
  puerto: config.puerto,
  maxSalas: config.maxSalas,
  reconnectSeconds: config.reconnectSeconds,
  senales: true,
});
console.log(`Servidor de Territorios escuchando en el puerto ${servidor.puerto}`);
