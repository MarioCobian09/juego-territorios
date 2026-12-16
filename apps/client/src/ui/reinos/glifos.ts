// Dibujos del modo Reinos, en tinta: cada uno ocupa una caja de 32×32 y usa `currentColor` para el
// relleno y `--tinta` para el trazo. Son propios (ADR-0010) y sirven igual en el mapa que en las cartas.
import type { CartaReino, Unidad } from "@territorios/shared";

const t =
  'stroke="var(--tinta,#2e1c0c)" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"';
const linea = `fill="none" ${t}`;

const DIBUJOS = {
  lacayo: `<g fill="currentColor" ${t}><path d="M11 14h9l2 12h-4l-1-6h-3l-1 6H9z"/><circle cx="15.5" cy="9" r="4"/><path d="M10.5 8.5a5 5 0 0 1 10 0z" fill="#b9bfc4"/><path d="M6 14l7-1 1 7-4 4-4-3z" fill="#e8d3a0"/></g><path d="M24.5 27V5" ${linea}/><path d="M24.5 2l2 4h-4z" fill="#b9bfc4" ${t}/>`,
  arquero: `<g fill="currentColor" ${t}><path d="M9 15h9l2 11h-4l-1-5h-2l-1 5H8z"/><path d="M9.5 13c-1-7 3-9 5-9s5 3 4 9z"/><circle cx="15" cy="9.5" r="2.6" fill="#f0cfa0"/></g><path d="M21 4c7 5 7 17 0 22M21 4v22" ${linea}/><path d="M11 15.500h17M28 15.500l-3-2M28 15.500l-3 2" ${linea}/>`,
  caballeria: `<g fill="currentColor" ${t}><path d="M4 27c0-9 4-12 9-13l3-7 2-3 1 3c5 1 8 5 9 9l-3 3-5-2c-1 4 2 6 2 10z"/><path d="M16 7l-6 2-4 5 3 1 5-2" fill="#8a3b22"/></g><circle cx="20.5" cy="10.5" r="1.1" fill="var(--tinta,#2e1c0c)"/><path d="M19 17l7 1M8 27h13" ${linea}/>`,
  asedio: `<g fill="#a8753f" ${t}><path d="M4 21h22v3H4z"/><path d="M10 21l5-9 5 9z"/></g><path d="M7 18L24 6" ${linea} stroke-width="2.6"/><path d="M22 3c4-1 7 2 5 5-2 2-6 0-5-5z" fill="currentColor" ${t}/><circle cx="8.5" cy="26" r="3.5" fill="#e8d3a0" ${t}/><circle cx="22" cy="26" r="3.5" fill="#e8d3a0" ${t}/>`,
  castillo: `<g fill="#d8cbb0" ${t}><path d="M3 28V9h2v2h2V9h2v5h3V5h2v2h4V5h2v9h3V9h2v2h2V9h2v19z"/><path d="M13 28v-6a3 3 0 0 1 6 0v6z" fill="#5a3a1c"/></g><path d="M16 5V1" ${linea}/><path d="M16 0l6 2-6 2z" fill="currentColor" ${t}/>`,
  ciudad: `<g ${t}><path d="M3 28V16l5-5 5 5v12z" fill="#e8d3a0"/><path d="M19 28V17l5-5 5 5v11z" fill="#e8d3a0"/><path d="M10 28V12l6-9 6 9v16z" fill="#f2e3bd"/><path d="M9 13l7-11 7 11z" fill="currentColor"/><path d="M14 28v-5a2 2 0 0 1 4 0v5z" fill="#5a3a1c"/></g>`,
  corona: `<path d="M4 25L2 9l8 6 6-11 6 11 8-6-2 16z" fill="#f0b92f" ${t}/><path d="M5 25h22v4H5z" fill="#d99518" ${t}/><g fill="#b3261e" ${t} stroke-width="1"><circle cx="16" cy="20" r="2"/><circle cx="9" cy="21" r="1.4"/><circle cx="23" cy="21" r="1.4"/></g>`,
  coronaNegra: `<path d="M4 25L2 9l8 6 6-11 6 11 8-6-2 16z" fill="#3a3733" ${t}/><path d="M5 25h22v4H5z" fill="#242220" ${t}/><g fill="#c9cdd0" ${t} stroke-width="1"><circle cx="16" cy="20" r="2"/><circle cx="9" cy="21" r="1.4"/><circle cx="23" cy="21" r="1.4"/></g>`,
  moneda: `<circle cx="16" cy="16" r="12" fill="#f0b92f" ${t}/><circle cx="16" cy="16" r="8.5" fill="none" stroke="#a86d10" stroke-width="1.4"/><path d="M11 19l-1-7 4 3 2-5 2 5 4-3-1 7z" fill="#a86d10"/>`,
  espadas: `<g ${t}><path d="M4 3l4 1 16 18-3 3L4 7z" fill="#cfd4d8"/><path d="M28 3l-4 1L8 22l3 3L28 7z" fill="#e6eaed"/><path d="M19 27l8-8M13 27l-8-8" stroke-width="2.6"/><path d="M24 24l4 4M8 24l-4 4" stroke-width="3"/></g>`,
  escudo: `<path d="M16 2c4 2 8 3 12 3 0 12-3 20-12 25C7 25 4 17 4 5c4 0 8-1 12-3z" fill="currentColor" ${t}/><path d="M16 4v24M5 14h22" stroke="#f2e3bd" stroke-width="3" fill="none"/>`,
  cofre: `<g ${t}><path d="M4 14c0-7 24-7 24 0v3H4z" fill="#a8753f"/><path d="M4 17h24v10H4z" fill="#8a5a2c"/><path d="M8 10v17M24 10v17" stroke="#d99518" stroke-width="2.2"/><path d="M13 15h6v6h-6z" fill="#f0b92f"/></g>`,
  bota: `<path d="M10 3h8v12l9 6c2 2 1 6-1 6H10z" fill="currentColor" ${t}/><path d="M10 23h17M10 8h8" ${linea}/>`,
  barco: `<path d="M3 21h26l-4 7H8z" fill="#a8753f" ${t}/><path d="M16 21V3" ${linea}/><path d="M16 4c8 2 9 9 8 13h-8zM15 7c-6 2-8 6-8 10h8z" fill="#f2e3bd" ${t}/><path d="M16 3l5 1-5 2z" fill="#b3261e" ${t}/>`,
  mercenario: `<path d="M6 15c0-8 4-12 10-12s10 4 10 12v6l-5 7H11l-5-7z" fill="#8d8f8a" ${t}/><path d="M9 15h14M16 15v10" stroke="var(--tinta,#2e1c0c)" stroke-width="3"/><path d="M16 3v6" ${linea}/>`,
  dedo: `<path d="M13 29l-6-9c-1-2 1-4 3-2l2 2V6c0-3 4-3 4 0v8l8 2c3 1 3 3 2 7l-2 6z" fill="#f0cfa0" ${t}/>`,
} as const;

