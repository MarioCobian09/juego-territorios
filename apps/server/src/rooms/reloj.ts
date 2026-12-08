// Reloj inyectable (ADR-0027, D4): el núcleo de la sala nunca usa Date ni setTimeout
// directamente, así las pruebas controlan el tiempo a mano.

export interface Reloj {
  /** Hora actual en ms (época Unix). */
  ahora(): number;
  /** Ejecuta `fn` tras `ms` ms. Devuelve la función que cancela el temporizador. */
  programar(ms: number, fn: () => void): () => void;
}

/** Reloj de producción sobre `Date.now` y `setTimeout`. */
export const relojReal: Reloj = {
  ahora: () => Date.now(),
  programar(ms, fn) {
    const id = setTimeout(fn, Math.max(0, ms));
    return () => clearTimeout(id);
  },
};
