// PRNG determinista con semilla: sfc32, semilla expandida con splitmix32 (ADR-0007).
// El motor solo usa este RNG inyectado; nada de Math.random, Date ni crypto.
import type { Rng, RngState } from "../protocol/tipos";

/** Un paso de splitmix32: avanza el estado y devuelve una palabra de 32 bits sin signo. */
function splitmix32(estado: { x: number }): number {
  estado.x = (estado.x + 0x9e3779b9) >>> 0;
  let z = estado.x;
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
  return (z ^ (z >>> 16)) >>> 0;
}

/** Construye un Rng sobre una copia del estado sfc32 dado, descartando `calentamiento` salidas. */
function desdeEstado(inicial: RngState, calentamiento = 0): Rng {
  let [a, b, c, d] = inicial;

  // Siguiente palabra de 32 bits sin signo de sfc32.
  function siguiente(): number {
    const t = (((a + b) >>> 0) + d) >>> 0;
    d = (d + 1) >>> 0;
    a = (b ^ (b >>> 9)) >>> 0;
    b = (c + (c << 3)) >>> 0;
    c = ((c << 21) | (c >>> 11)) >>> 0;
    c = (c + t) >>> 0;
    return t;
  }

  for (let i = 0; i < calentamiento; i++) siguiente();

  function int(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x1_0000_0000) {
      throw new RangeError(`int: maxExclusive inválido (${maxExclusive})`);
    }
    // Muestreo por rechazo: se descartan los valores del último tramo incompleto para no sesgar.
    const limite = 0x1_0000_0000 - (0x1_0000_0000 % maxExclusive);
    let x = siguiente();
    while (x >= limite) x = siguiente();
    return x % maxExclusive;
  }

  return {
    int,
    die: () => int(6) + 1,
    shuffle<T>(xs: readonly T[]): T[] {
      const copia = [...xs];
      for (let i = copia.length - 1; i > 0; i--) {
        const j = int(i + 1);
        const tmp = copia[i] as T;
        copia[i] = copia[j] as T;
        copia[j] = tmp;
      }
      return copia;
    },
    getState: () => [a, b, c, d],
  };
}

/** Crea un RNG a partir de una semilla (entero de 32 bits sin signo; se normaliza con >>> 0). */
export function createRng(seed: number): Rng {
  const sm = { x: seed >>> 0 };
  const estado: RngState = [splitmix32(sm), splitmix32(sm), splitmix32(sm), splitmix32(sm)];
  return desdeEstado(estado, 12); // 12 vueltas de calentamiento
}

/** Restaura un RNG desde un estado guardado con getState(); continúa la misma secuencia. */
export function restoreRng(state: RngState): Rng {
  return desdeEstado([state[0] >>> 0, state[1] >>> 0, state[2] >>> 0, state[3] >>> 0]);
}
