import { useEffect } from "react";

/**
 * Teléfonos (ADR-0029): la partida se juega en horizontal. En vertical se tapa con un aviso para
 * girar el teléfono (solo CSS: `.girar-telefono` se ve con pantalla táctil, estrecha y vertical).
 * Donde el navegador lo permite (Android, a pantalla completa) se fija la orientación al primer toque.
 */
export function GirarTelefono() {
  useEffect(() => {
    const tactil =
      typeof matchMedia === "function" &&
      matchMedia("(pointer: coarse) and (max-width: 1024px)").matches;
    if (!tactil) return;
    const fijar = () => {
      const doc = document.documentElement;
      const orient = screen.orientation as ScreenOrientation & {
        lock?: (o: string) => Promise<void>;
      };
      const pedir = document.fullscreenElement
        ? Promise.resolve()
        : (doc.requestFullscreen?.({ navigationUI: "hide" }) ?? Promise.reject(new Error("no")));
      pedir.then(() => orient.lock?.("landscape")).catch(() => undefined);
    };
    window.addEventListener("pointerup", fijar, { once: true });
    return () => window.removeEventListener("pointerup", fijar);
  }, []);
  return (
    <div className="girar-telefono">
      <span className="girar-icono" aria-hidden="true">
        📱
      </span>
      <p>Gira el teléfono para jugar en horizontal</p>
    </div>
  );
}
