// Configuración del servidor desde variables de entorno (SPEC-ARQ-004 §3, plan de la Fase 2).

export interface ConfigServidor {
  /** Puerto HTTP/WebSocket (un solo puerto). */
  puerto: number;
  /** Salas activas como máximo. */
  maxSalas: number;
  /** Segundos que un jugador desconectado conserva su asiento antes de pasar a `away`. */
  reconnectSeconds: number;
  /** Carpeta de datos (base SQLite). */
  dataDir: string;
  /** Base de datos (`file:./data/dev.sqlite` o `:memory:`); `DATABASE_URL`. */
  databaseUrl: string;
  /** URL pública para los enlaces de invitación, si se da. */
  publicUrl: string | undefined;
  /**
   * Saltos de proxy de confianza (`TRUST_PROXY`, 0 a 10). 0 (por defecto): se ignora
   * `X-Forwarded-For`. Con 1 se confía en un proxy delante (el túnel de Cloudflare); más de uno
   * solo si de verdad hay una cadena de proxies propios.
   */
  trustProxy: number;
}

function entero(
  env: Record<string, string | undefined>,
  nombre: string,
  porDefecto: number,
  min: number,
  max: number,
): number {
  const crudo = env[nombre];
  if (crudo === undefined || crudo.trim() === "") return porDefecto;
  const n = Number(crudo);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new RangeError(`${nombre} debe ser un entero entre ${min} y ${max} (recibido: ${crudo})`);
  }
  return n;
}

/** Lee la configuración. Lanza `RangeError` con un mensaje claro si un valor no es válido. */
export function leerConfig(env: Record<string, string | undefined> = process.env): ConfigServidor {
  const publicUrl = env["PUBLIC_URL"]?.trim();
  const dataDir = env["DATA_DIR"]?.trim() || "./data";
  return {
    puerto: entero(env, "PORT", 2567, 0, 65535),
    maxSalas: entero(env, "MAX_SALAS", 50, 1, 10_000),
    reconnectSeconds: entero(env, "RECONNECT_SECONDS", 120, 1, 86_400),
    dataDir,
    databaseUrl: env["DATABASE_URL"]?.trim() || `file:${dataDir}/dev.sqlite`,
    publicUrl: publicUrl ? publicUrl : undefined,
    trustProxy: entero(env, "TRUST_PROXY", 0, 0, 10),
  };
}
