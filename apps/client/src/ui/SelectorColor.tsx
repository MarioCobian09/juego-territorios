import type { PlayerColor } from "@territorios/shared";
import { COLORES } from "./colores";

/**
 * Elige el color de un jugador tocando una de las muestras (en lugar de una lista desplegable).
 * Cada muestra lleva además su símbolo, para distinguirla sin depender del color. Las que ya usa
 * otro jugador quedan deshabilitadas.
 */
export function SelectorColor({
  grupo,
  etiqueta,
  valor,
  enUso,
  alCambiar,
}: {
  /** Identificador único del grupo de opciones (uno por jugador). */
  grupo: string;
  etiqueta: string;
  valor: PlayerColor;
  enUso: ReadonlySet<PlayerColor>;
  alCambiar: (color: PlayerColor) => void;
}) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="muestras">
      {COLORES.map((c) => {
        const ocupado = enUso.has(c.id);
        return (
          <label
            key={c.id}
            className={`muestra${valor === c.id ? " elegida" : ""}${ocupado ? " ocupada" : ""}`}
            style={{ background: c.css }}
            title={ocupado ? `${c.nombre} (en uso)` : c.nombre}
          >
            <input
              type="radio"
              name={grupo}
              value={c.id}
              checked={valor === c.id}
              disabled={ocupado}
              aria-label={ocupado ? `${c.nombre} (en uso)` : c.nombre}
              onChange={() => alCambiar(c.id)}
            />
            <span aria-hidden="true">{c.emblema}</span>
          </label>
        );
      })}
    </div>
  );
}
