import type { Vista } from "../../sesion/tipos";
import { infoColor } from "../colores";

/** Estado público de cada jugador: territorios, ejércitos y cartas (solo cuántas). Eliminados atenuados. */
export function PanelJugadores({
  vista,
  actual,
  alTerminarTurno,
}: {
  vista: Vista;
  actual?: string;
  /** Solo para el anfitrión en línea: termina por la fuerza el turno del jugador actual. */
  alTerminarTurno?: () => void;
}) {
  const { players, turnOrder, territories, currentPlayer } = vista.publico;
  const enTurno = actual ?? currentPlayer;
  const resumen = (id: string) => {
    let t = 0;
    let e = 0;
    for (const x of Object.values(territories)) {
      if (x.owner === id) {
        t++;
        e += x.armies;
      }
    }
    return { t, e };
  };
  return (
    <section className="panel-lateral" aria-label="Jugadores">
      <h2>Jugadores</h2>
      <ul className="lista-plana">
        {turnOrder.map((id) => {
          const p = players[id];
          if (!p) return null;
          const c = infoColor(p.color);
          const { t, e } = resumen(id);
          return (
            <li
              key={id}
              className={`jugador-fila${p.eliminated ? " eliminado" : ""}`}
              aria-current={id === enTurno && !p.eliminated ? "true" : undefined}
            >
              <span className="jugador-etiqueta" style={{ color: c.css }}>
                <span aria-hidden="true">{c.emblema}</span> {p.name}
              </span>
              {p.eliminated ? (
                <span className="detalle">eliminado</span>
              ) : (
                <span className="detalle">
                  {t} territorios · {e} ejércitos · {p.cardCount} cartas
                </span>
              )}
              {alTerminarTurno && id === enTurno && !p.eliminated && (
                <button type="button" className="boton boton-secundario" onClick={alTerminarTurno}>
                  Terminar su turno
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
