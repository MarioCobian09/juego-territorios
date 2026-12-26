import { conColor } from "../colores";
import { useEffect, useRef } from "react";

/** Tras aparecer el selector, cuánto se ignoran los clics (el del propio toque que lo abrió). */
const ESPERA_FANTASMA_MS = 350;

/**
 * Botones de refuerzo pegados al círculo del territorio: «−» a la izquierda, «+» a la derecha y, en
 * medio, el círculo agrandado con el total que quedará (amarillo si todos los refuerzos van aquí). La
 * rueda del ratón también suma o resta. Es un control de ratón y táctil: el accesible sigue siendo
 * el contador del panel de acciones (por eso va oculto a lectores).
 */
/** Solo ✓ junto al territorio elegido: reclamar uno libre o elegir el cuartel. */
export function ConfirmarPais({ titulo, onConfirmar }: { titulo: string; onConfirmar(): void }) {
  const aparecio = useRef(0);
  useEffect(() => {
    aparecio.current = performance.now();
  }, []);
  return (
    <div className="botones-circulo solo-confirmar" aria-hidden="true">
      <button
        type="button"
        className="circulo-boton circulo-confirmar"
        title={titulo}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => {
          if (performance.now() - aparecio.current >= ESPERA_FANTASMA_MS) onConfirmar();
        }}
      >
        ✓
      </button>
    </div>
  );
}

export function RuedaPais({
  color,
  total,
  todoAqui,
  puedeSubir,
  puedeBajar,
  onSubir,
  onBajar,
  onConfirmar,
  onCancelar,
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
  /** Si se da, un botón ✕ junto al ✓ deja todo como estaba (mover tropas). */
  onCancelar?(): void;
  /** Si se da, un botón «Todos» bajo el círculo pone el máximo de una vez (sin tocar «+» tantas veces). */
  onTodos?(): void;
}) {
  const detener = (e: React.PointerEvent) => e.stopPropagation();
  // Toque fantasma: el selector aparece bajo el dedo y el clic que el teléfono emite tras ese toque
  // caería en un botón (sobre todo «Todos»). Los primeros ms tras aparecer no cuentan.
  const aparecio = useRef(0);
  useEffect(() => {
    aparecio.current = performance.now();
  }, []);
  const tras = (accion: () => void) => () => {
    if (performance.now() - aparecio.current >= ESPERA_FANTASMA_MS) accion();
  };
  return (
    <div
      className="botones-circulo"
      aria-hidden="true"
      style={conColor(color)}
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
        onClick={tras(onBajar)}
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
        onClick={tras(onSubir)}
      >
        +
      </button>
      {onTodos && (
        <button
          type="button"
          className="rueda-todos"
          disabled={!puedeSubir}
          onPointerDown={detener}
          onClick={tras(onTodos)}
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
          onClick={tras(onConfirmar)}
        >
          ✓
        </button>
      )}
      {onCancelar && (
        <button
          type="button"
          className="circulo-boton circulo-cancelar"
          title="Cancelar"
          onPointerDown={detener}
          onClick={tras(onCancelar)}
        >
          ✕
        </button>
      )}
    </div>
  );
}
