// Adornos del mar para el mapa antiguo, en coordenadas del mapa de Europa: rosa de los vientos, naves,
// serpientes marinas y el título. Dibujos propios; las naves y las serpientes, en 3D si se puede (ADR-0047).
import { useEffect, useState } from "react";
import { LADO_NAO, SUELO_NAO, imagenDe } from "../../mapa/base3d";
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

/** Una imagen del 3D con el agua en (x, y). */
const estampa = (url: string, x: number, y: number, k: number, clase: string) =>
  `<g transform="translate(${x} ${y})"><g class="${clase}"><image href="${url}" x="${-SUELO_NAO.x * k}" y="${-SUELO_NAO.y * k}" width="${LADO_NAO * k}" height="${LADO_NAO * k}"/></g></g>`;

const serpiente = (url: string | null, x: number, y: number) =>
  url !== null
    ? estampa(url, x, y, 1.7, "rn-serpiente")
    : `<g transform="translate(${x} ${y})"><g class="rn-serpiente">` +
      `<path d="M0 0c6-34 34-34 40 0M52 0c6-28 30-28 36 0M98 0c4-18 20-18 24 0" fill="none" stroke="#6d7f4c" stroke-width="9"/>` +
      `<path d="M-14 0c-4-40-34-52-44-34 10 2 12 8 12 14-14 2-12-10-22-8 2 22 26 26 34 16 2 4 2 8 2 12z" fill="#6d7f4c" stroke="#5b3c1d" stroke-width="2.4"/>` +
      `<circle cx="-42" cy="-30" r="2.6" fill="#2e1c0c"/></g>` +
      `<path d="M-40 6q9-7 18 0t18 0 18 0 18 0 18 0 18 0 18 0 18 0 18 0" ${tinta} stroke-width="2.4"/></g>`;

const barco = (url: string | null, x: number, y: number, lado: number, i: number) =>
  url !== null
    ? estampa(url, x, y, lado / 38, `rn-barco b${i}`)
    : `<g transform="translate(${x} ${y})"><g class="rn-barco b${i}">${glifoSvg("barco", -lado / 2, -lado, lado)}</g>` +
      `<path d="M${-lado / 2} 2q7-6 14 0t14 0 14 0 14 0" ${tinta} stroke-width="1.8"/></g>`;

const decorado = (nao: string | null, sierpe: string | null): string =>
  rosa(1450, 1290) +
  serpiente(sierpe, 820, 1350) +
  barco(nao, 420, 345, 46, 1) +
  barco(nao, 905, 1235, 58, 2) +
  barco(nao, 1440, 855, 44, 1) +
  barco(nao, -170, 640, 76, 2) +
  serpiente(sierpe, -190, 1010) +
  serpiente(sierpe, 1770, 500) +
  `<g transform="translate(235 120) scale(0.8)" class="rn-titulo"><text text-anchor="middle" font-size="74">EUROPA</text>` +
  `<path d="M-150 22h110l12 8 28-16 28 16 12-8h110" ${tinta} stroke-width="2.4"/></g>`;

const PLANO = decorado(null, null);
/** Las naves de adorno llevan los colores de nadie: lacre y papel. */
const LACRE = "#9c2a1b";

export function useDecorado(): string {
  const [dibujo, setDibujo] = useState(PLANO);
  useEffect(() => {
    let vigente = true;
    void Promise.all([imagenDe("nao", "", LACRE), imagenDe("serpiente")]).then(([nao, sierpe]) => {
      if (vigente && nao !== null) setDibujo(decorado(nao, sierpe));
    });
    return () => {
      vigente = false;
    };
  }, []);
  return dibujo;
}
