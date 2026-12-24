// Las capitales en el mapa: bases construidas sobre el terreno (ADR-0045). A diferencia de las
// insignias, son parte del mapa: no cambian de sitio ni de tamaño respecto a él al acercarse.
import { LADO_BASE, RADIO_BASE, SUELO_BASE, imagenBase } from "./base3d";
import type { EstadoMapa } from "./tipos";

const NS = "http://www.w3.org/2000/svg";
/** Ancho de la base respecto al de su territorio (el lado de un cuadrado con su misma área). */
const PROPORCION = 0.36;
/** Ancho mínimo de la base en pantalla con el mapa entero a la vista (px): menos no se distingue. */
const ANCHO_MINIMO = 15;
/** Lo que se ve de la base alrededor de su centro en el suelo (unidades del mapa). */
const CAJA = { izquierda: -20, derecha: 21, arriba: -28, abajo: 14 };
/** Hasta dónde se busca sitio alrededor del número, y cada cuánto se prueba (unidades del mapa). */
const ALCANCE = 88;
const PASO = 8;

type Punto = readonly [number, number];

/** Medidas con el mapa entero a la vista: es cuando los números ocupan más mapa. */
export interface MedidaBases {
  /** Píxeles de pantalla por unidad del mapa. */
  escala: number;
  /** Medio ancho y medio alto de una insignia, en unidades del mapa. */
  insignia: Punto;
}

/**
 * Escala de la base en un territorio de `lado` unidades: proporcional a él, sin pasar del tamaño
 * normal ni quedar tan pequeña que no se vea.
 */
export function tamanoBase(lado: number, escala: number): number {
  const ancho = RADIO_BASE * 2;
  return Math.max(Math.min(1, (lado * PROPORCION) / ancho), ANCHO_MINIMO / (ancho * escala));
}

/** Lado del cuadrado con la misma área que el territorio, contando puntos de una rejilla dentro. */
function ladoDe(camino: SVGPathElement | undefined): number {
  if (!camino?.isPointInFill || !camino.getBBox) return Infinity;
  const { x, y, width, height } = camino.getBBox();
  const N = 16;
  let dentro = 0;
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      if (
        camino.isPointInFill(
          new DOMPoint(x + ((i + 0.5) * width) / N, y + ((j + 0.5) * height) / N),
        )
      )
        dentro++;
  return Math.sqrt((width * height * dentro) / (N * N));
}

/**
 * Dónde se construye: en tierra de su territorio y cerca de su número, sin que se tapen entre sí ni
 * pisar los números vecinos. Donde no cabe todo (islas), manda no quedar en el mar.
 */
export function sitioBase(
  ancla: Punto,
  vecinas: readonly Punto[],
  /** Medio ancho y medio alto de una insignia. */
  [mw, mh]: Punto,
  /** Escala de la base (`tamanoBase`). */
  k: number,
  dentro: (x: number, y: number) => boolean,
): Punto {
  /** Parte del número (0 a 1) que quedaría encima de la base. */
  const pisa = (x: number, y: number, [ax, ay]: Punto) => {
    const w = Math.min(x + CAJA.derecha * k, ax + mw) - Math.max(x + CAJA.izquierda * k, ax - mw);
    const h = Math.min(y + CAJA.abajo * k, ay + mh) - Math.max(y + CAJA.arriba * k, ay - mh);
    return w > 0 && h > 0 ? (w * h) / (4 * mw * mh) : 0;
  };
  const cerca = vecinas.filter((v) => Math.hypot(v[0] - ancla[0], v[1] - ancla[1]) < ALCANCE * 2);
  let mejor: Punto = ancla;
  let nota = -Infinity;
  for (let dy = -ALCANCE; dy <= ALCANCE; dy += PASO)
    for (let dx = -ALCANCE; dx <= ALCANCE; dx += PASO) {
      const lejos = Math.hypot(dx, dy);
      if (lejos > ALCANCE) continue;
      const x = ancla[0] + dx;
      const y = ancla[1] + dy;
      // Lo mejor posible aquí ya no gana: se ahorra mirar el terreno.
      const sinTierra =
        -pisa(x, y, ancla) * 0.75 -
        cerca.reduce((n, v) => n + pisa(x, y, v), 0) * 0.9 -
        lejos * 0.003 +
        (dx < 0 ? 0.03 : 0);
      if (sinTierra + 1 <= nota) continue;
      let suelo = 0;
      for (const u of [-1, 0, 1])
        for (const v of [-0.8, 0, 0.7])
          if (dentro(x + u * RADIO_BASE * k, y + v * RADIO_BASE * k)) suelo++;
      const n = suelo / 9 + sinTierra;
      if (n > nota) {
        nota = n;
        mejor = [x, y];
      }
    }
  return mejor;
}

