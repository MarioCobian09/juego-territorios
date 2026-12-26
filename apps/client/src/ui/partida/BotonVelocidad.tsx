import { useSyncExternalStore, type ReactNode } from "react";
import { alCambiarVelocidad, cambiarVelocidad, velocidad } from "../../estado/velocidad";
import { IconoHud } from "../iconos/IconoHud";

/** Alterna la velocidad de las animaciones: normal (×1) o el doble (×2). */
export function BotonVelocidad({ dibujo }: { dibujo?: (doble: boolean) => ReactNode }) {
  const v = useSyncExternalStore(alCambiarVelocidad, velocidad, velocidad);
  const doble = v === 2;
  return (
    <button
      type="button"
      className={`hud-boton cuadrado boton-velocidad${doble ? " activo" : ""}`}
      aria-label="Animaciones al doble de velocidad"
      title={
        doble ? "Animaciones al doble (toca para normal)" : "Animaciones normales (toca para ×2)"
      }
      aria-pressed={doble}
      onClick={() => cambiarVelocidad(doble ? 1 : 2)}
    >
      {dibujo ? dibujo(doble) : <IconoHud nombre={doble ? "x2" : "x1"} activo={doble} />}
    </button>
  );
}
