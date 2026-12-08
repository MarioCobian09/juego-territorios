// Dirección del servidor (plan de la Fase 2, D17; SPEC-ARQ-004 CA-3).

/** Puerto del servidor en desarrollo (el cliente corre en 5173). */
export const PUERTO_SERVIDOR_DEV = 2567;

/** Lo que se lee de `import.meta.env`. */
export interface EntornoUrl {
  VITE_SERVIDOR?: string;
  DEV?: boolean;
}

/** Lo que se lee de `location`. */
export interface UbicacionUrl {
  protocol: string;
  hostname: string;
  origin: string;
}

/**
 * Origen del servidor, sin barra final: `VITE_SERVIDOR` si existe; en desarrollo sin ella, el mismo
 * `hostname` de la página con el puerto 2567 (también sirve desde un celular en la red local); en
 * producción, el mismo origen (el servidor sirve el cliente).
 */
export function urlServidor(env: EntornoUrl, loc: UbicacionUrl): string {
  const fijada = env.VITE_SERVIDOR?.trim();
  if (fijada) return fijada.replace(/\/+$/, "");
  if (env.DEV) return `${loc.protocol}//${loc.hostname}:${PUERTO_SERVIDOR_DEV}`;
  return loc.origin;
}

/** La dirección del servidor para la página actual. */
export function urlServidorActual(): string {
  return urlServidor(import.meta.env, window.location);
}
