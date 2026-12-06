// Utilidades numéricas compartidas por el paso y el reductor.
import type { TerritoryId } from "@territorios/shared";
import type { Vista } from "../sesion/tipos";

/** Entero acotado a [min, max]; un valor no finito (NaN, Infinity) da `min`. */
export function acotar(n: number, min: number, max: number): number {
  const x = Number.isFinite(n) ? Math.trunc(n) : min;
  return Math.max(min, Math.min(max, x));
}

/** Ejércitos de un territorio según la Vista (0 si no existe). */
export function ejercitos(vista: Vista, t: TerritoryId): number {
  return vista.publico.territories[t]?.armies ?? 0;
}
