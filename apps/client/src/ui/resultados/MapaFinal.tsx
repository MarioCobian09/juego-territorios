import { useMemo } from "react";
import type { PlayerId, PublicGameState, TerritoryId } from "@territorios/shared";
import { MapView } from "../../mapa/MapView";
import type { EstadoMapa } from "../../mapa/tipos";
import { COLOR_NEUTRAL, infoColor } from "../colores";
import { planVacio } from "../reinos/flujo";
import { marcasReinos } from "../reinos/marcas";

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
  const estado = useMemo<EstadoMapa>(() => {
    let r: EstadoMapa = {};
    if (publico.reinos) {
      r = marcasReinos({
        tablero: publico.reinos,
        colorDe: (p) => publico.players[p]?.color ?? "red",
        tocables: null,
        plan: planVacio(),
        yo: "",
        cobrando: false,
      });
    } else {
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
    }
    if (elegido !== null) {
      for (const [id, t] of Object.entries(publico.territories)) {
        const marca = r[id];
        if (marca && t.owner !== elegido) r[id] = { ...marca, resaltado: "atenuado" };
      }
    }
    return r;
  }, [publico, elegido]);
  const tocar = (t: TerritoryId | null) => {
    const dueno = t === null ? null : (publico.territories[t]?.owner ?? null);
    alElegir(dueno !== null && publico.players[dueno] ? dueno : null);
  };
  return <MapView mapaId={mapa} estado={estado} onToque={tocar} llenar margenMar={0.3} />;
}
