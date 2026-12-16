// Las tropas como figuras sobre el mapa: un soldado, arquero, jinete o catapulta por tipo, con su cuenta.
import type { Tropa, Unidad } from "@territorios/shared";
import { UNIDADES } from "../../sesion/comun/reinos";
import { glifoSvg } from "./glifos";

const LADO = 29;
/** Cuántos lacayos se dibujan juntos como mucho: el número dice los que son. */
const PELOTON = 3;

/** Los dibujos de un tipo, centrados en x = 0 y con los pies en y = 12. */
function dibujos(u: Unidad, n: number, color: string): string {
  const juntos = u === "lacayo" ? Math.min(PELOTON, n) : 1;
  const ancho = (juntos - 1) * 8;
  return Array.from({ length: juntos }, (_, i) =>
    glifoSvg(u, -LADO / 2 - ancho / 2 + i * 8, -17 + (i % 2) * 3, LADO, color),
  ).join("");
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
export function figuras(tropas: Tropa, color: string, nuevas?: Partial<Tropa>): Grupo {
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
        `<g transform="translate(${x} ${y})">${dibujos(u, n, color)}` +
        `<rect class="rn-cinta${mas > 0 ? " nueva" : ""}" x="${9 - a / 2 + 4}" y="2" width="${a}" height="15" rx="7.5" style="fill:${color}"/>` +
        `<text class="rn-cuantos" text-anchor="middle" x="13" y="13.5">${texto}</text></g>`
      );
    })
    .join("");
  return { svg, ancho: porFila * paso };
}

/** El grupo que marcha: una figura por tipo, en fila y sin números. */
export function columna(tropas: Tropa, color: string): string {
  const tipos = [...UNIDADES].reverse().flatMap((u) => {
    const n = Math.min(u === "lacayo" ? PELOTON : 1, tropas[u]);
    return Array.from({ length: n }, () => u);
  });
  const paso = tipos.length > 4 ? 14 : 18;
  return tipos
    .map((u, i) =>
      glifoSvg(u, ((tipos.length - 1) / 2 - i) * paso - 17, -22 + (i % 2) * 3, 34, color),
    )
    .reverse()
    .join("");
}
