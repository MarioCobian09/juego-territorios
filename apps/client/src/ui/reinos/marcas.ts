// Qué dibuja el mapa en el modo Reinos: figuras de la tropa, ciudades con su corona, castillos, estandartes de quien
// asedia y adornos del mar. Función pura del tablero que se está viendo.
import type { EstadoReinos, PlayerColor, PlayerId, TerritoryId, Tropa } from "@territorios/shared";
import type { EstadoMapa, ResaltadoMapa } from "../../mapa/tipos";
import { CIUDADES, ciudadDe, cuantas, esMercenario, valorTributo } from "../../sesion/comun/reinos";
import { infoColor } from "../colores";
import type { Plan, Tocables } from "./flujo";
import { figuras } from "./figuras";
import { glifoSvg, type NombreGlifo } from "./glifos";

/** Colores de los dos ejércitos mercenarios. */
const COLOR_MERCENARIO: Record<string, string> = { neutral: "#8d8f8a", neutral2: "#54606b" };
export const COLOR_NEUTRAL = "#8d8f8a";

/** Color de un ejército: el del jugador o el de los mercenarios. */
export const colorDeEjercito = (
  p: PlayerId | null,
  colorDe: (p: PlayerId) => PlayerColor,
): string =>
  p === null || esMercenario(p)
    ? (COLOR_MERCENARIO[p ?? ""] ?? COLOR_NEUTRAL)
    : infoColor(colorDe(p)).css;
const PERGAMINO = "#ead9ab";

/** El blanco y el negro se pierden en el pergamino si se apagan como los demás. */
const FUERZA: Record<string, number> = {
  [infoColor("lime").css]: 92,
  [infoColor("brown").css]: 78,
};

/** Color de acuarela: el del jugador, apagado sobre el pergamino. */
export const acuarela = (css: string): string =>
  `color-mix(in srgb, ${css} ${FUERZA[css] ?? 62}%, ${PERGAMINO})`;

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

/** Corona de una ciudad con su valor en monedas: dorada en las mayores, negra en las demás. */
function corona(mayor: boolean, valor: number): string {
  return (
    `<g class="rn-corona${mayor ? "" : " negra"}">${glifoSvg(mayor ? "corona" : "coronaNegra", -48, -47, 31)}` +
    `<text text-anchor="middle" x="-32.5" y="-22.5">${valor}</text></g>`
  );
}

/** Letrero de una ciudad: caserío o castillo, nombre, corona y, si es mayor, su ventaja. */
function letrero(t: TerritoryId, castillo: boolean, color: string): string {
  const c = ciudadDe(t);
  if (!c && !castillo) return "";
  const dibujo = glifoSvg(castillo ? "castillo" : "ciudad", -17, -49, 34, color);
  if (!c) return dibujo;
  const ventaja = c.ventaja ? glifoSvg(DIBUJO_VENTAJA[c.ventaja] ?? "moneda", 20, -41, 17) : "";
  return (
    `${dibujo}${corona(c.ventaja !== null, c.valor)}` +
    `${c.ventaja ? '<circle class="rn-ventaja" cx="28.5" cy="-32.5" r="11"/>' : ""}${ventaja}` +
    `<text class="rn-ciudad" text-anchor="middle" y="29">${c.nombre}</text>`
  );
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
    const color = colorDeEjercito(x.dueno, d.colorDe);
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
    const nuevas: Partial<Tropa> = {};
    for (const c of compras) if (c.que !== "castillo") nuevas[c.que] = c.cantidad;
    const obra = compras.some((c) => c.que === "castillo");
    let adorno = letrero(t, x.castillo || obra, libre ? "#9a5b34" : color);
    const suyas = figuras(x.tropas, color, nuevas);
    adorno += suyas.svg;
    if (x.disputa) {
      // Quien asedia acampa a la izquierda, con las espadas en medio.
      const c = colorDeEjercito(x.disputa.jugador, d.colorDe);
      const ellas = figuras(x.disputa.tropas, c);
      const medio = (suyas.ancho + ellas.ancho) / 2;
      adorno +=
        `<g transform="translate(${-medio - 14} 0)"><g class="rn-disputa">${ellas.svg}</g></g>` +
        glifoSvg("espadas", -suyas.ancho / 2 - 17, -11, 20);
    }
    if (d.cobrando && tocables?.elegibles.includes(t)) {
      adorno +=
        `<g class="rn-recaudo" transform="translate(0 -62)"><circle r="13"/>` +
        `<text text-anchor="middle" y="5">${valorTributo(e, d.yo, t)}</text></g>`;
    }
    estado[t] = {
      color,
      relleno: libre ? PERGAMINO : acuarela(color),
      ejercitos: cuantas(x.tropas),
      emblema: "",
      sinInsignia: libre,
      adorno,
      ...(resaltado ? { resaltado } : {}),
    };
  }
  return estado;
}

/** ¿Qué ciudad da esta ventaja? Para la ficha que explica una ciudad. */
export const ciudadesConVentaja = () => CIUDADES.filter((c) => c.ventaja !== null);
