import { lazy, Suspense, useCallback, useMemo } from "react";
import type { PlayerId, PublicGameState, TerritoryId } from "@territorios/shared";
import { MapView } from "../../mapa/MapView";
import type { EstadoMapa } from "../../mapa/tipos";
import { COLOR_NEUTRAL, infoColor } from "../colores";

const MapaFinalReinos = lazy(() =>
  import("./MapaFinalReinos").then((m) => ({ default: m.MapaFinalReinos })),
);

/** El tablero tal como quedó; solo se puede mover, acercar y tocar a quien tiene cada territorio. */
export function MapaFinal({
  mapa,
  publico,
  elegido,
  alElegir,
}: {
  mapa: string;
  publico: PublicGameState;
  elegido: PlayerId | null;
  alElegir: (id: PlayerId | null) => void;
}) {
  const apagar = useCallback(
    (e: EstadoMapa): EstadoMapa => {
      if (elegido === null) return e;
      const r = { ...e };
      for (const [id, t] of Object.entries(publico.territories)) {
        const marca = r[id];
        if (marca && t.owner !== elegido) r[id] = { ...marca, resaltado: "atenuado" };
      }
      return r;
    },
    [publico.territories, elegido],
  );
  const estado = useMemo<EstadoMapa>(() => {
    const r: EstadoMapa = {};
    for (const [id, t] of Object.entries(publico.territories)) {
      const j = t.owner === null ? undefined : publico.players[t.owner];
      const c = j ? infoColor(j.color) : null;
      r[id] = {
        color: c?.css ?? COLOR_NEUTRAL,
        ejercitos: t.armies,
        emblema: c?.emblema ?? "○",
        ...(c?.filo ? { filo: c.filo } : {}),
      };
    }
    return apagar(r);
  }, [publico, apagar]);
  const tocar = (t: TerritoryId | null) => {
    const dueno = t === null ? null : (publico.territories[t]?.owner ?? null);
    alElegir(dueno !== null && publico.players[dueno] ? dueno : null);
  };
  if (publico.reinos)
    return (
      <Suspense fallback={null}>
        <MapaFinalReinos mapa={mapa} publico={publico} apagar={apagar} tocar={tocar} />
      </Suspense>
    );
  return <MapView mapaId={mapa} estado={estado} onToque={tocar} llenar margenMar={0.3} />;
}
