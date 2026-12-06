import { useSyncExternalStore } from "react";
import type { Sesion } from "../sesion/tipos";

/** Aviso visible cuando el navegador no deja guardar la partida (sin localStorage o sin cuota). */
export function AvisoGuardado({ sesion }: { sesion: Sesion | null }) {
  const ok = useSyncExternalStore(
    (cb) => (sesion ? sesion.suscribir(cb) : () => {}),
    () => sesion?.guardadoOk?.() ?? true,
  );
  return (
    <div aria-live="polite">
      {!ok && (
        <p className="aviso error banda" role="status">
          La partida no se está guardando: si recargas la página o la cierras, se perderá.
        </p>
      )}
    </div>
  );
}
