import type { EtapaBarra } from "../../flujo/paso";

/** Las tres fases que importan de un turno (la barra no muestra «Fin»). */
const PASOS = ["Refuerzo", "Ataque", "Mover tropas"] as const;

export interface BarraFaseProps {
  etapa: EtapaBarra;
  /** Línea de estado dinámica («te quedan 4 ejércitos por colocar»). */
  estado: string;
  /** Si se da, la píldora «Siguiente» es un botón que avanza (confirma lo colocado). */
  alAvanzar?: (() => void) | null;
}

/**
 * Fases del turno (SPEC-UX-001 §3, CA-5): la fase actual en grande al centro, qué viene después en
 * una píldora y tres pestañas (la actual en naranja). La línea de estado va solo para lectores.
 */
export function BarraFase({ etapa, estado, alAvanzar }: BarraFaseProps) {
  const indice = PASOS.findIndex((p) => p === etapa.actual);
  return (
    <header className="hud-fases">
      <p className="hud-fase-actual" aria-hidden="true">
        {etapa.actual === "Mover tropas" ? "Mover" : etapa.actual}
      </p>
      {alAvanzar !== undefined ? (
        <button
          type="button"
          className="hud-despues"
          disabled={alAvanzar === null}
          onClick={() => alAvanzar?.()}
        >
          Siguiente: {etapa.siguiente}
        </button>
      ) : (
        <p className="hud-despues" aria-hidden="true">
          Siguiente: {etapa.siguiente}
        </p>
      )}
      <ol className="hud-pestanas" aria-label="Pasos del turno">
        {PASOS.map((p, i) => (
          <li
            key={p}
            className={`hud-pestana${i === indice ? " actual" : ""}`}
            aria-current={i === indice ? "step" : undefined}
          >
            {p}
          </li>
        ))}
      </ol>
      <p className="solo-lector">
        <span>
          Ahora: <strong>{etapa.actual}</strong>
        </span>
        <span> · Después: {etapa.siguiente}</span>
      </p>
      <p className="hud-estado" role="status" aria-live="polite">
        {estado}
      </p>
    </header>
  );
}
