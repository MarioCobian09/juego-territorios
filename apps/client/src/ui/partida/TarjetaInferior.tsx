import type { PlayerColor } from "@territorios/shared";
import { infoColor } from "../colores";
import { useContadorAnimado } from "./useContadorAnimado";

/**
 * Tarjeta de abajo (centrada): al colocar muestra, con el color del jugador, el territorio bajo
 * el cursor (o el elegido) y en un círculo cuántos ejércitos le quedan por poner; en el turno de
 * otro, una píldora gris con su nombre. Desaparece al atacar o cuando ya no hay nada que colocar.
 * Con `enFila` es la misma tarjeta, sin posición propia: la usan las etiquetas del ataque.
 */
export function TarjetaInferior({
  color,
  texto,
  disponibles,
  retener = false,
  enFila = false,
}: {
  /** `null` = píldora gris (turno de otro). */
  color: PlayerColor | null;
  texto: string;
  /** Ejércitos por colocar; `null` sin círculo. */
  disponibles: number | null;
  /** Mantiene el círculo en 0 mientras se explica el cálculo; luego corre hasta su valor. */
  retener?: boolean;
  /** Dentro de una fila (etiquetas del ataque) en vez de centrada abajo. */
  enFila?: boolean;
}) {
  const numero = useContadorAnimado(retener ? 0 : (disponibles ?? 0));
  const estilo = { "--c": color ? infoColor(color).css : "#aab3bd" } as React.CSSProperties;
  return (
    <div
      className={`tarjeta-inferior${color ? "" : " gris"}${enFila ? " en-fila" : ""}${disponibles === null ? " sin-numero" : ""}`}
      style={estilo}
    >
      {disponibles !== null && (
        <span
          className="tarjeta-inferior-numero"
          key={disponibles}
          role="img"
          aria-label={`Ejércitos por colocar: ${disponibles}`}
        >
          {numero}
        </span>
      )}
      <span className="tarjeta-inferior-texto">{texto}</span>
    </div>
  );
}
