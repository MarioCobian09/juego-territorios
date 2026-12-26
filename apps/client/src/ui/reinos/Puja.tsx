import { useState } from "react";
import { sonar } from "../../audio/efectos";
import { Glifo } from "./Glifo";
import { Sello } from "./Sello";

/**
 * Puja por empezar primero o por mandar esta ronda a los mercenarios: se tocan las monedas propias y caen en el cofre (tocar el cofre las devuelve).
 * Nadie ve cuántas hasta que todos cierran el suyo.
 */
export function Puja({
  oro,
  mercenarios,
  alPujar,
}: {
  oro: number;
  /** Color del ejército mercenario que se subasta, si es eso lo que está en juego. */
  mercenarios: string | null;
  alPujar(n: number): void;
}) {
  const [puestas, setPuestas] = useState(0);
  const mover = (n: number) => {
    sonar("moneda", 1);
    setPuestas((x) => Math.min(oro, Math.max(0, x + n)));
  };
  return (
    <div
      className="rn-puja"
      role="group"
      aria-label={
        mercenarios
          ? "Puja secreta por mandar a los mercenarios"
          : "Puja secreta por empezar primero"
      }
    >
      <div className="rn-premio" aria-hidden="true">
        {mercenarios ? (
          <Glifo de="mercenario" color={mercenarios} />
        ) : (
          <>
            <Glifo de="cuerno" className="rn-primero" />
            <b>1.º</b>
          </>
        )}
      </div>
      <button
        type="button"
        className="rn-cofre"
        aria-label={`En el cofre: ${puestas}. Tocar para quitar una`}
        disabled={puestas === 0}
        onClick={() => mover(-1)}
      >
        <Glifo de="cofre" />
        <b key={puestas}>{puestas}</b>
      </button>
      <div className="rn-bolsa">
        {Array.from({ length: oro }, (_, i) => (
          <button
            key={i}
            type="button"
            className={`rn-moneda${i < puestas ? " puesta" : ""}`}
            style={{ "--k": i } as React.CSSProperties}
            aria-label={i < puestas ? "Quitar una moneda" : "Poner una moneda"}
            onClick={() => mover(i < puestas ? -1 : 1)}
          >
            <Glifo de="moneda" />
          </button>
        ))}
      </div>
      <Sello listo etiqueta={`Pujar ${puestas}`} alTocar={() => alPujar(puestas)} />
    </div>
  );
}
