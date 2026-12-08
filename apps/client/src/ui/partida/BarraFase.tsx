import type { PlayerColor } from "@territorios/shared";
import type { EtapaBarra } from "../../flujo/paso";
import { infoColor } from "../colores";

const PASOS = ["Refuerzo", "Ataque", "Mover tropas", "Fin"] as const;

export interface BarraFaseProps {
  jugador: { nombre: string; color: PlayerColor };
  /** Texto del turno: «Turno 7» o «Preparación». */
  turno: string;
  etapa: EtapaBarra;
  /** Línea de estado dinámica («te quedan 4 ejércitos por colocar»). */
  estado: string;
}

/**
 * Barra de fase (SPEC-UX-001 §3, CA-5): jugador activo, turno, los pasos
 * `Refuerzo → Ataque → Mover tropas → Fin` con el actual resaltado, y siempre el paso actual y el siguiente.
 */
export function BarraFase({ jugador, turno, etapa, estado }: BarraFaseProps) {
  const c = infoColor(jugador.color);
  const indice = PASOS.findIndex((p) => p === etapa.actual);
  return (
    <header className="barra-fase">
      <p className="barra-jugador">
        <span className="jugador-etiqueta" style={{ color: c.css }}>
          <span aria-hidden="true">{c.emblema}</span> {jugador.nombre}
        </span>
        <span className="detalle"> · {turno}</span>
      </p>
      <ol className="barra-pasos" aria-label="Pasos del turno">
        {PASOS.map((p, i) => (
          <li
            key={p}
            className={`barra-paso${i === indice ? " actual" : ""}`}
            aria-current={i === indice ? "step" : undefined}
          >
            {i + 1}. {p}
          </li>
        ))}
      </ol>
      <p className="barra-etapa">
        <span>
          Ahora: <strong>{etapa.actual}</strong>
        </span>
        <span> · Después: {etapa.siguiente}</span>
      </p>
      <p className="barra-estado" role="status" aria-live="polite">
        {estado}
      </p>
    </header>
  );
}