export type NombreGlifo = keyof typeof DIBUJOS;

/** SVG de un dibujo para incrustar en el mapa, con su esquina en (x, y). */
export const glifoSvg = (
  nombre: NombreGlifo,
  x: number,
  y: number,
  lado: number,
  color = "#7a2e1d",
): string =>
  `<svg x="${x}" y="${y}" width="${lado}" height="${lado}" viewBox="0 0 32 32" style="color:${color}">${DIBUJOS[nombre]}</svg>`;

export const dibujo = (nombre: NombreGlifo): string => DIBUJOS[nombre];

/** Lo que enseña cada carta: el dibujo grande y, si lo hay, el de su acción extra. */
export const DIBUJO_CARTA: Record<
  CartaReino,
  { nombre: string; centro: NombreGlifo[]; extra: NombreGlifo | null }
> = {
  fortificar: { nombre: "Fortificar", centro: ["lacayo"], extra: "escudo" },
  asalto: { nombre: "Asalto", centro: ["caballeria"], extra: "asedio" },
  doble: { nombre: "Doble marcha", centro: ["lacayo", "caballeria"], extra: null },
  tributo: { nombre: "Tributo", centro: ["cofre"], extra: null },
  rey: { nombre: "Yo, el rey", centro: ["corona"], extra: "moneda" },
};

export const NOMBRE_UNIDAD: Record<Unidad, [string, string]> = {
  lacayo: ["lacayo", "lacayos"],
  arquero: ["arquero", "arqueros"],
  caballeria: ["jinete", "jinetes"],
  asedio: ["catapulta", "catapultas"],
};
