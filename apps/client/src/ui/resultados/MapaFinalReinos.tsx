import { useMemo } from "react";
import type { PlayerId, PublicGameState, TerritoryId } from "@territorios/shared";
import { MapView } from "../../mapa/MapView";
import type { EstadoMapa } from "../../mapa/tipos";
import { ARBOLEDA } from "../reinos/arboleda";
import { useDecorado } from "../reinos/decorado";
import { planVacio } from "../reinos/flujo";
import { colorDeEjercito, marcasReinos } from "../reinos/marcas";
import { useRetratos } from "../reinos/useRetratos";
import "../reinos/reinos.css";

const ANTIGUO = { bosques: ARBOLEDA };

/** El tablero de Reinos como se veía en la partida: ciudades, bosques y tropas en 3D (ADR-0047). */
export function MapaFinalReinos({
  mapa,
  publico,
  apagar,
  tocar,
}: {
  mapa: string;
  publico: PublicGameState;
  /** Atenúa lo que no es de quien se ha elegido. */
  apagar: (e: EstadoMapa) => EstadoMapa;
  tocar: (t: TerritoryId | null) => void;
}) {
  const decorado = useDecorado();
  const tablero = publico.reinos;
  const retrato = useRetratos(
    Object.keys(tablero?.jugadores ?? {}).map((id) =>
      colorDeEjercito(id, (p) => publico.players[p]?.color ?? "red"),
    ),
  );
  const estado = useMemo<EstadoMapa>(
    () =>
      tablero
        ? marcasReinos({
            ...{ tablero, retrato, tocables: null, plan: planVacio(), yo: "", cobrando: false },
            colorDe: (p: PlayerId) => publico.players[p]?.color ?? "red",
          })
        : {},
    [tablero, publico.players, retrato],
  );
  const visto = useMemo(() => apagar(estado), [apagar, estado]);
  return (
    <div className="reinos mapa-reinos">
      <MapView
        mapaId={mapa}
        estado={visto}
        onToque={tocar}
        llenar
        margenMar={0.3}
        decorado={decorado}
        antiguo={ANTIGUO}
      />
    </div>
  );
}
