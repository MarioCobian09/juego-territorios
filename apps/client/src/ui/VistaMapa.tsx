import { useEffect, useMemo, useState } from "react";
import { cargarRecursosMapa } from "../mapa/recursos";
import { extraerSiluetas, type Silueta } from "../mapa/siluetas";
import "./vistaMapa.css";

interface Dibujo {
  id: string;
  ancho: number;
  alto: number;
  siluetas: Silueta[];
}

/**
 * Miniatura del mapa elegido, con un color por continente. Se carga aparte; mientras llega (o si el
 * mapa no tiene dibujo) queda el hueco del mar, para que la pantalla no salte.
 */
export function VistaMapa({ mapa, nombre }: { mapa: string; nombre: string }) {
  const [dibujo, setDibujo] = useState<Dibujo | null>(null);
  useEffect(() => {
    let vivo = true;
    cargarRecursosMapa(mapa)
      .then(
        (r) =>
          vivo &&
          setDibujo({ id: mapa, ancho: r.ancho, alto: r.alto, siluetas: extraerSiluetas(r.svg) }),
      )
      .catch(() => undefined); // solo ilustra: sin dibujo se puede elegir igual
    return () => {
      vivo = false;
    };
  }, [mapa]);
  const actual = dibujo?.id === mapa ? dibujo : null;
  const continentes = useMemo(
    () => [...new Set(actual?.siluetas.map((s) => s.continente))],
    [actual],
  );
  return (
    <div className="vista-mapa" role="img" aria-label={`Vista del mapa ${nombre}`}>
      {actual && (
        <svg
          key={actual.id}
          viewBox={`0 0 ${actual.ancho} ${actual.alto}`}
          aria-hidden="true"
          focusable="false"
        >
          {actual.siluetas.map((s) => (
            <path
              key={s.id}
              d={s.d}
              className={`vista-mapa-tierra tono-${(continentes.indexOf(s.continente) % 8) + 1}`}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
