import type { Vista } from "../../sesion/tipos";
import { infoColor } from "../colores";

/**
 * Herramientas del anfitrión en una partida en línea: ayudar a que la partida avance sin que nadie
 * se quede bloqueando a los demás. Hoy: terminar por la fuerza el turno de quien esté jugando.
 */
export function PanelAnfitrion({
  vista,
  actual,
  alTerminarTurno,
}: {
  vista: Vista;
  /** Quien tiene ahora la decisión (jugador de turno o de colocación). */
  actual: string;
  alTerminarTurno: () => void;
}) {
  const jugador = vista.publico.players[actual];
  const color = jugador ? infoColor(jugador.color) : null;
  return (
    <section className="panel-lateral" aria-label="Panel del anfitrión">
      <h2>Panel del anfitrión</h2>
      <p className="detalle">
        Ahora decide:{" "}
        <strong style={color ? { color: color.css } : undefined}>{jugador?.name ?? "—"}</strong>
      </p>
      <button type="button" className="boton boton-secundario" onClick={alTerminarTurno}>
        Terminar su turno
      </button>
      <p className="detalle">
        El servidor coloca o juega por esa persona lo que le falte y pasa el turno al siguiente.
      </p>
    </section>
  );
}
