// Batallas del modo «Reinos» (SPEC-REG-004 §3.8): asedio → arqueros → caballería → ataque general.
import type { Rng } from "../protocol/tipos";
import { cuantas, UNIDADES } from "./datos";
import type { Rango, TiradaReino, Tropa } from "./tipos";

const RANGOS: readonly Rango[] = ["asedio", "arquero", "caballeria", "general"];
/** Con qué número acierta cada unidad. */
const ACIERTA = { asedio: 3, arquero: 5, caballeria: 3 } as const;

/** Quita `n` unidades empezando por las más baratas (quien las pierde no tiene que elegir). */
export function quitarBajas(t: Tropa, n: number): Tropa {
  const queda = { ...t };
  let faltan = n;
  for (const u of UNIDADES) {
    const x = Math.min(queda[u], faltan);
    queda[u] -= x;
    faltan -= x;
  }
  return queda;
}

export const tirar = (n: number, rng: Rng): number[] => Array.from({ length: n }, () => rng.die());
export const aciertos = (dados: readonly number[], desde: number): number =>
  dados.filter((d) => d >= desde).length;

/** Bajas de cada bando en el ataque general: de mayor a menor, el empate es del defensor. */
function comparar(a: number[], d: number[]): { atacante: number; defensor: number } {
  const x = [...a].sort((m, n) => n - m);
  const y = [...d].sort((m, n) => n - m);
  let atacante = 0;
  let defensor = 0;
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if ((x[i] as number) > (y[i] as number)) defensor++;
    else atacante++;
  }
  return { atacante, defensor };
}

function cuantosDados(t: Tropa, rango: Rango, general: number): number {
  if (rango === "general") return Math.min(general, cuantas(t));
  return rango === "asedio" ? t.asedio * 2 : t[rango];
}

/** Pelea hasta que queda como mucho un bando. El castillo repite un rango por vuelta. */
export function pelear(
  atacante: Tropa,
  defensor: Tropa,
  castillo: boolean,
  rng: Rng,
): { atacante: Tropa; defensor: Tropa; tiradas: TiradaReino[] } {
  let a = { ...atacante };
  let d = { ...defensor };
  const tiradas: TiradaReino[] = [];
  while (cuantas(a) > 0 && cuantas(d) > 0) {
    let repeticion = castillo;
    for (const rango of RANGOS) {
      if (cuantas(a) === 0 || cuantas(d) === 0) break;
      const nA = cuantosDados(a, rango, 3);
      const nD = cuantosDados(d, rango, 2);
      if (nA + nD === 0) continue;
      const dadosA = tirar(nA, rng);
      let dadosD = tirar(nD, rng);
      const mala =
        rango === "general"
          ? comparar(dadosA, dadosD).atacante === 0
          : nD > 0 && aciertos(dadosD, ACIERTA[rango]) * 2 < nD;
      const repite = repeticion && mala;
      if (repite) {
        dadosD = tirar(nD, rng);
        repeticion = false;
      }
      const bajas =
        rango === "general"
          ? comparar(dadosA, dadosD)
          : {
              atacante: aciertos(dadosD, ACIERTA[rango]),
              defensor: aciertos(dadosA, ACIERTA[rango]),
            };
      const bajasAtacante = Math.min(bajas.atacante, cuantas(a));
      const bajasDefensor = Math.min(bajas.defensor, cuantas(d));
      a = quitarBajas(a, bajasAtacante);
      d = quitarBajas(d, bajasDefensor);
      tiradas.push({
        rango,
        atacante: dadosA,
        defensor: dadosD,
        bajasAtacante,
        bajasDefensor,
        quedaAtacante: { ...a },
        quedaDefensor: { ...d },
        repite,
      });
    }
  }
  return { atacante: a, defensor: d, tiradas };
}
