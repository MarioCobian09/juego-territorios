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
  alCambiarDados,
}: {
  vista: Vista;
  /** Quien tiene ahora la decisión (jugador de turno o de colocación). */
  actual: string;
  alTerminarTurno: () => void;
  /** Cambia en vivo cómo se eligen los dados del defensor (sin él, el modo no lo usa). */
  alCambiarDados?: (modo: "auto-max" | "defender-chooses") => void;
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
      {alCambiarDados && (
        <label className="campo">
          Dados del defensor (en vivo)
          <select
            value={vista.publico.config.defenderDice}
            onChange={(e) => alCambiarDados(e.target.value as "auto-max" | "defender-chooses")}
          >
            <option value="auto-max">Siempre el máximo (2 si puede)</option>
            <option value="defender-chooses">El defensor elige (1 o 2)</option>
          </select>
        </label>
      )}
      <p className="detalle">
        El servidor coloca o juega por esa persona lo que le falte y pasa el turno al siguiente.
      </p>
    </section>
  );
}
