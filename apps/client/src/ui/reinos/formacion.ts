// Dónde se pone cada figura en la batalla (ADR-0047). Puro: ni 3D ni pantalla.
import type { Tropa, Unidad } from "@territorios/shared";

/** Figuras que se ven como mucho de cada tipo; el número dice cuántas son. */
export const MAX_FIGURAS: Record<Unidad, number> = {
  lacayo: 7,
  arquero: 4,
  caballeria: 4,
  asedio: 2,
};

export const figurasDe = (u: Unidad, tuvo: number): number => Math.min(MAX_FIGURAS[u], tuvo);

/** Con más unidades que figuras, caen en proporción (y siempre queda una si queda alguien). */
export const vivasDe = (u: Unidad, queda: number, tuvo: number): number =>
  tuvo === 0 ? 0 : Math.ceil((queda / tuvo) * figurasDe(u, tuvo));

export interface Puesto {
  unidad: Unidad;
  /** Cuál es dentro de los suyos: las últimas caen primero. */
  i: number;
  /** Distancia al centro del campo, y a lo ancho (hacia quien mira, positivo). */
  x: number;
  z: number;
}

/** Del centro del campo a la primera línea. */
const PRIMERA = 31;
/** El flanco de la caballería: al otro lado de su infantería. */
const FLANCO = -50;

/** `n` sitios en una línea a lo ancho del campo. */
const linea = (n: number, paso: number) =>
  Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * paso);

/**
 * La hueste formada: lacayos delante, arqueros detrás, las catapultas al fondo y la caballería en el
 * flanco más lejano (o en el centro, si no hay lacayos): así no tapa a nadie.
 */
export function formacion(tropa: Tropa): Puesto[] {
  const r: Puesto[] = [];
  let x = PRIMERA;
  const n = (u: Unidad) => figurasDe(u, tropa[u]);
  const lacayos = n("lacayo");
  // Con pocos, una fila; si no, dos, con la de detrás en los huecos de la primera.
  const delante = lacayos <= 3 ? lacayos : Math.ceil(lacayos / 2);
  const filas = [linea(delante, 15), linea(lacayos - delante, 15)];
  let i = 0;
  for (const fila of filas) {
    for (const z of fila) r.push({ unidad: "lacayo", i: i++, x, z });
    if (fila.length > 0) x += 16;
  }
  const jinetes = n("caballeria");
  if (lacayos > 0)
    for (let j = 0; j < jinetes; j++)
      r.push({ unidad: "caballeria", i: j, x: PRIMERA + 7 + j * 25, z: FLANCO + (j % 2) * 6 });
  else if (jinetes > 0) {
    linea(jinetes, 21).forEach((z, j) => r.push({ unidad: "caballeria", i: j, x, z }));
    x += 26;
  }
  const arqueros = n("arquero");
  if (arqueros > 0) {
    linea(arqueros, 17).forEach((z, j) => r.push({ unidad: "arquero", i: j, x: x + 4, z }));
    x += 22;
  }
  linea(n("asedio"), 34).forEach((z, j) => r.push({ unidad: "asedio", i: j, x: x + 12, z }));
  return r;
}

/** Hasta dónde llega la hueste desde el centro. */
export const fondoDe = (puestos: readonly Puesto[]): number =>
  puestos.reduce((m, p) => Math.max(m, p.x + (p.unidad === "asedio" ? 16 : 11)), 0);