interface Base {
  g: SVGGElement;
  /** Colores con los que está dibujada (fundador y dueño actual). */
  colores?: string;
  /** Tamaño de su territorio (`ladoDe`). */
  lado?: number;
}

export interface CapaBases {
  actualizar(estado: EstadoMapa): void;
  medir(medida: MedidaBases): void;
  /** Corre las bases que se ven en la copia del mapa (como las insignias). */
  desplazar(desplazamientos: ReadonlyMap<string, number>): void;
}

function puedeAnimar(): boolean {
  if (typeof matchMedia !== "function") return false;
  return !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function crearCapaBases(
  capa: SVGGElement,
  anclas: Record<string, Punto>,
  caminos: ReadonlyMap<string, SVGPathElement>,
): CapaBases {
  const bases = new Map<string, Base>();
  let medida: MedidaBases | null = null;
  let corridas: ReadonlyMap<string, number> = new Map();

  const colocar = (id: string, b: Base) => {
    const ancla = anclas[id];
    if (!ancla || !medida) return;
    const camino = caminos.get(id);
    const dentro = (x: number, y: number) =>
      !camino?.isPointInFill || camino.isPointInFill(new DOMPoint(x, y));
    const vecinas = Object.entries(anclas)
      .filter(([otro]) => otro !== id)
      .map(([, a]) => a);
    b.lado ??= ladoDe(camino);
    const k = tamanoBase(b.lado, medida.escala);
    const [x, y] = sitioBase(ancla, vecinas, medida.insignia, k, dentro);
    b.g.setAttribute("transform", `translate(${x + (corridas.get(id) ?? 0)} ${y}) scale(${k})`);
  };

  const crear = (id: string): Base => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "capital");
    g.dataset.territorio = id;
    // Sin 3D (o mientras se dibuja) queda una estrella.
    const estrella = document.createElementNS(NS, "text");
    estrella.setAttribute("text-anchor", "middle");
    estrella.textContent = "★";
    g.appendChild(estrella);
    if (puedeAnimar()) g.classList.add("sube");
    capa.appendChild(g);
    const b: Base = { g };
    bases.set(id, b);
    colocar(id, b);
    return b;
  };

  const pintar = (b: Base, fundador: string, dueno: string) => {
    const colores = `${fundador}|${dueno}`;
    if (b.colores === colores) return;
    const conquistada = b.colores !== undefined && puedeAnimar();
    b.colores = colores;
    void imagenBase(fundador, dueno).then((url) => {
      if (!url || b.colores !== colores) return;
      let imagen = b.g.querySelector("image");
      if (!imagen) {
        imagen = document.createElementNS(NS, "image");
        imagen.setAttribute("x", String(-SUELO_BASE.x));
        imagen.setAttribute("y", String(-SUELO_BASE.y));
        imagen.setAttribute("width", String(LADO_BASE));
        imagen.setAttribute("height", String(LADO_BASE));
        b.g.replaceChildren(imagen);
      }
      imagen.setAttribute("href", url);
      if (conquistada) {
        b.g.classList.remove("sube", "tiembla");
        void b.g.getBoundingClientRect();
        b.g.classList.add("tiembla");
      }
    });
  };

  return {
    actualizar(estado) {
      for (const [id, b] of bases) if (!estado[id]?.cuartel) b.g.style.display = "none";
      for (const [id, e] of Object.entries(estado)) {
        if (!e.cuartel || !anclas[id]) continue;
        const b = bases.get(id) ?? crear(id);
        b.g.style.display = "";
        b.g.classList.toggle("apagada", e.resaltado === "atenuado");
        pintar(b, e.cuartel, e.color);
      }
    },
    medir(nueva) {
      if (medida?.escala === nueva.escala && medida.insignia[0] === nueva.insignia[0]) return;
      medida = nueva;
      for (const [id, b] of bases) colocar(id, b);
    },
    desplazar(d) {
      corridas = d;
      for (const [id, b] of bases) colocar(id, b);
    },
  };
}
