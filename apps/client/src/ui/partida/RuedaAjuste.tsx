import { useEffect, useRef, useState } from "react";

const RADIO = 84; // recorrido máximo del control, en px
const MUESCA = 22; // px que hay que arrastrar para cambiar 1 al momento
const CADA_MS = 130; // cada cuánto se repite mientras se mantiene desplazado

/**
 * Control deslizante para sumar y restar rápido: se arrastra hacia la derecha (suma) o hacia la
 * izquierda (resta) y vuelve solo al centro al soltar. Cada tramo de arrastre cambia 1 y, si se
 * mantiene desplazado, sigue cambiando; cuanto más lejos del centro, más rápido. Es un atajo táctil: los botones «Menos» y «Más» siguen siendo el control
 * accesible (el teclado vive solo en ui/atajos.ts, ADR-0025).
 */
export function RuedaAjuste({
  puedeSubir,
  puedeBajar,
  onSubir,
  onBajar,
}: {
  puedeSubir: boolean;
  puedeBajar: boolean;
  onSubir(): void;
  onBajar(): void;
}) {
  const [desplazo, setDesplazo] = useState(0);
  const dx = useRef(0);
  const inicioX = useRef<number | null>(null);
  const muescas = useRef(0); // muescas ya aplicadas en este arrastre
  const reloj = useRef<ReturnType<typeof setInterval> | null>(null);
  const vivo = useRef({ puedeSubir, puedeBajar, onSubir, onBajar });
  useEffect(() => {
    vivo.current = { puedeSubir, puedeBajar, onSubir, onBajar };
  });

  const parar = () => {
    if (reloj.current !== null) clearInterval(reloj.current);
    reloj.current = null;
    inicioX.current = null;
    muescas.current = 0;
    dx.current = 0;
    setDesplazo(0);
  };
  useEffect(() => parar, []);

  /** Pasos por tick según lo lejos que está del centro. */
  const pasos = (d: number) => (Math.abs(d) > 64 ? 4 : Math.abs(d) > 40 ? 2 : 1);

  const tick = () => {
    const d = dx.current;
    if (Math.abs(d) < 14) return;
    const v = vivo.current;
    for (let i = 0; i < pasos(d); i++) {
      if (d > 0 && v.puedeSubir) v.onSubir();
      else if (d < 0 && v.puedeBajar) v.onBajar();
    }
  };

  return (
    <div
      className="rueda"
      aria-hidden="true"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        inicioX.current = e.clientX;
        reloj.current = setInterval(tick, CADA_MS);
      }}
      onPointerMove={(e) => {
        if (inicioX.current === null) return;
        const bruto = e.clientX - inicioX.current;
        const d = Math.max(-RADIO, Math.min(RADIO, bruto));
        dx.current = d;
        setDesplazo(d);
        // Arrastrar también cambia al momento: una muesca cada pocos píxeles.
        const objetivo = Math.trunc(bruto / MUESCA);
        const v = vivo.current;
        while (muescas.current < objetivo) {
          muescas.current++;
          if (v.puedeSubir) v.onSubir();
        }
        while (muescas.current > objetivo) {
          muescas.current--;
          if (v.puedeBajar) v.onBajar();
        }
      }}
      onPointerUp={parar}
      onPointerCancel={parar}
    >
      <span className="rueda-flecha" aria-hidden="true">
        ◀
      </span>
      <span className="rueda-pista" aria-hidden="true">
        <span className="rueda-perilla" style={{ transform: `translateX(${desplazo}px)` }} />
      </span>
      <span className="rueda-flecha" aria-hidden="true">
        ▶
      </span>
    </div>
  );
}
