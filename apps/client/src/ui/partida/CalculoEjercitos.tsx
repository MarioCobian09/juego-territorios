import { useEffect } from "react";
import type { PlayerColor } from "@territorios/shared";
import { infoColor } from "../colores";

export interface FilaCalculo {
  texto: string;
  n: number;
}

const POR_FILA = 0.6;

/**
 * Explica de dónde salen los ejércitos que se van a colocar (al inicio del turno o en la
 * colocación inicial): las filas aparecen una a una, luego el total, que vuela a la tarjeta del
 * jugador. No bloquea el mapa. `alTerminar` avisa para que la tarjeta empiece a contar.
 */
export function CalculoEjercitos({
  titulo,
  filas,
  total,
  color,
  alTerminar,
}: {
  titulo: string;
  filas: FilaCalculo[];
  total: number;
  color: PlayerColor;
  alTerminar(): void;
}) {
  const entra = 0.3 + filas.length * POR_FILA;
  const vuela = entra + 1.3;
  const fin = vuela + 0.9;
  useEffect(() => {
    const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const id = setTimeout(alTerminar, reducir ? 0 : fin * 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const estilo = {
    "--c": infoColor(color).css,
    "--entra": `${entra}s`,
    "--vuela": `${vuela}s`,
    "--apaga": `${vuela - 0.2}s`,
  } as React.CSSProperties;
  return (
    <div className="calculo-flotante" style={estilo} aria-hidden="true">
      <div>
        <h2>{titulo}</h2>
        <ul>
          {filas.map((f, i) => (
            <li key={f.texto} style={{ animationDelay: `${0.3 + i * POR_FILA}s` }}>
              <span>{f.texto}</span> <strong>{f.n > 0 ? `+${f.n}` : f.n}</strong>
            </li>
          ))}
        </ul>
      </div>
      <span className="calculo-total">{total}</span>
    </div>
  );
}
