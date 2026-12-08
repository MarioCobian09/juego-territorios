// Ayudas de las pantallas en línea para leer la sesión: repintar cuando cambia y saber si es remota.
import { useMemo, useSyncExternalStore } from "react";
import type { SesionRemota } from "../sesion/remota/SesionRemota";
import type { Sesion } from "../sesion/tipos";

/** La sesión como remota, o null si es local (o de pruebas) y no tiene red. */
export function comoRemota(s: Sesion | null): SesionRemota | null {
  const x = s as Partial<SesionRemota> | null;
  return x && typeof x.lista === "function" && typeof x.conexion === "function"
    ? (x as SesionRemota)
    : null;
}

/** Número que sube con cada aviso de la sesión: sirve para repintar y para recalcular lo derivado. */
export function useVersionSesion(sesion: Sesion | null): number {
  const almacen = useMemo(() => {
    let n = 0;
    return {
      suscribir: (cb: () => void) =>
        sesion
          ? sesion.suscribir(() => {
              n++;
              cb();
            })
          : () => {},
      version: () => n,
    };
  }, [sesion]);
  return useSyncExternalStore(almacen.suscribir, almacen.version);
}
