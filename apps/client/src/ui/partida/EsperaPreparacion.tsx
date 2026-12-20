// En secreto nadie ve lo de los demás: esta lista dice al menos quién terminó (ADR-0039).
import type { PlayerColor, PlayerId } from "@territorios/shared";
import { infoColor } from "../colores";

export function EsperaPreparacion({
  jugadores,
  listos,
  accion,
  yo,
}: {
  jugadores: readonly { id: PlayerId; nombre: string; color: PlayerColor }[];
  listos: readonly PlayerId[];
  /** Qué está haciendo quien falta: «colocando» o «eligiendo capital». */
  accion: string;
  yo: PlayerId;
}) {
  return (
    <section className="espera-preparacion" role="status" aria-label="Quién está listo">
      <ul>
        {jugadores.map((j) => (
          <li key={j.id} data-listo={listos.includes(j.id) || undefined}>
            <span className="espera-nombre" style={{ borderColor: infoColor(j.color).css }}>
              {j.id === yo ? `${j.nombre} (tú)` : j.nombre}
            </span>
            <span>{listos.includes(j.id) ? "✓ listo" : `falta: ${accion}…`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
