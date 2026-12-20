import type { PlayerColor } from "@territorios/shared";
import { infoColor } from "../colores";

/** Emblema en el color del jugador y su nombre. */
export function Jugador({ color, nombre }: { color: PlayerColor; nombre: string }) {
  const c = infoColor(color);
  return (
    <>
      <span className="jugador-etiqueta" style={{ color: c.css }} aria-hidden="true">
        {c.emblema}
      </span>{" "}
      {nombre}
    </>
  );
}
