// Enlace de invitación y apodo (SPEC-UX-001 §8 y CA-8): el código de sala viaja en `?sala=` y el
// apodo se recuerda en `localStorage`. Nada de esto toca la red.

/** Símbolos de un código de sala (plan de la Fase 2, D5): 31, sin ambiguos (ni 0, 1, I, L, O). */
export const ALFABETO_CODIGO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const LONGITUD_CODIGO = 6;

const FORMATO_CODIGO = new RegExp(`^[${ALFABETO_CODIGO}]{${LONGITUD_CODIGO}}$`);

/**
 * Lo que se escribe o se pega en la casilla del código, listo para mostrar: si es un enlace con
 * `sala=`, toma el código; quita espacios y guiones, pasa a mayúsculas y corta a 6. No descarta
 * letras ambiguas: un código con `O` o `1` se ve tal cual y `esCodigoValido` lo rechaza.
 */
export function normalizarCodigo(texto: string): string {
  const enlace = /[?&]sala=([^&#\s]*)/i.exec(texto);
  const base = enlace ? (enlace[1] as string) : texto;
  return base
    .replace(/[\s-]+/g, "")
    .toUpperCase()
    .slice(0, LONGITUD_CODIGO);
}

/** ¿Tiene el formato de un código de sala (ya normalizado)? */
export function esCodigoValido(codigo: string): boolean {
  return FORMATO_CODIGO.test(codigo);
}

/** El código de `?sala=` de una dirección (`location.search`), o null si falta o está mal formado. */
export function codigoDeUrl(search: string): string | null {
  const crudo = new URLSearchParams(search).get("sala");
  if (crudo === null) return null;
  const codigo = normalizarCodigo(crudo);
  return esCodigoValido(codigo) ? codigo : null;
}

/**
 * `PUBLIC_URL` del servidor (SPEC-ARQ-004 §3): el servidor la inyecta en `index.html` como
 * `<meta name="public-url">`. Sin ella (o con un valor que no es http/https) es null.
 */
export function urlPublicaConfigurada(
  doc: Pick<Document, "querySelector"> = document,
): string | null {
  const valor = doc.querySelector('meta[name="public-url"]')?.getAttribute("content")?.trim();
  if (!valor || !/^https?:\/\//i.test(valor)) return null;
  return valor.replace(/\/+$/, "");
}

/** Enlace de invitación a una sala: sobre `PUBLIC_URL` si existe; si no, sobre `location.origin`. */
export function enlaceDeSala(
  codigo: string,
  loc: { origin: string; pathname: string } = window.location,
  publica: string | null = urlPublicaConfigurada(),
): string {
  return `${publica ?? loc.origin}${loc.pathname}?sala=${codigo}`;
}

/** Pone (o quita, con null) `?sala=` en la dirección sin recargar: así recargar reentra a la sala. */
export function fijarSalaEnUrl(codigo: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (codigo === null) url.searchParams.delete("sala");
    else url.searchParams.set("sala", codigo);
    window.history.replaceState(window.history.state, "", url);
  } catch {
    /* sin historial (entorno raro): la sala funciona igual, solo no se puede recargar */
  }
}

const CLAVE_APODO = "territorios:apodo";

/** El apodo recordado (vacío si no hay o no se puede leer). */
export function leerApodo(): string {
  try {
    return localStorage.getItem(CLAVE_APODO) ?? "";
  } catch {
    return "";
  }
}

export function guardarApodo(apodo: string): void {
  try {
    localStorage.setItem(CLAVE_APODO, apodo);
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}
