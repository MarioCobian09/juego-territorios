import { useEffect, useRef, useState } from "react";

const ANCHO = 30; // px por número
const VISIBLES = 3; // números a cada lado del central

/**
 * Selector lateral pegado al círculo del territorio elegido, como los de edad: el número elegido
 * va al centro y los vecinos a los lados; se arrastra hacia los lados para cambiarlo (más rápido
 * si se arrastra rápido). «Todos» manda todo lo que queda. Es un control táctil: el control
 * accesible sigue siendo el contador del panel de acciones (por eso va oculto a lectores).
 */
export function RuedaPais({
  color,
  valor,
  max,
  onSubir,
  onBajar,
  onTodos,
  puedeTodos,
}: {
  /** Color CSS del jugador. */
  color: string;
  valor: number;
  max: number;
  puedeTodos: boolean;
  onSubir(): void;
  onBajar(): void;
  onTodos(): void;
}) {
  const [resto, setResto] = useState(0);
  const previo = useRef<number | null>(null);
  const acum = useRef(0);
  const vivo = useRef({ valor, max, onSubir, onBajar });
  useEffect(() => {
    vivo.current = { valor, max, onSubir, onBajar };
  });

  const fin = () => {
    previo.current = null;
    acum.current = 0;
    setResto(0);
  };

  const numeros = [];
  for (let k = -VISIBLES; k <= VISIBLES; k++) numeros.push(valor + k);

  return (
    <div
      className="selector-lateral"
      aria-hidden="true"
      style={{ "--c": color } as React.CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        previo.current = e.clientX;
        acum.current = 0;
      }}
      onPointerMove={(e) => {
        if (previo.current === null) return;
        const d = e.clientX - previo.current;
        previo.current = e.clientX;
        // Arrastrar rápido acelera.
        acum.current += d * (1 + Math.min(Math.abs(d), 40) / 25);
        const v = vivo.current;
        // Arrastrar a la izquierda trae números mayores al centro (como un selector de edad).
        while (acum.current <= -ANCHO) {
          acum.current += ANCHO;
          if (v.valor < v.max) v.onSubir();
        }
        while (acum.current >= ANCHO) {
          acum.current -= ANCHO;
          if (v.valor > 0) v.onBajar();
        }
        setResto(acum.current);
      }}
      onWheel={(e) => {
        // La rueda del ratón sobre el selector suma (hacia arriba) o resta.
        const v = vivo.current;
        if (e.deltaY < 0 && v.valor < v.max) v.onSubir();
        else if (e.deltaY > 0 && v.valor > 0) v.onBajar();
      }}
      onPointerUp={fin}
      onPointerCancel={fin}
    >
      <div className="selector-tira" style={{ transform: `translateX(${resto}px)` }}>
        {numeros.map((n) => (
          <span
            key={n}
            className={`selector-num${n === valor ? " centro" : ""}`}
            style={{ opacity: n < 0 || n > max ? 0 : 1 - Math.abs(n - valor) * 0.22 }}
          >
            {n}
          </span>
        ))}
      </div>
      <span className="selector-marca" />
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
