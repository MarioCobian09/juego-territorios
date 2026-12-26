// Cuánto dura en pantalla cada cosa que pasa (ms). La pantalla lo usa para animar y el motor para que ni
// los bots ni los plazos corran mientras todavía se está viendo lo anterior.
import type { TerritoryId } from "../protocol/tipos";
import { porMar, vecinos } from "./consultas";
import type { SucesoReinos } from "./tipos";

/** Entrada y salida de la escena de batalla. */
export const BATALLA_ENTRA_MS = 1900;
export const BATALLA_SALE_MS = 2800;

/** Duración de la tirada `i` de una batalla: las primeras con calma, para leerlas; si se alarga, acelera. */
export const tiradaMs = (i: number): number => (i < 4 ? 2300 : i < 8 ? 1300 : 550);

/** Una marcha: más larga si hay que embarcar o si cruza varios territorios. */
const marchaMs = (desde: TerritoryId, a: TerritoryId): number =>
  porMar(desde, a) ? 2300 : vecinos(desde).includes(a) ? 1800 : 2200;

export function duracionSuceso(s: SucesoReinos): number {
  switch (s.tipo) {
    case "LISTO":
      return 0;
    case "PUJAS":
    case "MANDO":
      return 2600;
    case "CIUDAD":
      return 1300;
    case "RONDA":
      return 1300;
    case "CARTA":
      return 1500;
    case "EXPANSION":
    case "MANIOBRA":
      return marchaMs(s.desde, s.a);
    case "TRIBUTO":
      return 2400;
    case "COMPRA":
      return s.compras.some((c) => c.que === "castillo") ? 2600 : 2400;
    case "FORTIFICA":
      return 2100;
    case "ASALTO":
      return 2000;
    case "REY":
      return 900;
    case "BATALLA":
      return s.tiradas.reduce((ms, _, i) => ms + tiradaMs(i), BATALLA_ENTRA_MS + BATALLA_SALE_MS);
    case "CORONAS":
      return 1500;
    case "ELIMINADO":
      return 1500;
  }
}
