import type { EtapaBarra } from "../../flujo/paso";

/** Las tres fases que importan de un turno (la barra no muestra «Fin»). */
const PASOS = ["Refuerzo", "Ataque", "Mover tropas"] as const;

/** Nombres cortos para la tarjeta de fase (el texto completo va para lectores). */
const CORTO: Record<string, string> = { "Mover tropas": "Mover", Preparación: "Inicio" };

export interface BarraFaseProps {
  etapa: EtapaBarra;
  /** Línea de estado dinámica («te quedan 4 ejércitos por colocar»). */
  estado: string;
  /** Si se da, la píldora «Siguiente» es un botón que avanza (confirma lo colocado). */
  alAvanzar?: (() => void) | null;
  /** Texto del botón de avanzar (si no, «Siguiente: <fase>»). */
  textoBoton?: string;
  /** Ya no queda nada por hacer en la fase: la píldora se resalta. */
  listo?: boolean;
}

/**
 * Fases del turno (SPEC-UX-001 §3, CA-5): la fase actual en grande al centro, qué viene después en
 * una píldora y tres pestañas (la actual en naranja). La línea de estado va solo para lectores.
 */
export function BarraFase({ etapa, estado, alAvanzar, textoBoton, listo }: BarraFaseProps) {
  const indice = PASOS.findIndex((p) => p === etapa.actual);
  return (
    <header className="hud-fases">
      <p className="hud-fase-actual" aria-hidden="true">
        {CORTO[etapa.actual] ?? etapa.actual}
      </p>
      {alAvanzar !== undefined ? (
        <button
          type="button"
          className={`hud-despues${listo === true ? " listo" : ""}`}
          disabled={alAvanzar === null}
          title={alAvanzar === null ? "Aún no puedes avanzar" : undefined}
          onClick={() => alAvanzar?.()}
        >
          {textoBoton ?? `Siguiente: ${etapa.siguiente}`} <span aria-hidden="true">▸</span>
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
