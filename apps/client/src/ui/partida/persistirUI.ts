import type { PlayerId } from "@territorios/shared";
import type { EstadoUI } from "../../flujo/tipos";

/**
 * En línea, lo que el jugador va colocando (aún sin confirmar) vive en el navegador. Si el teléfono
 * descarta la pestaña o la página se recarga, se perdía y el plazo lo repartía el sistema. Se guarda
 * por sala; `alinear` descarta lo que ya no corresponde al paso actual.
 */
const clave = (codigo: string) => `territorios:ui:${codigo}`;

export function leerUIs(codigo: string | null): Record<PlayerId, EstadoUI> {
  if (codigo === null) return {};
  try {
    const crudo = localStorage.getItem(clave(codigo));
    const datos: unknown = crudo ? JSON.parse(crudo) : null;
    return datos !== null && typeof datos === "object" ? (datos as Record<PlayerId, EstadoUI>) : {};
  } catch {
    return {};
  }
}

export function guardarUIs(codigo: string | null, uis: Record<PlayerId, EstadoUI>): void {
  if (codigo === null) return;
  try {
    localStorage.setItem(clave(codigo), JSON.stringify(uis));
  } catch {
    // sin almacenamiento (modo privado lleno): se sigue sin guardar
  }
}
