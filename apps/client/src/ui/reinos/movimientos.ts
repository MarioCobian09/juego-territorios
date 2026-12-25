// Lo que se mueve sobre el mapa con cada suceso (marchas, «+n») y las flechas de lo que se está ordenando.
import type { EstadoReinos, PlayerId, SucesoReinos, TerritoryId } from "@territorios/shared";
import { dur } from "../../estado/velocidad";
import type { Flecha } from "../../mapa/flechas";
import type { GestaMapa } from "../../mapa/tipos";
import { caminoManiobra, cuantas, duracionSuceso, UNIDADES } from "../../sesion/comun/reinos";
import { CAMBIA_EN } from "./cola";
import { esExpansion, modoDe, origenAsalto, type Plan } from "./flujo";
import { columna, enColumna, type Retrato } from "./figuras";

/** Lo que se ve en 3D sobre el mapa: la tropa que marcha, la catapulta o el castillo que se levanta. */
export function gestaDe(
  s: SucesoReinos | null,
  clave: number,
  /** El tablero de antes, para saber por dónde pasa. */
  e: EstadoReinos,
  cssDe: (p: PlayerId) => string,
  retrato?: Retrato,
): GestaMapa | null {
  if (s === null) return null;
  const total = dur(duracionSuceso(s));
  switch (s.tipo) {
    case "EXPANSION":
    case "MANIOBRA": {
      const color = cssDe(s.jugador);
      return {
        tipo: "marcha",
        clave,
        color,
        // Llega un instante después de que el tablero la cuente: no hay hueco entre una y otra.
        ms: total * ((CAMBIA_EN[s.tipo] ?? 1) + 0.05),
        por: s.tipo === "MANIOBRA" ? caminoManiobra(e, s.jugador, s.desde, s.a) : [s.desde, s.a],
        tropa: enColumna(s.tropas),
        glifo: columna(s.tropas, color, retrato),
      };
    }
    case "ASALTO":
      return {
        ...{ tipo: "asedio", clave, color: cssDe(s.jugador), ms: total, desde: s.desde, a: s.a },
        piedras: s.dados.map((n) => n >= 3),
      };
    case "COMPRA": {
      const en = s.compras.filter((c) => c.que === "castillo").map((c) => c.territorio);
      return en.length > 0 ? { tipo: "obra", clave, color: cssDe(s.jugador), ms: total, en } : null;
    }
    default:
      return null;
  }
}

/** El tablero que se dibuja: la tropa que va de camino ya no está en su territorio. */
export function sinLosQueMarchan(
  e: EstadoReinos,
  s: SucesoReinos | null,
  cambiado: boolean,
): EstadoReinos {
  if (cambiado || (s?.tipo !== "EXPANSION" && s?.tipo !== "MANIOBRA")) return e;
  const x = e.casillas[s.desde];
  if (!x) return e;
  const tropas = { ...x.tropas };
  for (const u of UNIDADES) tropas[u] = Math.max(0, tropas[u] - s.tropas[u]);
  return { ...e, casillas: { ...e.casillas, [s.desde]: { ...x, tropas } } };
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
