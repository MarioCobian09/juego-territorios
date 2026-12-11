import type { CSSProperties } from "react";

/**
 * Pila de `n` dados (1 a 3) un poco abiertos en abanico; el de delante muestra `n` puntos en su
 * cara. Es solo dibujo: el selector del ataque y los botones de la defensa la llevan dentro.
 */
export function PilaDados({ n }: { n: number }) {
  return (
    <span className="pila-cubos" data-n={n} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="pila-dado" style={{ "--i": i } as CSSProperties}>
          {i === n - 1 && Array.from({ length: n }, (_, k) => <span key={k} className="pip" />)}
        </span>
      ))}
    </span>
  );
}
