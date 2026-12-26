import { useState } from "react";
import type { Guia } from "./guia";

export interface Hecho {
  clave: number;
  quien: string;
  css: string;
  texto: string;
}

/** Siempre a la vista: en qué momento va la ronda y qué toca hacer (ADR-0051). */
export function Letrero({
  guia,
  ronda,
  hechos,
  alAconsejar,
}: {
  guia: Guia;
  ronda: string;
  /** Lo que ya se vio, de lo más nuevo a lo más viejo. */
  hechos: readonly Hecho[];
  /** Propone una jugada (mientras se aprende). */
  alAconsejar: (() => void) | null;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <section
      className={`rn-guia${guia.mia ? " mia" : ""}`}
      role="status"
      aria-label="Qué pasa ahora"
    >
      <span className="rn-guia-paso">
        {ronda && <b>{ronda}</b>}
        {guia.pasos[guia.paso]}
        <span className="rn-guia-puntos" aria-hidden="true">
          {guia.pasos.map((p, i) => (
            <i key={p} className={i < guia.paso ? "hecho" : i === guia.paso ? "ahora" : ""} />
          ))}
        </span>
      </span>
      <strong>{guia.titulo}</strong>
      <span>{guia.texto}</span>
      <div className="rn-guia-pie">
        {alAconsejar && (
          <button
            type="button"
            className="rn-que-paso consejo"
            title="¿Qué me conviene?"
            onClick={alAconsejar}
          >
            Consejo
          </button>
        )}
        {hechos.length > 0 && (
          <button
            type="button"
            className="rn-que-paso"
            aria-expanded={abierto}
            onClick={() => setAbierto(!abierto)}
          >
            {abierto ? "Cerrar" : "Qué pasó"}
          </button>
        )}
      </div>
      {abierto && (
        <ol className="rn-hechos" aria-label="Qué pasó">
          {hechos.map((h) => (
            <li key={h.clave} style={{ borderColor: h.css }}>
              <b>{h.quien}</b> {h.texto}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
