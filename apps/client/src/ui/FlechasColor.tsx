import type { PlayerColor } from "@territorios/shared";
import { COLORES, infoColor } from "./colores";

/** Siguiente (o anterior) color que no usa otro jugador; `null` si no hay otro libre. */
export function siguienteColor(
  actual: PlayerColor,
  enUso: ReadonlySet<PlayerColor>,
  paso: 1 | -1,
): PlayerColor | null {
  const desde = COLORES.findIndex((c) => c.id === actual);
  for (let k = 1; k <= COLORES.length; k++) {
    const c = COLORES[(((desde + paso * k) % COLORES.length) + COLORES.length) % COLORES.length];
    if (c && c.id !== actual && !enUso.has(c.id)) return c.id;
  }
  return null;
}

/**
 * Elige el color con flechas ◀ ▶ a los lados de su símbolo. Salta los colores que ya usan otros
 * jugadores. Va dentro de una fila de jugador (`.fila-jugador`).
 */
export function FlechasColor({
  nombre,
  color,
  enUso,
  alCambiar,
}: {
  nombre: string;
  color: PlayerColor;
  enUso: ReadonlySet<PlayerColor>;
  alCambiar: (color: PlayerColor) => void;
}) {
  const c = infoColor(color);
  const ir = (paso: 1 | -1) => {
    const nuevo = siguienteColor(color, enUso, paso);
    if (nuevo) alCambiar(nuevo);
  };
  return (
    <div className="selector-color">
      <button type="button" aria-label={`Color anterior de ${nombre}`} onClick={() => ir(-1)}>
        ◀
      </button>
      <span className="insignia-color" role="img" aria-label={`Color de ${nombre}: ${c.nombre}`}>
        {c.emblema}
      </span>
      <button type="button" aria-label={`Color siguiente de ${nombre}`} onClick={() => ir(1)}>
        ▶
      </button>
    </div>
  );
}
