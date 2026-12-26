import { conColor } from "../colores";
import type { CartaReino, EstadoReinos, PlayerId } from "@territorios/shared";
import { coronasDe } from "../../sesion/comun/reinos";
import { NaipeChico } from "./Cartas";
import { Glifo } from "./Glifo";

export interface Casa {
  id: PlayerId;
  nombre: string;
  css: string;
  /** Un ejército mercenario: no compite por las coronas. */
  suelto: boolean;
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
  const enRonda =
    tablero.fase === "cartas" || tablero.fase === "mando" || tablero.fase === "ordenes";
  return (
    <ul className={`rn-casas${casas.length > 4 ? " muchas" : ""}`} aria-label="Casas">
      {casas.map((c) => {
        const j = tablero.jugadores[c.id];
        const coronas = coronasDe(tablero, c.id);
        const vistas = jugadas[c.id] ?? [];
        const conCartas = enRonda && !c.caida && (tablero.fase !== "cartas" || j?.listo === true);
        return (
          <li
            key={c.id}
            data-jugador={c.id}
            className={`rn-casa${c.id === activa ? " activa" : ""}${c.id === mia ? " mia" : ""}${c.caida ? " caida" : ""}`}
            style={conColor(c.css)}
            aria-current={c.id === activa ? "true" : undefined}
            aria-label={`${c.nombre}: ${coronas} ${c.suelto ? "" : `de ${tablero.objetivo} `}coronas, ${j?.oro ?? 0} monedas`}
          >
            <span className="rn-pano" aria-hidden="true">
              <b className="rn-nombre">{c.nombre}</b>
              <span key={coronas} className="rn-coronas">
                <Glifo de={c.suelto ? "mercenario" : "corona"} />
                {coronas}
                {!c.suelto && <small>/{tablero.objetivo}</small>}
              </span>
              {!c.suelto && (
                <span className="rn-pista">
                  {Array.from({ length: tablero.objetivo }, (_, i) => (
                    <i key={i} className={i < coronas ? "lleno" : ""} />
                  ))}
                </span>
              )}
              <span key={`o${j?.oro}`} className="rn-oro">
                <Glifo de="moneda" />
                {j?.oro ?? 0}
              </span>
            </span>
            {tablero.primero === c.id && <Glifo de="cuerno" className="rn-primero" />}
            {tablero.mando[c.id] !== undefined && (
              <span
                key={tablero.mando[c.id]}
                className="rn-mando"
                style={
                  {
                    "--c": casas.find((x) => x.id === tablero.mando[c.id])?.css,
                  } as React.CSSProperties
                }
              />
            )}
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
