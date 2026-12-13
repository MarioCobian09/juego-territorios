import type { Vista } from "../../sesion/tipos";
import { continentesDelMapa } from "../../sesion/comun/continentes";
import { infoColor } from "../colores";

/** Estado público de cada jugador: territorios, ejércitos y cartas (solo cuántas). Eliminados atenuados. */
export function PanelJugadores({ vista, actual }: { vista: Vista; actual?: string }) {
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
  const continentes = continentesDelMapa(vista.publico.config.mapId);
  const miNombre = vista.yo;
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
                  {p.substitute === "bot" && " · juega un bot"}
                  {p.substitute === "skip" && " · se saltan sus turnos"}
                  {p.substitute === undefined &&
                    !p.isBot &&
                    p.connection !== "connected" &&
                    " · sin conexión"}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {continentes.length > 0 && (
        <>
          <h2 className="panel-subtitulo">Bonos por continente</h2>
          <p className="detalle">
            Controla todos sus territorios al inicio de tu turno y recibes el bono.
          </p>
          <ul className="lista-plana bonos-lista">
            {continentes.map((c) => {
              const mios = c.territorios.filter(
                (t) => territories[t.id]?.owner === miNombre,
              ).length;
              return (
                <li key={c.id} className="bono-fila">
                  <details>
                    <summary>
                      <span
                        className="bono-punto"
                        aria-hidden="true"
                        style={c.color ? { background: c.color } : undefined}
                      />
                      <strong>{c.nombre}</strong> · +{c.bono}
                      <span className="detalle">
                        {" "}
                        ({mios}/{c.territorios.length} tuyos)
                      </span>
                    </summary>
                    <p className="detalle">
                      {c.territorios
                        .map((t) =>
                          territories[t.id]?.owner === miNombre ? `✓ ${t.nombre}` : t.nombre,
                        )
                        .join(" · ")}
                    </p>
                  </details>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
