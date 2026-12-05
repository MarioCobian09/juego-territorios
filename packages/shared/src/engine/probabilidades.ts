// Probabilidades exactas de batalla (SPEC-UX-003 §4, decisión 6 y Ruling G): programación
// dinámica sobre los estados (atacantes, defensores) con las probabilidades exactas de cada
// tirada, que salen de enumerar una sola vez los 6^k resultados de los dados.
import { resolveBattle } from "./ataque";

/** Un resultado posible de una tirada y su probabilidad. */
export interface ResultadoTirada {
  attackerLosses: number;
  defenderLosses: number;
  p: number;
}

const tiradas = new Map<string, readonly ResultadoTirada[]>();

/**
 * Distribución exacta de las bajas de una tirada de `atacantes` dados (1–3) contra
 * `defensores` dados (1–2). Se calcula una vez enumerando los 6^(k+m) resultados y se memoriza.
 */
export function rollOdds(atacantes: number, defensores: number): readonly ResultadoTirada[] {
  if (![1, 2, 3].includes(atacantes) || ![1, 2].includes(defensores)) {
    throw new RangeError(`rollOdds: dados inválidos (${atacantes} contra ${defensores})`);
  }
  const clave = `${atacantes}v${defensores}`;
  const guardada = tiradas.get(clave);
  if (guardada) return guardada;

  const n = atacantes + defensores;
  const total = 6 ** n;
  const cuentas = new Map<string, ResultadoTirada>();
  const dados = new Array<number>(n).fill(1);
  for (let i = 0; i < total; i++) {
    // `i` en base 6: un valor 1..6 por dado.
    let x = i;
    for (let j = 0; j < n; j++) {
      dados[j] = (x % 6) + 1;
      x = Math.floor(x / 6);
    }
    const r = resolveBattle(dados.slice(0, atacantes), dados.slice(atacantes));
    const k = `${r.attackerLosses}/${r.defenderLosses}`;
    const c = cuentas.get(k) ?? { ...r, p: 0 };
    c.p += 1;
    cuentas.set(k, c);
  }
  // Congelada: la memoria compartida no se puede alterar desde fuera.
  const resultado: readonly ResultadoTirada[] = Object.freeze(
    [...cuentas.values()].map((c) => Object.freeze({ ...c, p: c.p / total })),
  );
  tiradas.set(clave, resultado);
  return resultado;
}

/** ¿Es `x` un entero finito ≥ 0? */
function enteroNoNegativo(x: number): boolean {
  return Number.isSafeInteger(x) && x >= 0;
}

/**
 * Probabilidad de conquistar y bajas esperadas si se ataca desde un territorio con
 * `attackerArmies` ejércitos (incluido el que se queda) contra `defenderArmies`, tirando
 * mientras el origen tenga más que `stopAt` (y al menos 2) y el destino no esté vacío, con
 * `min(3, a − 1)` dados contra `min(2, d)` (el defensor tira siempre el máximo). `win` es la
 * probabilidad de que el destino llegue a 0. Lanza `RangeError` con entradas que no son
 * enteros ≥ 0. No la usa `applyAction`.
 */
export function attackOdds(
  attackerArmies: number,
  defenderArmies: number,
  stopAt = 1,
): { win: number; expectedAttackerLosses: number; expectedDefenderLosses: number } {
  if (
    !enteroNoNegativo(attackerArmies) ||
    !enteroNoNegativo(defenderArmies) ||
    !enteroNoNegativo(stopAt)
  ) {
    throw new RangeError(
      `attackOdds: entradas inválidas (${attackerArmies}, ${defenderArmies}, ${stopAt})`,
    );
  }
  const A = attackerArmies;
  const D = defenderArmies;
  // Tablas (A + 1) × (D + 1), de abajo arriba: cada tirada quita al menos un ejército, así que
  // el estado siguiente tiene menos atacantes o los mismos y menos defensores.
  const ancho = D + 1;
  const win = new Float64Array((A + 1) * ancho);
  const bajasA = new Float64Array((A + 1) * ancho);
  const bajasD = new Float64Array((A + 1) * ancho);
  for (let a = 0; a <= A; a++) {
    for (let d = 0; d <= D; d++) {
      const i = a * ancho + d;
      if (d === 0) {
        win[i] = 1;
        continue;
      }
      if (a <= stopAt || a < 2) continue; // no se tira: 0 en todo
      let w = 0;
      let ea = 0;
      let ed = 0;
      for (const r of rollOdds(Math.min(3, a - 1), Math.min(2, d))) {
        const j = (a - r.attackerLosses) * ancho + (d - r.defenderLosses);
        w += r.p * (win[j] as number);
        ea += r.p * (r.attackerLosses + (bajasA[j] as number));
        ed += r.p * (r.defenderLosses + (bajasD[j] as number));
      }
      win[i] = w;
      bajasA[i] = ea;
      bajasD[i] = ed;
    }
  }
  const k = A * ancho + D;
  return {
    win: win[k] as number,
    expectedAttackerLosses: bajasA[k] as number,
    expectedDefenderLosses: bajasD[k] as number,
  };
}
