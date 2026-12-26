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
  cuerno: `<path d="M8 23C5 30 16 32 23 27" fill="none" stroke="#9c2a1b" stroke-width="1.8" stroke-linecap="round"/><path d="M28.500 4.500C31 17 23 27.500 11 27 6 26.700 2.600 23 2 17.500L4.600 17C6 20.500 8.500 21.800 11.500 21.300 16.500 20.300 18.600 14.500 17.500 7.500Z" fill="#e9d2a0" ${t}/><path d="M8.300 20.600L6.200 25.600 9.800 26.800 11.600 21.300ZM17.800 11.500L28.900 11 28.400 15 17.100 15.300Z" fill="#d99518" ${t}/><ellipse cx="23" cy="6" rx="5.800" ry="2.700" transform="rotate(-14 23 6)" fill="#5a3a1c" ${t}/><path d="M1.200 17.800l3.800-1.200" ${linea} stroke-width="3"/>`,
  dado: `<rect x="5" y="5" width="22" height="22" rx="4.500" fill="#fbf2d8" ${t}/><g fill="var(--tinta,#2e1c0c)"><circle cx="11" cy="11" r="2.300"/><circle cx="21" cy="11" r="2.300"/><circle cx="16" cy="16" r="2.300"/><circle cx="11" cy="21" r="2.300"/><circle cx="21" cy="21" r="2.300"/></g>`,
  libro: `<path d="M16 8C12 4.500 7 4.500 2.500 6v20c4.500-1.500 9.500-1.500 13.500 2 4-3.500 9-3.500 13.500-2V6C25 4.500 20 4.500 16 8z" fill="#fbf2d8" ${t}/><path d="M16 8v20M6 11c2.500-.6 5-.3 7 1M6 16c2.500-.6 5-.3 7 1M19 12c2-1.300 4.500-1.600 7-1M19 17c2-1.300 4.500-1.600 7-1" ${linea}/>`,
  pluma: `<path d="M5 28C9 14 17 5 28 3c0 9-5 16-16 18z" fill="#fbf2d8" ${t}/><path d="M4 30C9 19 16 11 24 7" ${linea}/>`,
  engranaje: `<path d="M14 3h4l1 4 3 1 3-2 3 3-2 3 1 3 4 1v4l-4 1-1 3 2 3-3 3-3-2-3 1-1 3h-4l-1-3-3-1-3 2-3-3 2-3-1-3-4-1v-4l4-1 1-3-2-3 3-3 3 2 3-1z" fill="#c9963a" ${t}/><circle cx="16" cy="17" r="4.500" fill="#f4e7c4" ${t}/>`,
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

export interface DibujoCarta {
  nombre: string;
  /** Con lo que se reconoce en pequeño. */
  signo: NombreGlifo;
  /** Sus dos órdenes: al jugarla se hace una. */
  ordenes: readonly [NombreGlifo, NombreGlifo];
  /** La primera orden llega a dos sitios. */
  doble?: boolean;
  /** Lo que hace además. */
  extra: NombreGlifo | null;
  /** En pocas palabras, para contar lo que hace un rival. */
  corto: string;
  texto: string;
}

/** Lo que enseña cada carta: una de sus dos órdenes y, si la hay, su acción extra. */
export const DIBUJO_CARTA: Record<CartaReino, DibujoCarta> = {
  fortificar: {
    nombre: "Fortificar",
    signo: "escudo",
    ordenes: ["espadas", "bota"],
    extra: "escudo",
    corto: "conquista o mueve, y refuerza una ciudad",
    texto:
      "Conquista o mueve tropa. Además, 3 lacayos gratis en una ciudad tuya (4 con castillo): sirve para defenderla.",
  },
  asalto: {
    nombre: "Asalto",
    signo: "asedio",
    ordenes: ["espadas", "bota"],
    extra: "asedio",
    corto: "conquista o mueve, y dispara sus catapultas",
    texto: "Conquista o mueve tropa. Además, tus catapultas disparan a un vecino.",
  },
  doble: {
    nombre: "Doble marcha",
    signo: "espadas",
    ordenes: ["espadas", "bota"],
    doble: true,
    extra: null,
    corto: "conquista dos tierras o mueve",
    texto: "Conquista hasta dos vecinos a la vez, o mueve tropa.",
  },
  tributo: {
    nombre: "Tributo",
    signo: "cofre",
    ordenes: ["moneda", "castillo"],
    extra: null,
    corto: "cobra o compra",
    texto: "Cobra el oro de tus ciudades unidas, o compra tropas, castillos y coronas.",
  },
  rey: {
    nombre: "Yo, el rey",
    signo: "corona",
    ordenes: ["moneda", "castillo"],
    extra: "corona",
    corto: "cobra o compra, y empezará la próxima ronda",
    texto: "Cobra o compra. Además, empiezas tú la próxima ronda.",
  },
};

export const NOMBRE_UNIDAD: Record<Unidad, [string, string]> = {
  lacayo: ["lacayo", "lacayos"],
  arquero: ["arquero", "arqueros"],
  caballeria: ["jinete", "jinetes"],
  asedio: ["catapulta", "catapultas"],
};
