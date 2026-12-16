// Tablas del modo «Reinos» (SPEC-REG-004 §3): precios, ciudades y baraja.
import type { TerritoryId } from "../protocol/tipos";
import type { CartaReino, Tropa, Unidad } from "./tipos";

export const MAPA_REINOS = "europa";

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
  c("francia-norte", "París", 3, "caballeria"),
  c("espana-norte", "Madrid", 3, "lacayos"),
  c("italia-sur", "Roma", 4, "corona"),
  c("alemania-norte", "Berlín", 4, "maniobra"),
  c("suecia", "Estocolmo", 3, "botin"),
  c("turquia", "Constantinopla", 3, "asedio"),
  c("ucrania-oeste", "Kiev", 3, "reclutar"),
  c("irlanda", "Dublín", 2),
  c("alpes", "Zúrich", 2),
  c("hungria", "Buda", 3),
  c("polonia", "Varsovia", 2),
  c("grecia", "Atenas", 2),
  c("rusia-oeste", "Moscú", 2),
  c("portugal", "Lisboa", 2),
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

/** Coronas para ganar y ciudades iniciales de cada jugador según cuántos sean. */
export function reparto(jugadores: number): { objetivo: number; ciudades: number } {
  if (jugadores === 2) return { objetivo: 10, ciudades: 3 };
  if (jugadores === 3) return { objetivo: 8, ciudades: 2 };
  return { objetivo: 7, ciudades: 1 };
}
