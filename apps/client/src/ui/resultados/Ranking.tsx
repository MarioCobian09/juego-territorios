import type { PlayerColor, PlayerId } from "@territorios/shared";
import { Jugador } from "./Jugador";

export interface Fila {
  id: PlayerId;
  nombre: string;
  color: PlayerColor;
  eliminado: boolean;
  territorios: number;
  ejercitos: number;
  /** Solo en el modo Reinos. */
  coronas?: number;
  mision?: { texto: string; cumplida: boolean };
}

/** Clasificación final. Tocar a un jugador resalta sus territorios en el mapa. */
export function Ranking({
  filas,
  elegido,
  alElegir,
}: {
  filas: readonly Fila[];
  elegido: PlayerId | null;
  alElegir: (id: PlayerId) => void;
}) {
  const reinos = filas.some((f) => f.coronas !== undefined);
  return (
    <div className="tabla-envoltura">
      <table className="ranking">
        <caption className="solo-lector">Territorios y ejércitos por jugador</caption>
        <thead>
          <tr>
            <th scope="col">Jugador</th>
            {reinos && <th scope="col">Coronas</th>}
            <th scope="col">Territorios</th>
            <th scope="col">Ejércitos</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.id} className={f.id === elegido ? "elegida" : undefined}>
              <th scope="row">
                <button
                  type="button"
                  className="ranking-jugador"
                  aria-pressed={f.id === elegido}
                  onClick={() => alElegir(f.id)}
                >
                  <Jugador color={f.color} nombre={f.nombre} />
                  {f.eliminado ? " (eliminado)" : ""}
                </button>
                {f.mision && (
                  <span className={`ranking-mision${f.mision.cumplida ? " cumplida" : ""}`}>
                    <span aria-label={f.mision.cumplida ? "Cumplida:" : "Sin cumplir:"}>
                      {f.mision.cumplida ? "✓" : "✗"}
                    </span>{" "}
                    {f.mision.texto}
                  </span>
                )}
              </th>
              {reinos && <td>{f.coronas ?? 0}</td>}
              <td>{f.territorios}</td>
              <td>{f.ejercitos}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
