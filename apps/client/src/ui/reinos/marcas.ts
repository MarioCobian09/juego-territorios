// Qué dibuja el mapa en el modo Reinos: figuras de la tropa, ciudades con su corona, castillos, estandartes de quien
// asedia y adornos del mar. Función pura del tablero que se está viendo.
import type { EstadoReinos, PlayerColor, PlayerId, TerritoryId, Tropa } from "@territorios/shared";
import type { Construido, EstadoMapa, ResaltadoMapa } from "../../mapa/tipos";
import { CIUDADES, ciudadDe, cuantas, esMercenario, valorTributo } from "../../sesion/comun/reinos";
import { infoColor } from "../colores";
import type { Plan, Tocables } from "./flujo";
import { figuras, SIN_RETRATO, type Retrato } from "./figuras";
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

/** El monumento de cada ciudad (`mapa/tres/medieval.ts`) y dónde está en el mapa. */
const MONUMENTO: Record<string, [string, readonly [number, number]]> = {
  inglaterra: ["londres", [395, 515]],
  francia: ["paris", [465, 625]],
  castilla: ["madrid", [280, 850]],
  roma: ["roma", [750, 830]],
  sajonia: ["berlin", [755, 460]],
  suecia: ["estocolmo", [855, 240]],
  turquia: ["constantinopla", [1205, 900]],
  kiev: ["kiev", [1200, 530]],
  irlanda: ["dublin", [235, 435]],
  suabia: ["zurich", [635, 690]],
  hungria: ["buda", [945, 690]],
  polonia: ["varsovia", [990, 500]],
  grecia: ["atenas", [1065, 985]],
  novgorod: ["novgorod", [1175, 250]],
  argelia: ["bugia", [500, 1060]],
};

/** El monumento de un territorio, o vacío si no tiene ciudad. */
export const monumentoDe = (t: TerritoryId): string => MONUMENTO[t]?.[0] ?? "";

/** Al pie de una ciudad: su corona (dorada en las mayores, negra en las demás) con el valor, y su nombre. */
function rotulo(t: TerritoryId, ventaja: boolean): { rotulo: string; anchoRotulo: number } {
  const c = ciudadDe(t);
  if (!c) return { rotulo: "", anchoRotulo: 0 };
  const mayor = c.ventaja !== null;
  // Ancho aproximado de la letra: basta para dejarlo centrado.
  const letras = c.nombre.length * 7.6;
  const x = -(24 + letras) / 2;
  const premio =
    ventaja && c.ventaja
      ? `<circle class="rn-ventaja" cx="${x + letras + 37}" cy="8" r="10.5"/>` +
        glifoSvg(DIBUJO_VENTAJA[c.ventaja] ?? "moneda", x + letras + 28.5, -0.5, 17)
      : "";
  const dibujo =
    `<g class="rn-corona${mayor ? "" : " negra"}" style="--centro:${letras / 2}px">` +
    `${glifoSvg(mayor ? "corona" : "coronaNegra", x, -5, 25)}` +
    `<text text-anchor="middle" x="${x + 12.5}" y="14.5">${c.valor}</text></g>` +
    `<text class="rn-ciudad" x="${x + 27}" y="13">${c.nombre}</text>${premio}`;
  return { rotulo: dibujo, anchoRotulo: 26 + letras };
}

/** La ciudad de un territorio, amurallada si hay castillo; un castillo también puede ir en el campo. */
function construido(
  t: TerritoryId,
  castillo: boolean,
  color: string,
  ventaja: boolean,
): Construido | null {
  if (!ciudadDe(t) && !castillo) return null;
  return {
    que: `${castillo ? "castillo" : "ciudad"}-${monumentoDe(t)}`,
    cerca: MONUMENTO[t]?.[1],
    color,
    ...rotulo(t, ventaja),
    plano: glifoSvg(castillo ? "castillo" : "ciudad", -20, -28, 40, color || "#9a5b34"),
  };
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
  /** Las miniaturas en 3D de la tropa, cuando ya están. */
  retrato?: Retrato;
}

export function marcasReinos(d: DatosMarcas): EstadoMapa {
  const estado: EstadoMapa = {};
  const { tablero: e, plan, tocables, retrato = SIN_RETRATO } = d;
  // Qué ventaja da cada una solo hace falta al elegir ciudad; luego se consulta tocándola.
  const eligiendo = e.fase === "puja" || e.fase === "ciudades";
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
            : // Lo que ahora no sirve se apaga: lo que se puede tocar salta a la vista.
              tocables && tocables.elegibles.length + tocables.destinos.length > 0
              ? "atenuado"
              : undefined;
    const compras = plan.compras.filter((c) => c.territorio === t);
    const nuevas: Partial<Tropa> = {};
    for (const c of compras) if (c.que !== "castillo") nuevas[c.que] = c.cantidad;
    const obra = compras.some((c) => c.que === "castillo");
    const edificio = construido(t, x.castillo || obra, libre ? "" : color, eligiendo);
    const suyas = figuras(x.tropas, color, nuevas, retrato);
    let adorno = suyas.svg;
    if (x.disputa) {
      // Quien asedia acampa a la izquierda, con las espadas en medio.
      const c = colorDeEjercito(x.disputa.jugador, d.colorDe);
      const ellas = figuras(x.disputa.tropas, c, undefined, retrato);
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
      ...(edificio ? { construido: edificio } : {}),
      ...(resaltado ? { resaltado } : {}),
    };
  }
  return estado;
}

/** ¿Qué ciudad da esta ventaja? Para la ficha que explica una ciudad. */
export const ciudadesConVentaja = () => CIUDADES.filter((c) => c.ventaja !== null);
