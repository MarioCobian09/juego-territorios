// Dónde hay bosque en el mapa de Reinos: abetos en el norte y las sierras, robles en los llanos y palmeras
// en África, más espesos donde el mapa quedaba vacío. Siempre los mismos: es un mapa, no un azar.
import type { Arbolado } from "../../mapa/arboles";
import type { EstampaBosque } from "../../mapa/base3d";

type Especie = "abetos" | "robles" | "palmeras";
/** Centro, medio ancho y medio alto, cuántos grupos y de qué. */
type Zona = readonly [x: number, y: number, rx: number, ry: number, n: number, que: Especie];

const ZONAS: readonly Zona[] = [
  // Escandinavia y Finlandia
  [1020, 150, 110, 85, 16, "abetos"],
  [830, 130, 75, 80, 9, "abetos"],
  [830, 260, 45, 55, 4, "abetos"],
  [715, 130, 40, 70, 4, "abetos"],
  // El Báltico y el norte de Rusia
  [1190, 185, 70, 60, 6, "abetos"],
  [1080, 300, 60, 45, 5, "abetos"],
  [1310, 380, 110, 110, 18, "abetos"],
  [1130, 420, 70, 85, 9, "abetos"],
  // El este
  [1270, 545, 130, 50, 9, "robles"],
  [1290, 660, 110, 50, 9, "robles"],
  [990, 440, 90, 35, 5, "abetos"],
  [960, 530, 80, 35, 4, "robles"],
  // Europa central
  [990, 610, 90, 25, 4, "abetos"],
  [830, 590, 50, 30, 3, "abetos"],
  [680, 560, 65, 45, 6, "abetos"],
  [605, 455, 60, 30, 5, "robles"],
  [850, 440, 70, 30, 4, "robles"],
  [745, 510, 45, 45, 3, "robles"],
  [640, 660, 40, 35, 3, "abetos"],
  [790, 650, 50, 30, 3, "abetos"],
  [1000, 700, 70, 40, 5, "robles"],
  // Francia y las islas
  [440, 660, 70, 85, 8, "robles"],
  [560, 575, 45, 65, 7, "robles"],
  [545, 735, 35, 50, 3, "robles"],
  [365, 440, 45, 70, 4, "robles"],
  [290, 330, 35, 40, 2, "abetos"],
  [190, 460, 40, 45, 3, "robles"],
  // El sur
  [280, 880, 70, 55, 5, "robles"],
  [180, 930, 25, 70, 3, "robles"],
  [370, 920, 35, 50, 2, "robles"],
  [780, 830, 40, 60, 2, "robles"],
  [970, 780, 45, 50, 4, "robles"],
  [1120, 780, 70, 35, 4, "robles"],
  [1330, 960, 130, 50, 8, "robles"],
  // África
  [345, 1130, 80, 35, 4, "palmeras"],
  [520, 1110, 60, 40, 4, "palmeras"],
  [690, 1100, 35, 50, 4, "palmeras"],
];

/** Azar repetible en [0, 1). */
const azar = (i: number, j: number) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Lo más juntos que pueden estar dos grupos. */
const SEPARACION = 27;

export const ARBOLEDA: readonly Arbolado[] = (() => {
  const lista: Arbolado[] = [];
  ZONAS.forEach(([x, y, rx, ry, n, que], z) => {
    let quedan = n;
    for (let i = 0; i < n * 14 && quedan > 0; i++) {
      const a = azar(z * 7 + 1, i) * Math.PI * 2;
      const r = Math.sqrt(azar(z * 7 + 2, i));
      const [px, py] = [x + Math.cos(a) * r * rx, y + Math.sin(a) * r * ry];
      if (lista.some((o) => Math.hypot(o.x - px, (o.y - py) * 1.3) < SEPARACION)) continue;
      const cual = Math.floor(azar(z * 7 + 3, i) * 3) as 0 | 1 | 2;
      const k = 0.72 + 0.28 * azar(z * 7 + 4, i);
      lista.push({ x: px, y: py, que: `${que}-${cual}` satisfies EstampaBosque, k });
      quedan--;
    }
  });
  return lista;
})();
