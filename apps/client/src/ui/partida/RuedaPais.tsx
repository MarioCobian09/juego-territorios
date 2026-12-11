/**
 * Botones de refuerzo pegados al círculo del territorio: «−» a la izquierda, «+» a la derecha y, en
 * medio, el círculo agrandado con el total que quedará (amarillo si todos los refuerzos van aquí). La
 * rueda del ratón también suma o resta. Es un control de ratón y táctil: el accesible sigue siendo
 * el contador del panel de acciones (por eso va oculto a lectores).
 */
export function RuedaPais({
  color,
  total,
  todoAqui,
  puedeSubir,
  puedeBajar,
  onSubir,
  onBajar,
  onConfirmar,
  onTodos,
}: {
  /** Color CSS del jugador. */
  color: string;
  /** Ejércitos que tendrá el territorio (los que hay más los sumados). */
  total: number;
  /** Todos los refuerzos van aquí: el círculo se pinta de amarillo intenso. */
  todoAqui: boolean;
  puedeSubir: boolean;
  puedeBajar: boolean;
  onSubir(): void;
  onBajar(): void;
  /** Si se da, un botón ✓ junto al «+» confirma el reparto (tras conquistar). */
  onConfirmar?(): void;
  /** Si se da, un botón «Todos» bajo el círculo pone el máximo de una vez (sin tocar «+» tantas veces). */
  onTodos?(): void;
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
      <span key={total} className={`circulo-grande${todoAqui ? " todo-aqui" : ""}`}>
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
      {onTodos && (
        <button
          type="button"
          className="rueda-todos"
          disabled={!puedeSubir}
          onPointerDown={detener}
          onClick={onTodos}
        >
          Todos
        </button>
      )}
      {onConfirmar && (
        <button
          type="button"
          className="circulo-boton circulo-confirmar"
          title="Mover"
          onPointerDown={detener}
          onClick={onConfirmar}
        >
          ✓
        </button>
      )}
    </div>
  );
}
