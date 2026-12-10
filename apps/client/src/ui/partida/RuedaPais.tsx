/**
 * Botones de refuerzo pegados al círculo del territorio: «−» a la izquierda, «+» a la derecha y, en
 * medio, el círculo agrandado con el total que quedará (naranja si hay algo sin confirmar). La
 * rueda del ratón también suma o resta. Es un control de ratón y táctil: el accesible sigue siendo
 * el contador del panel de acciones (por eso va oculto a lectores).
 */
export function RuedaPais({
  color,
  total,
  pendiente,
  puedeSubir,
  puedeBajar,
  onSubir,
  onBajar,
}: {
  /** Color CSS del jugador. */
  color: string;
  /** Ejércitos que tendrá el territorio (los que hay más los sumados). */
  total: number;
  /** ¿Hay ejércitos sumados aquí sin confirmar? */
  pendiente: boolean;
  puedeSubir: boolean;
  puedeBajar: boolean;
  onSubir(): void;
  onBajar(): void;
}) {
  const detener = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <div
      className="botones-circulo"
      aria-hidden="true"
      style={{ "--c": color } as React.CSSProperties}
      onWheel={(e) => {
        if (e.deltaY < 0 && puedeSubir) onSubir();
        else if (e.deltaY > 0 && puedeBajar) onBajar();
      }}
    >
      <button
        type="button"
        className="circulo-boton"
        disabled={!puedeBajar}
        onPointerDown={detener}
        onClick={onBajar}
      >
        −
      </button>
      <span key={total} className={`circulo-grande${pendiente ? " pendiente" : ""}`}>
        {total}
      </span>
      <button
        type="button"
        className="circulo-boton"
        disabled={!puedeSubir}
        onPointerDown={detener}
        onClick={onSubir}
      >
        +
      </button>
    </div>
  );
}
