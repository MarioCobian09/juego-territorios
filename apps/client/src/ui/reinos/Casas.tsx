import type { CartaReino, EstadoReinos, PlayerColor, PlayerId } from "@territorios/shared";
import { coronasDe } from "../../sesion/comun/reinos";
import { infoColor } from "../colores";
import { NaipeChico } from "./Cartas";
import { Glifo } from "./Glifo";

export interface Casa {
  id: PlayerId;
  nombre: string;
  color: PlayerColor;
  caida: boolean;
}

/**
 * Los estandartes de cada casa, colgados arriba: coronas, oro y sus dos cartas (tapadas hasta que se dan la
 * vuelta). El de quien juega baja y se enciende; el primero de la ronda lleva el cuerno.
 */
export function Casas({
  casas,
  tablero,
  activa,
  mia,
  jugadas,
}: {
  casas: readonly Casa[];
  tablero: EstadoReinos;
  activa: PlayerId | null;
  mia: PlayerId;
  /** Cartas ya descubiertas de cada casa en esta ronda. */
  jugadas: Record<PlayerId, readonly CartaReino[]>;
}) {
  const enRonda = tablero.fase === "cartas" || tablero.fase === "ordenes";
  return (
    <ul className="rn-casas" aria-label="Casas">
      {casas.map((c) => {
        const j = tablero.jugadores[c.id];
        const coronas = coronasDe(tablero, c.id);
        const vistas = jugadas[c.id] ?? [];
        const conCartas = enRonda && !c.caida && (tablero.fase === "ordenes" || j?.listo === true);
        return (
          <li
            key={c.id}
            data-jugador={c.id}
            className={`rn-casa${c.id === activa ? " activa" : ""}${c.id === mia ? " mia" : ""}${c.caida ? " caida" : ""}`}
            style={{ "--c": infoColor(c.color).css } as React.CSSProperties}
            aria-current={c.id === activa ? "true" : undefined}
            aria-label={`${c.nombre}: ${coronas} de ${tablero.objetivo} coronas, ${j?.oro ?? 0} monedas`}
          >
            <span className="rn-pano" aria-hidden="true">
              <b className="rn-nombre">{c.nombre}</b>
              <span key={coronas} className="rn-coronas">
                <Glifo de="corona" />
                {coronas}
                <small>/{tablero.objetivo}</small>
              </span>
              <span key={`o${j?.oro}`} className="rn-oro">
                <Glifo de="moneda" />
                {j?.oro ?? 0}
              </span>
            </span>
            {tablero.primero === c.id && <i className="rn-primero" aria-hidden="true" />}
            {conCartas && (
              <span className="rn-par" aria-hidden="true">
                <NaipeChico carta={vistas[0] ?? null} />
                <NaipeChico carta={vistas[1] ?? null} />
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
