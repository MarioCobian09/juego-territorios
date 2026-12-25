// Las tropas como figuras sobre el mapa: un soldado, arquero, jinete o catapulta por tipo, con su cuenta.
import type { Tropa, Unidad } from "@territorios/shared";
import { LADO_MINI, SUELO_MINI } from "../../mapa/base3d";
import { UNIDADES } from "../../sesion/comun/reinos";
import { glifoSvg } from "./glifos";

const LADO = 29;
/** La miniatura en 3D de una unidad con ese color, o `null` si aún no está (o aquí no hay 3D). */
export type Retrato = (u: Unidad, color: string) => string | null;
export const SIN_RETRATO: Retrato = () => null;
/** Lado (px) del recuadro de una miniatura: la figura ocupa unas dos terceras partes. */
const MARCO = 47;

/** Una miniatura (o su dibujo plano) con los pies en (x, y). */
function figura(u: Unidad, color: string, x: number, y: number, k: number, r: Retrato): string {
  const url = r(u, color);
  if (url === null) return glifoSvg(u, x - (LADO * k) / 2, y - 29 * k, LADO * k, color);
  const m = (MARCO * k) / LADO_MINI;
  const lado = MARCO * k;
  return `<image href="${url}" x="${x - SUELO_MINI.x * m}" y="${y - SUELO_MINI.y * m}" width="${lado}" height="${lado}"/>`;
}
/** Cuántos lacayos se dibujan juntos como mucho: el número dice los que son. */
const PELOTON = 3;

/** Los dibujos de un tipo, centrados en x = 0 y con los pies en y = 12: los de delante, encima. */
function dibujos(u: Unidad, n: number, color: string, r: Retrato): string {
  const juntos = u === "lacayo" ? Math.min(PELOTON, n) : 1;
  const ancho = (juntos - 1) * 9;
  return Array.from({ length: juntos }, (_, i) => i)
    .sort((a, b) => (a % 2) - (b % 2))
    .map((i) => figura(u, color, -ancho / 2 + i * 9, 9 + (i % 2) * 4, 1, r))
    .join("");
}

export interface Grupo {
  svg: string;
  /** Lo que ocupa a lo ancho. */
  ancho: number;
}

/**
 * Una tropa entera, centrada en (0, 0). `nuevas` son las que se están comprando: su cuenta sale en dorado.
 * Con tres o cuatro tipos se forman dos filas.
 */
export function figuras(
  tropas: Tropa,
  color: string,
  nuevas?: Partial<Tropa>,
  retrato = SIN_RETRATO,
): Grupo {
  const tipos = UNIDADES.filter((u) => tropas[u] + (nuevas?.[u] ?? 0) > 0);
  if (tipos.length === 0) return { svg: "", ancho: 0 };
  const porFila = tipos.length > 2 ? 2 : tipos.length;
  const filas = Math.ceil(tipos.length / porFila);
  const paso = 37;
  const svg = tipos
    .map((u, i) => {
      const fila = Math.floor(i / porFila);
      const enFila = Math.min(porFila, tipos.length - fila * porFila);
      const x = ((i % porFila) - (enFila - 1) / 2) * paso;
      const y = (fila - (filas - 1) / 2) * 28;
      const mas = nuevas?.[u] ?? 0;
      const n = tropas[u] + mas;
      const texto = String(n);
      const a = 10 + texto.length * 7;
      return (
        `<g transform="translate(${x} ${y})">${dibujos(u, n, color, retrato)}` +
        `<rect class="rn-cinta${mas > 0 ? " nueva" : ""}" x="${9 - a / 2 + 4}" y="2" width="${a}" height="15" rx="7.5" style="fill:${color}"/>` +
        `<text class="rn-cuantos" text-anchor="middle" x="13" y="13.5">${texto}</text></g>`
      );
    })
    .join("");
  return { svg, ancho: porFila * paso };
}

/** Quién va en una marcha: una figura por tipo (tres lacayos como mucho), las mejores delante. */
export const enColumna = (tropas: Tropa): Unidad[] =>
  [...UNIDADES].reverse().flatMap((u) => {
    const n = Math.min(u === "lacayo" ? PELOTON : 1, tropas[u]);
    return Array.from({ length: n }, () => u);
  });

/** Esa columna dibujada, sin números. */
export function columna(tropas: Tropa, color: string, retrato = SIN_RETRATO): string {
  const tipos = enColumna(tropas);
  const paso = tipos.length > 4 ? 14 : 18;
  return tipos
    .map((u, i) =>
      figura(u, color, ((tipos.length - 1) / 2 - i) * paso, 12 + (i % 2) * 3, 1.15, retrato),
    )
    .reverse()
    .join("");
}
