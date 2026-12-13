import "./transicion.css";

export interface Fuerza {
  ejercitos: number;
  /** Bajas ya vistas en esta tirada (se descuentan al romperse cada dado). */
  bajas: number;
  color: string;
}

/** Ejércitos del atacante y del defensor a los lados de la tarjeta de fase mientras ruedan los dados. */
export function FuerzasCombate({ atacante, defensor }: { atacante: Fuerza; defensor: Fuerza }) {
  return (
    <div className="fuerzas" aria-hidden="true">
      {(
        [
          ["atacante", atacante],
          ["defensor", defensor],
        ] as const
      ).map(([lado, f]) => (
        <span
          key={lado}
          className={`fuerza fuerza-${lado}`}
          style={{ "--c": f.color } as React.CSSProperties}
        >
          <span key={f.bajas} className={`fuerza-numero${f.bajas > 0 ? " fuerza-baja" : ""}`}>
            {Math.max(0, f.ejercitos - f.bajas)}
          </span>
          {f.bajas > 0 && (
            <span key={`m${f.bajas}`} className="fuerza-menos">
              −1
            </span>
          )}
        </span>
      ))}
    </div>
  );
}
