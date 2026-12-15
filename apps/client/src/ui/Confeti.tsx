import { createPortal } from "react-dom";
import "./confeti.css";

const PIEZAS = 60;

/** Lluvia de confeti al ganar (SPEC-UX-002 §2): solo CSS; con movimiento reducido no aparece. */
export function Confeti({ colores }: { colores: readonly string[] }) {
  // Fuera de la pantalla: su animación de entrada encerraría aquí dentro lo que es `position: fixed`.
  return createPortal(
    <div className="confeti" aria-hidden="true">
      {Array.from({ length: PIEZAS }, (_, i) => (
        <i
          key={i}
          style={
            {
              "--x": `${(i * 61.8) % 100}%`,
              "--espera": `${(i * 0.37) % 2.4}s`,
              "--dura": `${2.6 + ((i * 0.53) % 1.8)}s`,
              "--deriva": `${((i * 37) % 120) - 60}px`,
              background: colores[i % colores.length],
            } as React.CSSProperties
          }
        />
      ))}
    </div>,
    document.body,
  );
}
