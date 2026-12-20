// Ventana «Estadísticas» de la partida en curso: reparto, refuerzo que viene y, con la crónica,
// batallas y suerte con los dados.
import { useMemo } from "react";
import type { GameEvent, PublicGameState } from "@territorios/shared";
import { panoramaDe } from "../../sesion/comun/panorama";
import { infoColor } from "../colores";
import { Estadisticas } from "../Estadisticas";
import "./transicion.css";
import "./estadisticas.css";

export function PanelEstadisticas({
  publico,
  eventos,
  alCerrar,
}: {
  publico: PublicGameState;
  /** Todas las jugadas; null si no se tienen. */
  eventos: readonly GameEvent[] | null;
  alCerrar(): void;
}) {
  const filas = useMemo(() => panoramaDe(publico), [publico]);
  const total = Math.max(1, Object.keys(publico.territories).length);
  return (
    <div
      className="ajustes-velo"
      onClick={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <section className="ajustes estadisticas-vivo" role="dialog" aria-label="Estadísticas">
        <h2>Estadísticas</h2>
        <ul className="panorama">
          {filas.map((f) => {
            const j = publico.players[f.id];
            if (!j) return null;
            const c = infoColor(j.color);
            return (
              <li key={f.id}>
                <span className="panorama-nombre">
                  <span style={{ color: c.css }} aria-hidden="true">
                    {c.emblema}
                  </span>{" "}
                  {j.name}
                </span>
                <span className="panorama-barra" aria-hidden="true">
                  <span style={{ width: `${(100 * f.territorios) / total}%`, background: c.css }} />
                </span>
                <span className="panorama-cifras">
                  {f.territorios} territorios · {f.ejercitos} ejércitos · +{f.refuerzo} al empezar
                </span>
              </li>
            );
          })}
        </ul>
        {eventos === null ? (
          <p>Las batallas no están disponibles en esta partida.</p>
        ) : (
          <Estadisticas eventos={eventos} jugadores={publico.players} orden={publico.turnOrder} />
        )}
        <button type="button" className="boton primario" onClick={alCerrar} autoFocus>
          Cerrar
        </button>
      </section>
    </div>
  );
}
