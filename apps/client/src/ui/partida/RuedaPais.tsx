import { useEffect, useRef, useState } from "react";

const PASO = 20; // grados de giro por cada ejército
const DIGITOS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * Rueda de refuerzos pegada al círculo del territorio elegido: se gira con el dedo (o el ratón)
 * alrededor del centro; cada tramo de giro suma o resta 1 y, cuanto más rápido se gira, más
 * ejércitos por tramo. «Todos» manda todo lo que queda. Es un control táctil: el control
 * accesible sigue siendo el contador del panel de acciones (por eso la rueda va oculta a lectores).
 */
export function RuedaPais({
  color,
  valor,
  puedeSubir,
  puedeBajar,
  puedeTodos,
  onSubir,
  onBajar,
  onTodos,
}: {
  /** Color CSS del jugador (el aro de la rueda). */
  color: string;
  valor: number;
  puedeSubir: boolean;
  puedeBajar: boolean;
  puedeTodos: boolean;
  onSubir(): void;
  onBajar(): void;
  onTodos(): void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [giro, setGiro] = useState(0);
  const previo = useRef<number | null>(null);
  const acumulado = useRef(0);
  const vivo = useRef({ puedeSubir, puedeBajar, onSubir, onBajar });
  useEffect(() => {
    vivo.current = { puedeSubir, puedeBajar, onSubir, onBajar };
  });

  const angulo = (e: React.PointerEvent): number => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return 0;
    return (
      (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) /
      Math.PI
    );
  };

  return (
    <div
      ref={ref}
      className="rueda-pais"
      style={{ "--c": color } as React.CSSProperties}
      aria-hidden="true"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        previo.current = angulo(e);
        acumulado.current = 0;
      }}
      onPointerMove={(e) => {
        if (previo.current === null) return;
        const a = angulo(e);
        let d = a - previo.current;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        previo.current = a;
        // Girar rápido acelera: los movimientos grandes cuentan de más.
        const efectivo = d * (1 + Math.min(Math.abs(d), 40) / 25);
        setGiro((g) => g + d);
        acumulado.current += efectivo;
        const v = vivo.current;
        while (acumulado.current >= PASO) {
          acumulado.current -= PASO;
          if (v.puedeSubir) v.onSubir();
        }
        while (acumulado.current <= -PASO) {
          acumulado.current += PASO;
          if (v.puedeBajar) v.onBajar();
        }
      }}
      onPointerUp={() => (previo.current = null)}
      onPointerCancel={() => (previo.current = null)}
    >
      <div className="rueda-aro" style={{ transform: `rotate(${giro}deg)` }}>
        {DIGITOS.map((n) => (
          <span
            key={n}
            className="rueda-digito"
            style={{ transform: `rotate(${n * 36}deg) translateY(-62px)` }}
          >
            {n}
          </span>
        ))}
      </div>
      <div className="rueda-valor">
        {valor}
        <small>aquí</small>
      </div>
      <button
        type="button"
        className="rueda-todos"
        disabled={!puedeTodos}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onTodos}
      >
        Todos
      </button>
    </div>
  );
}
