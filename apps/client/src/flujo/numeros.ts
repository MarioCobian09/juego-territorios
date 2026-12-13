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

type Cuentas = Readonly<Record<string, number>>;

/** `a − b` por clave, sin los ceros. */
export function restarMapas(a: Cuentas, b: Cuentas): Record<string, number> {
  const r: Record<string, number> = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const n = (a[k] ?? 0) - (b[k] ?? 0);
    if (n !== 0) r[k] = n;
  }
  return r;
}

/** Las entradas cuya clave cumple `vale`. */
export function filtrar(a: Cuentas, vale: (clave: string) => boolean): Record<string, number> {
  return Object.fromEntries(Object.entries(a).filter(([k]) => vale(k)));
}
