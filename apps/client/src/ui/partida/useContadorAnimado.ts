import { useEffect, useRef, useState } from "react";
import { dur } from "../../estado/velocidad";

/**
 * Número que «corre» hasta su nuevo valor en vez de saltar (p. ej. los refuerzos que pasan a la
 * tarjeta de abajo). Con «reducir movimiento», o sin `requestAnimationFrame`, salta directo.
 */
export function useContadorAnimado(objetivo: number, msFijo?: number): number {
  const [mostrado, setMostrado] = useState(objetivo);
  const actual = useRef(objetivo);

  useEffect(() => {
    const sinMovimiento =
      typeof window === "undefined" ||
      typeof requestAnimationFrame === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const desde = actual.current;
    if (sinMovimiento || desde === objetivo) {
      actual.current = objetivo;
      const id = sinMovimiento ? setTimeout(() => setMostrado(objetivo), 0) : undefined;
      return () => clearTimeout(id);
    }
    // Cambios pequeños (un ejército) van rápidos; los grandes (el cálculo del turno) se ven correr.
    const ms = dur(msFijo ?? Math.min(900, Math.max(160, Math.abs(objetivo - desde) * 45)));
    const inicio = performance.now();
    let id = 0;
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / ms);
      const v = Math.round(desde + (objetivo - desde) * t);
      actual.current = v;
      setMostrado(v);
      if (t < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [objetivo, msFijo]);

  return mostrado;
}
