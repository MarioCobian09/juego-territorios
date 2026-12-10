/**
 * Selector de refuerzos pegado al círculo del territorio: «−  +N  +» y «Todos». Muestra cuántos
 * ejércitos SUMAS aquí (el círculo del mapa ya muestra el total, en naranja); la rueda del ratón
 * también suma o resta. Es un control de ratón y táctil: el accesible sigue siendo el contador del
 * panel de acciones (por eso va oculto a lectores).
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
  /** Ejércitos sumados aquí (sin confirmar). */
  valor: number;
  max: number;
  puedeTodos: boolean;
  onSubir(): void;
  onBajar(): void;
  onTodos(): void;
}) {
  const detener = (e: React.PointerEvent) => e.stopPropagation();
  return (
    <div
      className="selector-lateral selector-pasos"
      aria-hidden="true"
      style={{ "--c": color } as React.CSSProperties}
      onWheel={(e) => {
        if (e.deltaY < 0 && valor < max) onSubir();
        else if (e.deltaY > 0 && valor > 0) onBajar();
      }}
    >
      <button
        type="button"
        className="pasos-boton"
        disabled={valor <= 0}
        onPointerDown={detener}
        onClick={onBajar}
      >
        −
      </button>
      <span key={valor} className={`pasos-valor${valor > 0 ? " hay" : ""}`}>
        +{valor}
      </span>
      <button
        type="button"
        className="pasos-boton"
        disabled={valor >= max}
        onPointerDown={detener}
        onClick={onSubir}
      >
        +
      </button>
      <button
        type="button"
        className="rueda-todos"
        disabled={!puedeTodos}
        onPointerDown={detener}
        onClick={onTodos}
      >
        Todos
      </button>
    </div>
  );
}
