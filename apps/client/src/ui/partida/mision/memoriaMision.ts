// Quién ya vio la carta de su misión en este navegador, para no repetirla al recargar.
const PREFIJO = "territorios:mision:";

const clave = (partida: string | null, jugador: string): string =>
  `${PREFIJO}${partida ?? "local"}:${jugador}`;

const enMemoria = new Map<string, string>();

export function misionVista(partida: string | null, jugador: string, mision: string): boolean {
  const k = clave(partida, jugador);
  if (enMemoria.get(k) === mision) return true;
  try {
    return localStorage.getItem(k) === mision;
  } catch {
    return false;
  }
}

export function marcarMisionVista(partida: string | null, jugador: string, mision: string): void {
  const k = clave(partida, jugador);
  enMemoria.set(k, mision);
  try {
    localStorage.setItem(k, mision);
  } catch {
    // sin almacenamiento: vale para esta visita
  }
}

/** Partida local nueva: las cartas vuelven a enseñarse. */
export function olvidarMisionesLocales(): void {
  enMemoria.clear();
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(`${PREFIJO}local:`)) localStorage.removeItem(k);
    }
  } catch {
    // sin almacenamiento
  }
}
