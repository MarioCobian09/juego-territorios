// Lo que hay que saber del modo Reinos, dicho una sola vez: lo usan el tutorial, el letrero y el libro.
import type { Compra, EstadoReinos, JugadaReinos, Unidad } from "@territorios/shared";
import { ciudadDe, PRECIO, PRECIO_CASTILLO, PRECIO_CORONA } from "../../sesion/comun/reinos";
import type { NombreGlifo } from "./glifos";

export interface Fila {
  de: NombreGlifo;
  texto: string;
}

type Que = Compra["que"];
export const NOMBRE_COMPRA: Record<Que, string> = {
  lacayo: "lacayo",
  arquero: "arquero",
  caballeria: "jinete",
  asedio: "catapulta",
  castillo: "castillo",
};
/** Para qué sirve cada cosa que se compra. */
export const PARA_QUE: Record<Que, string> = {
  lacayo: "El barato. Ocupa tierras y cae antes que los demás, así los protege.",
  arquero: "Dispara antes del choque, así quita rivales sin acercarse. Acierta con 5 o 6.",
  caballeria: "El mejor por su precio en batalla: carga antes del choque y acierta con 3 o más.",
  asedio: "Dos dados que aciertan con 3 o más. Sin ella no se ataca un castillo.",
  castillo: "Solo se ataca con catapulta, y quien defiende repite una tirada mala.",
};
const PRECIOS_DE: Record<Que, number> = { ...PRECIO, castillo: PRECIO_CASTILLO };
const conMayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fila = (que: Que, conPrecio: boolean): Fila => {
  const precio = PRECIOS_DE[que];
  const cuesta = conPrecio ? ` (${precio} ${precio === 1 ? "moneda" : "monedas"})` : "";
  return { de: que, texto: `${conMayuscula(NOMBRE_COMPRA[que])}${cuesta}: ${PARA_QUE[que]}` };
};

const TIPOS: readonly Unidad[] = ["lacayo", "arquero", "caballeria", "asedio"];
export const SOLDADOS: readonly Fila[] = TIPOS.map((u) => fila(u, true));

const precio = (que: Que) => PRECIOS_DE[que];
export const PRECIOS: readonly Fila[] = [
  {
    de: "lacayo",
    texto: `Soldados: lacayo ${precio("lacayo")}, arquero ${precio("arquero")}, jinete ${precio("caballeria")}, catapulta ${precio("asedio")}. Van a tus ciudades o castillos.`,
  },
  { de: "castillo", texto: `Castillo, ${PRECIO_CASTILLO}: protege la tierra donde lo pongas.` },
  { de: "corona", texto: `Corona, ${PRECIO_CORONA}: es tuya para siempre. Una por ronda.` },
];

/** Los dibujos de las cartas. */
export const SIGNOS: readonly Fila[] = [
  { de: "espadas", texto: "Conquistar: entrar en una tierra vecina, libre o rival." },
  { de: "bota", texto: "Mover: llevar tropa entre tierras tuyas, a uno o dos pasos." },
  { de: "moneda", texto: "Cobrar: tus tierras unidas te pagan." },
  { de: "castillo", texto: "Comprar: soldados, castillos o una corona." },
  {
    de: "escudo",
    texto: "Con «+», además: lacayos, tiro de catapulta o empezar la próxima ronda.",
  },
];

/** Por qué conviene esa jugada, para quien está aprendiendo. */
export function motivo(j: JugadaReinos, e: EstadoReinos): string {
  switch (j.tipo) {
    case "CIUDAD":
      return `${ciudadDe(j.territorio)?.nombre ?? "Esta"}: paga bien y deja a los rivales lejos.`;
    case "EXPANDIR":
      return j.envios.some((x) => e.casillas[x.a]?.dueno !== null)
        ? "Ataca aquí: llevas ventaja."
        : j.envios.some((x) => ciudadDe(x.a))
          ? "Ocupa esta ciudad libre: te da una corona y monedas."
          : "Ocupa esta tierra libre: pagará y te acerca a otra ciudad.";
    case "MANIOBRA":
      return "Acerca tu tropa a donde hace falta.";
    case "TRIBUTO":
      return "Cobra aquí: es donde más te pagan.";
    case "GASTAR":
      return j.corona
        ? "Compra una corona: nadie te la puede quitar."
        : "Compra soldados para tu ciudad más cercana a los rivales.";
    case "FORTIFICAR":
      return "Refuerza esta ciudad: es la que más peligro tiene.";
    case "ASALTO":
      return "Dispara aquí: debilitas al rival sin arriesgar tropa.";
    default:
      return "No hay nada mejor que hacer: toca el cuerno.";
  }
}
export const CONSEJO_CARTAS =
  "Suele ir bien una carta de espadas y otra de monedas. Si un rival está cerca, usa Fortificar.";
export const CONSEJOS: readonly Fila[] = [
  { de: "ciudad", texto: "Al empezar, ocupa ciudades libres: dan corona y monedas sin pelear." },
  { de: "moneda", texto: "Mantén unidas tus tierras: cobras por todas con una sola carta." },
  {
    de: "escudo",
    texto: "Fortificar es para defender: ponlo en la ciudad con más rivales al lado.",
  },
  { de: "caballeria", texto: "Para atacar, compra jinetes. Para aguantar, lacayos y arqueros." },
  { de: "espadas", texto: "Ataca con más tropa que el rival: en los empates gana quien defiende." },
  { de: "corona", texto: "Si te falta una corona para ganar, cómprala: nadie te la puede quitar." },
];

export const RANGOS_BATALLA: readonly Fila[] = [
  { de: "asedio", texto: "Catapultas: 2 dados cada una; con 3 o más cae un rival." },
  { de: "arquero", texto: "Arqueros: 1 dado cada uno; con 5 o 6 cae un rival." },
  { de: "caballeria", texto: "Jinetes: 1 dado cada uno; con 3 o más cae un rival." },
  {
    de: "espadas",
    texto:
      "Choque: se comparan los dados más altos y cae quien saque menos. Si empatan, cae quien ataca.",
  },
];
