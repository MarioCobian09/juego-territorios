// Colores de jugador: cada `PlayerColor` del motor tiene una variable CSS de la paleta, un
// nombre en español y un emblema (para no depender solo del color).
import type { PlayerColor } from "@territorios/shared";

export interface InfoColor {
  id: PlayerColor;
  nombre: string;
  /** Variable CSS (`var(--jugador-N)`). */
  css: string;
  emblema: string;
}

/** En el orden en que el motor asigna los colores (`PlayerColor`). */
export const COLORES: readonly InfoColor[] = [
  { id: "red", nombre: "Azul", css: "var(--jugador-1)", emblema: "●" },
  { id: "blue", nombre: "Rojo", css: "var(--jugador-2)", emblema: "▲" },
  { id: "green", nombre: "Verde", css: "var(--jugador-3)", emblema: "■" },
  { id: "yellow", nombre: "Rosa", css: "var(--jugador-4)", emblema: "◆" },
  { id: "purple", nombre: "Naranja", css: "var(--jugador-5)", emblema: "★" },
  { id: "orange", nombre: "Celeste", css: "var(--jugador-6)", emblema: "✚" },
  { id: "gold", nombre: "Amarillo", css: "var(--jugador-7)", emblema: "▼" },
  { id: "violet", nombre: "Morado", css: "var(--jugador-8)", emblema: "◐" },
  { id: "brown", nombre: "Café", css: "var(--jugador-9)", emblema: "◢" },
  { id: "lime", nombre: "Lima", css: "var(--jugador-10)", emblema: "◎" },
];

export function infoColor(c: PlayerColor): InfoColor {
  return COLORES.find((x) => x.id === c) ?? (COLORES[0] as InfoColor);
}
