import type { EtapaBarra } from "../../flujo/paso";

/** Las tres fases que importan de un turno (la barra no muestra «Fin»). */
const PASOS = [
  { etapa: "Refuerzo", texto: "Refuerzo" },
  { etapa: "Ataque", texto: "Ataque" },
  { etapa: "Mover tropas", texto: "Mover" },
] as const;

export interface BarraFaseProps {
  etapa: EtapaBarra;
  /** Línea de estado dinámica («te quedan 4 ejércitos por colocar»). */
  estado: string;
}

/**
 * Fases del turno (SPEC-UX-001 §3, CA-5): tres pestañas al centro de la parte superior, con la
 * actual resaltada. Debajo, una línea corta de estado. El «Ahora / Después» queda para lectores
 * de pantalla.
 */
export function BarraFase({ etapa, estado }: BarraFaseProps) {
  const indice = PASOS.findIndex((p) => p.etapa === etapa.actual);
  return (
    <header className="hud-fases">
      <ol className="hud-pestanas" aria-label="Pasos del turno">
        {PASOS.map((p, i) => (
          <li
            key={p.etapa}
            className={`hud-pestana${i === indice ? " actual" : ""}`}
            aria-current={i === indice ? "step" : undefined}
          >
            {p.texto}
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
