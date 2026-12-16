// Qué dibuja el mapa en el modo Reinos: escudos con la tropa, ciudades, castillos, estandartes de quien
// asedia y adornos del mar. Función pura del tablero que se está viendo.
import type { EstadoReinos, PlayerColor, PlayerId, TerritoryId } from "@territorios/shared";
import type { EstadoMapa, ResaltadoMapa } from "../../mapa/tipos";
import { CIUDADES, ciudadDe, cuantas, valorTributo } from "../../sesion/comun/reinos";
import { infoColor } from "../colores";
import type { Plan, Tocables } from "./flujo";
import { glifoSvg, type NombreGlifo } from "./glifos";

export const COLOR_NEUTRAL = "#8d8f8a";
const PERGAMINO = "#ead9ab";

/** Color de acuarela: el del jugador, apagado sobre el pergamino. */
export const acuarela = (css: string): string => `color-mix(in srgb, ${css} 58%, ${PERGAMINO})`;

/** Lo que da cada ciudad mayor, en dibujo. */
export const DIBUJO_VENTAJA: Record<string, NombreGlifo> = {
  arqueros: "arquero",
  caballeria: "caballeria",
  lacayos: "lacayo",
  corona: "corona",
  maniobra: "bota",
  botin: "cofre",
  asedio: "asedio",
  reclutar: "espadas",
};

const ESCUDO = "M0-15c4 2 9 3 14 3 0 13-3 21-14 27C-11 9-14 1-14-12c5 0 10-1 14-3z";

/** Letrero de una ciudad: caserío, nombre y, si es mayor, su ventaja. */
function letrero(t: TerritoryId, castillo: boolean, color: string): string {
  const c = ciudadDe(t);
  if (!c && !castillo) return "";
  const dibujo = glifoSvg(castillo ? "castillo" : "ciudad", -17, -45, 34, color);
  if (!c) return dibujo;
  const ventaja = c.ventaja ? glifoSvg(DIBUJO_VENTAJA[c.ventaja] ?? "moneda", 15, -38, 15) : "";
  return (
    `${dibujo}${c.ventaja ? '<circle class="rn-ventaja" cx="22.5" cy="-30.5" r="10"/>' : ""}${ventaja}` +
    `<text class="rn-ciudad" text-anchor="middle" y="28">${c.nombre}</text>`
  );
}

/** Unidades especiales bajo el escudo: un dibujito por tipo. */
function especiales(
  tropas: { arquero: number; caballeria: number; asedio: number },
  color: string,
): string {
  const lista = (["arquero", "caballeria", "asedio"] as const).filter((u) => tropas[u] > 0);
  return lista
    .map((u, i) => {
      const x = 15;
      const y = -12 + i * 17;
      return `${glifoSvg(u, x, y - 2, 19, color)}<text class="rn-cuantos" x="${x + 20}" y="${y + 12}">${tropas[u]}</text>`;
    })
    .join("");
}

export interface DatosMarcas {
  tablero: EstadoReinos;
  colorDe(p: PlayerId): PlayerColor;
  tocables: Tocables | null;
  plan: Plan;
  yo: PlayerId;
  /** Cobrando el tributo: cada ciudad enseña lo que daría. */
  cobrando: boolean;
  /** Territorios que se iluminan ahora (lo que se está contando). */
  brillan?: readonly TerritoryId[];
}

export function marcasReinos(d: DatosMarcas): EstadoMapa {
  const estado: EstadoMapa = {};
  const { tablero: e, plan, tocables } = d;
  const elegidos = new Set(
    [plan.desde, plan.sitio, plan.vecino, ...plan.envios.map((x) => x.a)].filter((t) => t !== null),
  );
  for (const [t, x] of Object.entries(e.casillas)) {
    const libre = x.dueno === null;
    const color =
      x.dueno === null || x.dueno === "neutral" ? COLOR_NEUTRAL : infoColor(d.colorDe(x.dueno)).css;
    const resaltado: ResaltadoMapa | undefined =
      elegidos.has(t) || d.brillan?.includes(t)
        ? "seleccionado"
        : tocables?.destinos.includes(t)
          ? "destino"
          : tocables?.elegibles.includes(t)
            ? plan.desde === null
              ? "destino"
              : undefined
            : undefined;
    const compras = plan.compras.filter((c) => c.territorio === t);
    const nuevas = compras.filter((c) => c.que !== "castillo").reduce((n, c) => n + c.cantidad, 0);
    const obra = compras.some((c) => c.que === "castillo");
    let adorno = letrero(t, x.castillo || obra, libre ? "#9a5b34" : color);
    if (!libre) {
      adorno =
        `<path class="rn-escudo" d="${ESCUDO}" style="fill:${color}"/>${especiales(x.tropas, color)}` +
        adorno;
    }
    if (x.disputa) {
      const c = infoColor(d.colorDe(x.disputa.jugador)).css;
      adorno +=
        `<g class="rn-disputa" transform="translate(-27 -4)"><path class="rn-escudo" d="${ESCUDO}" style="fill:${c}"/>` +
        `<text class="rn-numero" text-anchor="middle" y="5">${cuantas(x.disputa.tropas)}</text></g>` +
        glifoSvg("espadas", -23, -26, 19);
    }
    if (d.cobrando && tocables?.elegibles.includes(t)) {
      adorno +=
        `<g class="rn-recaudo" transform="translate(-26 -18)"><circle r="13"/>` +
        `<text text-anchor="middle" y="5">${valorTributo(e, d.yo, t)}</text></g>`;
    }
    estado[t] = {
      color,
      relleno: libre ? PERGAMINO : acuarela(color),
      ejercitos: cuantas(x.tropas),
      emblema: "",
      sinInsignia: libre,
      adorno,
      ...(nuevas > 0 ? { cambio: nuevas } : {}),
      ...(resaltado ? { resaltado } : {}),
    };
  }
  return estado;
}

/** ¿Qué ciudad da esta ventaja? Para la ficha que explica una ciudad. */
export const ciudadesConVentaja = () => CIUDADES.filter((c) => c.ventaja !== null);
