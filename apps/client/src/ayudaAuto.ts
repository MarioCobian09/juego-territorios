// Ayuda de desarrollo `?auto=1` (documentada en el README). Solo existe en desarrollo
// (`corepack pnpm dev`) o en una compilación hecha con `VITE_PERMITIR_AUTO=1` (la de `corepack pnpm e2e`);
// en la compilación normal el parámetro se ignora.
const permitida = (): boolean =>
  import.meta.env.DEV === true || import.meta.env.VITE_PERMITIR_AUTO === "1";

/** ¿Está activa la ayuda de desarrollo en esta página? */
export function autoActivo(): boolean {
  return (
    permitida() &&
    typeof location !== "undefined" &&
    new URLSearchParams(location.search).get("auto") === "1"
  );
}

/** Semilla fijada con `?auto=1&semilla=N`, o null. */
export function semillaFijada(): number | null {
  if (!autoActivo()) return null;
  const p = new URLSearchParams(location.search);
  if (!p.has("semilla")) return null;
  const n = Number(p.get("semilla"));
  return Number.isInteger(n) && n >= 0 && n < 0x100000000 ? n : null;
}
