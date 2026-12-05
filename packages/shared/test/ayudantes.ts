// Ayudantes comunes de las pruebas del motor.
import type { Rng } from "../src/index";

/**
 * RNG fijo para pruebas: die() devuelve `dados` en orden y lanza si se agotan;
 * int(n) devuelve `resto % n`; shuffle devuelve una copia sin cambiar el orden.
 */
export function rngFijo(dados: number[], resto = 0): Rng {
  let i = 0;
  return {
    int: (n: number) => resto % n,
    die: () => {
      const valor = dados[i];
      if (valor === undefined) {
        throw new Error(`rngFijo: se agotaron los dados (se pidieron más de ${dados.length})`);
      }
      i++;
      return valor;
    },
    shuffle: <T>(xs: readonly T[]): T[] => [...xs],
    getState: () => [0, 0, 0, 0],
  };
}
