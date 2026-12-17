// Colores de jugador: cada `PlayerColor` del motor tiene una variable CSS de la paleta, un
// nombre en español y un emblema (para no depender solo del color).
import type { CSSProperties } from "react";
import type { PlayerColor } from "@territorios/shared";

export interface InfoColor {
  id: PlayerColor;
  nombre: string;
  /** Variable CSS (`var(--jugador-N)`). */
  css: string;
  emblema: string;
  /** Color del símbolo sobre su color, si el oscuro de siempre no se vería. */
  tinta?: string;
  /** Filo de su círculo en el mapa, si el blanco de siempre no se vería. */
  filo?: string;
}

/** Territorios y ejércitos de nadie. */
export const COLOR_NEUTRAL = "var(--neutral)";

/** En el orden en que el motor asigna los colores (`PlayerColor`). */
export const COLORES: readonly InfoColor[] = [
  { id: "red", nombre: "Azul", css: "var(--jugador-1)", emblema: "●" },
  { id: "blue", nombre: "Rojo", css: "var(--jugador-2)", emblema: "▲" },
  { id: "green", nombre: "Verde", css: "var(--jugador-3)", emblema: "■" },
  { id: "yellow", nombre: "Rosa", css: "var(--jugador-4)", emblema: "◆" },
  { id: "purple", nombre: "Naranja", css: "var(--jugador-5)", emblema: "★" },
  { id: "orange", nombre: "Turquesa", css: "var(--jugador-6)", emblema: "✚" },
  { id: "gold", nombre: "Amarillo", css: "var(--jugador-7)", emblema: "▼", filo: "#13212a" },
  { id: "violet", nombre: "Morado", css: "var(--jugador-8)", emblema: "◐" },
  { id: "brown", nombre: "Negro", css: "var(--jugador-9)", emblema: "◢", tinta: "#f2f4f7" },
  { id: "lime", nombre: "Blanco", css: "var(--jugador-10)", emblema: "◎", filo: "#13212a" },
];

export function infoColor(c: PlayerColor): InfoColor {
  return COLORES.find((x) => x.id === c) ?? (COLORES[0] as InfoColor);
}

/**
 * Estilo de una pieza pintada con el color de un jugador (`--c`): sobre un color muy claro, el texto
 * y los dibujos (`--sobre`) pasan a oscuro y sin sombra. Con `initial` vale lo que diga cada regla,
 * aunque la pieza esté dentro de otra de color claro.
 */
export function conColor(css: string): CSSProperties {
  const filo = COLORES.find((c) => c.css === css)?.filo;
  return {
    "--c": css,
    "--sobre": filo ?? "initial",
    "--sombra": filo ? "none" : "initial",
  } as CSSProperties;
}
