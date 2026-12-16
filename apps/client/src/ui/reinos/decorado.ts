// Adornos del mar para el mapa antiguo, en coordenadas del mapa de Europa: rosa de los vientos, carabelas,
// una serpiente marina y el título. Dibujos propios.
import { glifoSvg } from "./glifos";

const tinta = 'fill="none" stroke="#5b3c1d" stroke-linecap="round"';

const PUNTAS = Array.from({ length: 8 }, (_, i) => {
  const largo = i % 2 === 0 ? 74 : 44;
  return (
    `<g transform="rotate(${i * 45})"><path d="M0 ${-largo}L9-11 0 0z" fill="#8f3322"/>` +
    `<path d="M0 ${-largo}L-9-11 0 0z" fill="#e8d3a0"/>` +
    `<path d="M0 ${-largo}L9-11 0 0-9-11z" ${tinta} stroke-width="1.4"/></g>`
  );
}).join("");

const rosa = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><circle r="52" ${tinta} stroke-width="2.4"/>` +
  `<circle r="46" ${tinta} stroke-width="1"/>${PUNTAS}` +
  `<text y="-82" text-anchor="middle" font-size="24" fill="#5b3c1d">N</text></g>`;

const serpiente = (x: number, y: number) =>
  `<g transform="translate(${x} ${y})"><g class="rn-serpiente">` +
  `<path d="M0 0c6-34 34-34 40 0M52 0c6-28 30-28 36 0M98 0c4-18 20-18 24 0" fill="none" stroke="#6d7f4c" stroke-width="9"/>` +
  `<path d="M-14 0c-4-40-34-52-44-34 10 2 12 8 12 14-14 2-12-10-22-8 2 22 26 26 34 16 2 4 2 8 2 12z" fill="#6d7f4c" stroke="#5b3c1d" stroke-width="2.4"/>` +
  `<circle cx="-42" cy="-30" r="2.6" fill="#2e1c0c"/></g>` +
  `<path d="M-40 6q9-7 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0" ${tinta} stroke-width="2.4"/></g>`;

const barco = (x: number, y: number, lado: number, i: number) =>
  `<g transform="translate(${x} ${y})"><g class="rn-barco b${i}">${glifoSvg("barco", -lado / 2, -lado, lado)}</g>` +
  `<path d="M${-lado / 2} 2q7-6 14 0t14 0 14 0 14 0" ${tinta} stroke-width="1.8"/></g>`;

export const DECORADO =
  rosa(1450, 1290) +
  serpiente(820, 1350) +
  barco(420, 345, 46, 1) +
  barco(905, 1235, 58, 2) +
  barco(1440, 855, 44, 1) +
  barco(-170, 640, 76, 2) +
  serpiente(-190, 1010) +
  serpiente(1770, 500) +
  `<g transform="translate(235 120) scale(0.8)" class="rn-titulo"><text text-anchor="middle" font-size="74">EUROPA</text>` +
  `<path d="M-150 22h110l12 8 28-16 28 16 12-8h110" ${tinta} stroke-width="2.4"/></g>`;
