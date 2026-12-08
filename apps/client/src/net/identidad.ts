// Asiento del jugador en una sala: token y nombre en `localStorage` (ADR-0027, D2). Vive en
// `localStorage` y no en `sessionStorage` para sobrevivir a que el navegador del celular
// descarte la pestaña. El token es secreto: nunca se muestra ni se registra.

const PREFIJO = "territorios:asiento:";

export interface Asiento {
  token: string;
  nombre: string;
}

/** Clave de `localStorage` del asiento de una sala. */
export const claveAsiento = (codigo: string): string => `${PREFIJO}${codigo}`;

function almacenamiento(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // acceso denegado (modo privado, cookies bloqueadas)
  }
}

/** Guarda el asiento; false si el navegador no lo permite. */
export function guardarAsiento(codigo: string, asiento: Asiento): boolean {
  const s = almacenamiento();
  if (!s) return false;
  try {
    s.setItem(
      claveAsiento(codigo),
      JSON.stringify({ token: asiento.token, nombre: asiento.nombre }),
    );
    return true;
  } catch {
    return false;
  }
}

/** Lee el asiento guardado; null si no hay o está corrupto (nunca lanza). */
export function leerAsiento(codigo: string): Asiento | null {
  const s = almacenamiento();
  if (!s) return null;
  try {
    const texto = s.getItem(claveAsiento(codigo));
    if (texto === null) return null;
    const x: unknown = JSON.parse(texto);
    if (typeof x !== "object" || x === null) return null;
    const { token, nombre } = x as Record<string, unknown>;
    if (typeof token !== "string" || token === "" || typeof nombre !== "string") return null;
    return { token, nombre };
  } catch {
    return null;
  }
}

/** Borra el asiento guardado (token desconocido para el servidor, o el jugador sale a propósito). */
export function borrarAsiento(codigo: string): void {
  try {
    almacenamiento()?.removeItem(claveAsiento(codigo));
  } catch {
    /* sin almacenamiento: nada que borrar */
  }
}
