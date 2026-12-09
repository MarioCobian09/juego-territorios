import type { PlayerColor } from "@territorios/shared";
import { infoColor } from "../colores";
import { useContadorAnimado } from "./useContadorAnimado";

/**
 * Tarjeta fija abajo, con el color del jugador: el nombre del territorio bajo el cursor (o el
 * elegido) y, al colocar, cuántos ejércitos le quedan por poner. El número corre hasta su valor
 * cuando cambia (por ejemplo, al llegar los refuerzos del turno).
 */
export function TarjetaInferior({
  color,
  texto,
  disponibles,
}: {
  color: PlayerColor;
  texto: string;
  /** Ejércitos por colocar; `null` fuera de las fases de colocación. */
  disponibles: number | null;
}) {
  const c = infoColor(color);
  const n = useContadorAnimado(disponibles ?? 0);
  return (
    <div
      className="tarjeta-inferior"
      style={{ "--c": c.css } as React.CSSProperties}
      data-testid="tarjeta-inferior"
    >
      {disponibles !== null && (
        <span
          className="tarjeta-inferior-numero"
          role="img"
          aria-label={`Ejércitos por colocar: ${disponibles}`}
          key={disponibles}
        >
          {n}
        </span>
      )}
      <span className="tarjeta-inferior-texto">{texto}</span>
    </div>
  );
}
