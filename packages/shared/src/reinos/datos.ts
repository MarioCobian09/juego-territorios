// Tablas del modo «Reinos» (SPEC-REG-004 §3): precios, ciudades y baraja.
import type { TerritoryId } from "../protocol/tipos";
import type { CartaReino, Tropa, Unidad } from "./tipos";

export const MAPA_REINOS = "europa";

/** Nombres de los ejércitos mercenarios dentro de `jugadores` y `casillas`. */
export const MERCENARIOS: readonly string[] = ["neutral", "neutral2"];
export const esMercenario = (p: string | null): boolean => p !== null && MERCENARIOS.includes(p);

/** De la más barata a la más cara: también es el orden en que se quitan las bajas. */
export const UNIDADES: readonly Unidad[] = ["lacayo", "arquero", "caballeria", "asedio"];
export const PRECIO: Readonly<Record<Unidad, number>> = {
  lacayo: 1,
  arquero: 2,
  caballeria: 3,
  asedio: 10,
};
export const TOPE: Readonly<Record<Unidad, number>> = {
  lacayo: 35,
  arquero: 12,
  caballeria: 12,
  asedio: 4,
};
export const PRECIO_CASTILLO = 12;
export const PRECIO_CORONA = 10;
export const ORO_INICIAL = 5;

export type Ventaja =
  "arqueros" | "caballeria" | "lacayos" | "corona" | "maniobra" | "botin" | "asedio" | "reclutar";

export interface Ciudad {
  territorio: TerritoryId;
  nombre: string;
  valor: number;
  /** Solo las ciudades mayores tienen ventaja, y en ellas se empieza. */
  ventaja: Ventaja | null;
}

const c = (
  territorio: string,
  nombre: string,
  valor: number,
  ventaja: Ventaja | null = null,
): Ciudad => ({ territorio, nombre, valor, ventaja });

export const CIUDADES: readonly Ciudad[] = [
  c("inglaterra", "Londres", 3, "arqueros"),
  c("francia", "París", 3, "caballeria"),
  c("castilla", "Madrid", 3, "lacayos"),
  c("roma", "Roma", 4, "corona"),
  c("sajonia", "Berlín", 4, "maniobra"),
  c("suecia", "Estocolmo", 3, "botin"),
  c("turquia", "Constantinopla", 3, "asedio"),
  c("kiev", "Kiev", 2, "reclutar"),
  c("irlanda", "Dublín", 2),
  c("suabia", "Zúrich", 2),
  c("hungria", "Buda", 3),
  c("polonia", "Varsovia", 2),
  c("grecia", "Atenas", 2),
  c("novgorod", "Nóvgorod", 4),
  c("argelia", "Bugía", 3),
];

const POR_TERRITORIO = new Map(CIUDADES.map((x) => [x.territorio, x]));
export const ciudadDe = (t: TerritoryId): Ciudad | undefined => POR_TERRITORIO.get(t);

/** Baraja de cada jugador (SPEC-REG-004 §3.5): se juega entera cada 4 rondas. */
export const BARAJA: readonly CartaReino[] = [
  "fortificar",
  "fortificar",
  "asalto",
  "doble",
  "doble",
  "tributo",
  "tributo",
  "rey",
];

/** ¿La carta es de dinero (tributo / gasto) o de tropas (expansión / maniobra)? */
export const esDeOro = (x: CartaReino): boolean => x === "tributo" || x === "rey";

export const tropaVacia = (): Tropa => ({ lacayo: 0, arquero: 0, caballeria: 0, asedio: 0 });
export const tropa = (t: Partial<Tropa>): Tropa => ({ ...tropaVacia(), ...t });
export const cuantas = (t: Tropa): number => t.lacayo + t.arquero + t.caballeria + t.asedio;

export interface Reparto {
  /** Coronas para ganar. */
  objetivo: number;
  /** Ciudades que elige cada jugador, con cuántos lacayos cada una y cuántas con castillo. */
  ciudades: number;
  lacayos: number;
  castillos: number;
  /** Ejércitos mercenarios y ciudades mayores de cada uno. */
  mercenarios: number;
  suyas: number;
}

/** Preparación según cuántos jueguen (SPEC-REG-004 §3.1 y §3.10). */
export function reparto(jugadores: number): Reparto {
  if (jugadores === 2) {
    return { objetivo: 10, ciudades: 3, lacayos: 5, castillos: 2, mercenarios: 2, suyas: 1 };
  }
  if (jugadores === 3) {
    return { objetivo: 8, ciudades: 2, lacayos: 5, castillos: 1, mercenarios: 1, suyas: 2 };
  }
  return { objetivo: 7, ciudades: 1, lacayos: 10, castillos: 1, mercenarios: 0, suyas: 0 };
}
