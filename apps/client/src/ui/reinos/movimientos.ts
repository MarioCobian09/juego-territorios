// Lo que se mueve sobre el mapa con cada suceso (marchas, «+n») y las flechas de lo que se está ordenando.
import type { EstadoReinos, PlayerId, SucesoReinos, TerritoryId } from "@territorios/shared";
import type { Flecha } from "../../mapa/flechas";
import { cuantas } from "../../sesion/comun/reinos";
import { esExpansion, modoDe, origenAsalto, type Plan } from "./flujo";
import { columna } from "./figuras";

/** La tropa que marcha, en columna: las mejores unidades van delante. */
export function marchaDe(
  s: SucesoReinos | null,
  clave: number,
  cssDe: (p: PlayerId) => string,
): { clave: number; desde: TerritoryId; hasta: TerritoryId; glifo: string } | null {
  if (s?.tipo !== "EXPANSION" && s?.tipo !== "MANIOBRA") return null;
  const glifo = columna(s.tropas, cssDe(s.jugador));
  return { clave, desde: s.desde, hasta: s.a, glifo };
}

/** El «+n» que sube de un territorio cuando le llega tropa nueva. */
export function llegadaDe(
  s: SucesoReinos | null,
  clave: number,
): { clave: number; id: TerritoryId; n: number } | null {
  switch (s?.tipo) {
    case "FORTIFICA":
      return { clave, id: s.territorio, n: s.cuantos };
    case "TRIBUTO": {
      const r = s.regalos[0];
      return r ? { clave, id: r.territorio, n: cuantas(r.tropas) } : null;
    }
    case "COMPRA": {
      const id = s.compras.find((c) => c.que !== "castillo")?.territorio;
      if (id === undefined) return null;
      const n = s.compras
        .filter((c) => c.que !== "castillo" && c.territorio === id)
        .reduce((x, c) => x + c.cantidad, 0);
      return { clave, id, n };
    }
    default:
      return null;
  }
}

export function flechasDe(e: EstadoReinos, p: PlayerId, plan: Plan): Flecha[] {
  if (modoDe(e, plan) === "asalto" && plan.sitio !== null) {
    const desde = origenAsalto(e, p, plan.sitio);
    return desde === null ? [] : [{ desde, hasta: plan.sitio, tipo: "apunta" }];
  }
  const desde = plan.desde;
  if (desde === null) return [];
  return plan.envios.map((x) => ({
    desde,
    hasta: x.a,
    tipo: esExpansion(e, p, x.a) ? "apunta" : "mueve",
  }));
}
