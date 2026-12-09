import { useEffect, useState } from "react";
import { cargarRecursosMapa } from "../mapa/recursos";
import { extraerSiluetas, type Silueta } from "../mapa/siluetas";
import "./fondo.css";

const MAPA_FONDO = "mundo";
const CAJA = "0 0 1600 937";

/**
 * Fondo decorativo de la pantalla de inicio: el mapa del mundo en azul, con un movimiento muy
 * leve (deriva lenta, destellos suaves en los territorios). Se carga aparte del resto; mientras
 * llega, o si falla, queda el degradado azul. Con «reducir movimiento» no se anima nada.
 */
export function FondoMundo() {
  const [siluetas, setSiluetas] = useState<Silueta[]>([]);

  useEffect(() => {
    let vivo = true;
    cargarRecursosMapa(MAPA_FONDO)
      .then((r) => vivo && setSiluetas(extraerSiluetas(r.svg)))
      .catch(() => undefined); // solo decora: sin mapa se queda el degradado
    return () => {
      vivo = false;
    };
  }, []);

  return (
    <div className="fondo-mundo" aria-hidden="true" data-testid="fondo-mundo">
      <svg viewBox={CAJA} preserveAspectRatio="xMidYMid slice" focusable="false">
        <g className="fondo-deriva">
          {siluetas.map((s, i) => (
            <path
              key={s.id}
              d={s.d}
              className="fondo-tierra"
              data-continente={s.continente}
              style={{ animationDelay: `${-((i * 7) % 23)}s` }}
            />
          ))}
        </g>
      </svg>
      <div className="fondo-brillo" />
    </div>
  );
}
