import { useMemo } from "react";
import type { GameEvent, PublicGameState } from "@territorios/shared";
import { estadisticasDe } from "../sesion/comun/cronica";
import { infoColor } from "./colores";

const decimal = (n: number): string => n.toFixed(1).replace(".", ",");

/** Estadísticas de la partida por jugador, en el orden de `orden`. */
export function Estadisticas({
  eventos,
  jugadores,
  orden,
}: {
  eventos: readonly GameEvent[];
  jugadores: PublicGameState["players"];
  orden: readonly string[];
}) {
  const datos = useMemo(
    () => estadisticasDe(eventos, Object.keys(jugadores)),
    [eventos, jugadores],
  );
  return (
    <div className="tabla-envoltura estadisticas">
      <table>
        <caption>Estadísticas de la partida</caption>
        <thead>
          <tr>
            <th scope="col">Jugador</th>
            <th scope="col">Conquistas</th>
            <th scope="col">Perdidos</th>
            <th scope="col">Bajas causadas</th>
            <th scope="col">Bajas sufridas</th>
            <th scope="col">Media de dados</th>
            <th scope="col">Canjes</th>
            <th scope="col">Máximo de territorios</th>
          </tr>
        </thead>
        <tbody>
          {orden.map((id) => {
            const j = jugadores[id];
            const e = datos[id];
            if (!j || !e) return null;
            const c = infoColor(j.color);
            return (
              <tr key={id}>
                <th scope="row">
                  <span className="jugador-etiqueta" style={{ color: c.css }} aria-hidden="true">
                    {c.emblema}
                  </span>{" "}
                  {j.name}
                </th>
                <td>{e.conquistas}</td>
                <td>{e.perdidos}</td>
                <td>{e.bajasCausadas}</td>
                <td>{e.bajasSufridas}</td>
                <td>{e.dados > 0 ? decimal(e.sumaDados / e.dados) : "—"}</td>
                <td>{e.canjes}</td>
                <td>{e.maximoTerritorios}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
