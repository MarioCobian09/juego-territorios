// Giro e inclinación del tablero, cuadro a cuadro y con la misma curva que la cámara (ADR-0029).
// Con una transición de CSS el navegador trataba el mapa como una imagen en movimiento mientras la
// cámara lo redibujaba: el primer tramo del zoom se veía borroso y se aclaraba al detenerse.
import type { Postura } from "./camara";

export interface ControlPostura {
  /** Lleva el tablero a `destino` en `ms`; `alPaso` recibe la postura y el avance (0 a 1). */
  ir(destino: Postura, ms: number, alPaso?: (p: Postura, avance: number) => void): void;
  parar(): void;
}

export function controlarPostura(elemento: HTMLElement): ControlPostura {
  let actual: Postura = { giro: 0, inclinacion: 0 };
  let marco = 0;
  const pintar = (p: Postura) => {
    actual = p;
    elemento.style.transform =
      p.giro === 0 && p.inclinacion === 0
        ? ""
        : `rotateX(${p.inclinacion}deg) rotate(${p.giro}deg)`;
  };
  return {
    ir(destino, ms, alPaso) {
      cancelAnimationFrame(marco);
      const desde = actual;
      const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
      const igual = desde.giro === destino.giro && desde.inclinacion === destino.inclinacion;
      if (ms <= 0 || reducir || igual) {
        pintar(destino);
        alPaso?.(destino, 1);
        return;
      }
      const t0 = performance.now();
      const paso = (ahora: number) => {
        const t = Math.min(1, Math.max(0, (ahora - t0) / ms));
        const e = 1 - Math.pow(1 - t, 3);
        const p =
          t < 1
            ? {
                giro: desde.giro + (destino.giro - desde.giro) * e,
                inclinacion: desde.inclinacion + (destino.inclinacion - desde.inclinacion) * e,
              }
            : destino;
        pintar(p);
        alPaso?.(p, t < 1 ? e : 1);
        if (t < 1) marco = requestAnimationFrame(paso);
      };
      marco = requestAnimationFrame(paso);
    },
    parar: () => cancelAnimationFrame(marco),
  };
}
