import { useState, type ReactNode } from "react";
import type { EtapaBarra } from "../../flujo/paso";

/** Las tres fases que importan de un turno (la barra no muestra «Fin»). */
const PASOS = ["Refuerzo", "Ataque", "Mover tropas"] as const;

/** Nombres cortos para la tarjeta de fase (el texto completo va para lectores). */
const CORTO: Record<string, string> = { "Mover tropas": "Mover" };

export interface BarraFaseProps {
  etapa: EtapaBarra;
  /** Línea de estado dinámica («te quedan 4 ejércitos por colocar»). */
  estado: string;
  /** Si se da, la píldora «Siguiente» es un botón que avanza (confirma lo colocado). */
  alAvanzar?: (() => void) | null;
  /** Texto del botón de avanzar (si no, «Finalizar»). */
  textoBoton?: string;
  /** Ya no queda nada por hacer en la fase: la píldora se resalta. */
  listo?: boolean;
  /** Ejércitos de los que pelean, pegados a los lados de la tarjeta (`FuerzasCombate`). */
  fuerzas?: ReactNode;
}

/**
 * Fases del turno (SPEC-UX-001 §3, CA-5): la fase actual en grande al centro, pegada a ella una
 * tira con los tres pasos (el actual en naranja) y debajo el botón de avanzar. La línea de estado va solo para lectores.
 */
export function BarraFase({
  etapa,
  estado,
  alAvanzar,
  textoBoton,
  listo,
  fuerzas,
}: BarraFaseProps) {
  // El nombre de la fase anterior se queda un momento para salir hacia un lado.
  const [fase, setFase] = useState({ actual: etapa.actual, antes: null as string | null });
  if (fase.actual !== etapa.actual) setFase({ actual: etapa.actual, antes: fase.actual });
  const indice = PASOS.findIndex((p) => p === etapa.actual);
  return (
    <header className="hud-fases">
      <div className="fase-fila">
        <p className="hud-fase-actual" aria-hidden="true">
          <span key={etapa.actual} className={fase.antes !== null ? "fase-texto" : undefined}>
            {CORTO[etapa.actual] ?? etapa.actual}
          </span>
          {fase.antes !== null && (
            <span key={`sale-${fase.antes}`} className="fase-sale">
              {CORTO[fase.antes] ?? fase.antes}
            </span>
          )}
        </p>
        {fuerzas}
      </div>
      <ol className={`hud-pestanas${indice < 0 ? " sin-pasos" : ""}`} aria-label="Pasos del turno">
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
      {alAvanzar !== undefined ? (
        <button
          type="button"
          className={`hud-despues${listo === true ? " listo" : ""}`}
          disabled={alAvanzar === null}
          title={alAvanzar === null ? "Aún no puedes avanzar" : undefined}
          onClick={() => alAvanzar?.()}
        >
          {textoBoton ?? "Finalizar"} <span aria-hidden="true">▸</span>
        </button>
      ) : null}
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
