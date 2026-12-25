// Los bosques del mapa antiguo (ADR-0047): grupos de árboles en 3D, guardados como imagen, que llenan los
// territorios vacíos. No estorban: donde va la tropa o una ciudad, no se ven.
import { LADO_BOSQUE, SUELO_BOSQUE, imagenDe, type EstampaBosque } from "./base3d";

const NS = "http://www.w3.org/2000/svg";

export interface Arbolado {
  x: number;
  y: number;
  que: EstampaBosque;
  /** Tamaño respecto al del modelo. */
  k: number;
}

/** Un hueco sin árboles: centro y medias medidas (unidades del mapa). */
export interface Claro {
  x: number;
  y: number;
  mw: number;
  mh: number;
}

/** Lo que ocupa en el suelo un grupo de tamaño 1, a cada lado de su centro. */
const MEDIO = { x: 15, y: 13 };

/** ¿Cabe este grupo aquí sin salirse de la tierra ni meterse en un claro? */
export function cabe(
  a: Arbolado,
  claros: readonly Claro[],
  esTierra: (x: number, y: number) => boolean,
): boolean {
  const [w, h] = [MEDIO.x * a.k, MEDIO.y * a.k];
  if (claros.some((c) => Math.abs(a.x - c.x) < w + c.mw && Math.abs(a.y - h / 2 - c.y) < h + c.mh))
    return false;
  return [
    [0, 0],
    [-w, 0],
    [w, 0],
    [0, -h],
    [0, h],
  ].every(([dx = 0, dy = 0]) => esTierra(a.x + dx, a.y + dy));
}

export interface CapaArboles {
  plantar(lista: readonly Arbolado[]): void;
  /** Quita de en medio los árboles que caen en estos huecos. */
  despejar(claros: readonly Claro[]): void;
}

export function crearCapaArboles(
  capa: SVGGElement,
  esTierra: (x: number, y: number) => boolean,
): CapaArboles {
  let plantados: { a: Arbolado; imagen: SVGImageElement }[] = [];
  let claros: readonly Claro[] = [];
  const mirar = () => {
    for (const { a, imagen } of plantados)
      imagen.style.display = cabe(a, claros, esTierra) ? "" : "none";
  };
  return {
    plantar(lista) {
      // Los del sur, encima de los del norte.
      plantados = [...lista]
        .sort((a, b) => a.y - b.y)
        .map((a) => {
          const imagen = document.createElementNS(NS, "image");
          imagen.setAttribute("x", String(a.x - SUELO_BOSQUE.x * a.k));
          imagen.setAttribute("y", String(a.y - SUELO_BOSQUE.y * a.k));
          imagen.setAttribute("width", String(LADO_BOSQUE * a.k));
          imagen.setAttribute("height", String(LADO_BOSQUE * a.k));
          void imagenDe(a.que).then((url) => url && imagen.setAttribute("href", url));
          return { a, imagen };
        });
      capa.replaceChildren(...plantados.map((p) => p.imagen));
      mirar();
    },
    despejar(nuevos) {
      claros = nuevos;
      mirar();
    },
  };
}
