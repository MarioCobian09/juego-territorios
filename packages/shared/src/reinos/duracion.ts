// Cuánto dura en pantalla cada cosa que pasa (ms). La pantalla lo usa para animar y el motor para que ni
// los bots ni los plazos corran mientras todavía se está viendo lo anterior.
import type { SucesoReinos } from "./tipos";

/** Entrada y salida de la escena de batalla. */
export const BATALLA_ENTRA_MS = 1500;
export const BATALLA_SALE_MS = 1500;

/** Duración de la tirada `i` de una batalla: las primeras con calma; si se alarga, acelera. */
export const tiradaMs = (i: number): number => (i < 4 ? 1400 : i < 8 ? 800 : 420);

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
      return 1200;
    case "EXPANSION":
      return 1150;
    case "MANIOBRA":
      return 950;
    case "TRIBUTO":
      return 1700;
    case "COMPRA":
      return 1200;
    case "FORTIFICA":
      return 950;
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
