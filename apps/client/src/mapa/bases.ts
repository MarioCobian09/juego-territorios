// Lo construido sobre el terreno: las capitales (ADR-0045), el arsenal y el puerto (ADR-0046). A
// diferencia de las insignias, es parte del mapa: no cambia de sitio ni de tamaño al acercarse.
import {
  LADO_BASE,
  MISIL_BASE,
  PLATAFORMA_BASE,
  RADIO_BASE,
  SUELO_BASE,
  imagenDe,
  type Construccion,
} from "./base3d";
import type { EstadoMapa } from "./tipos";

const NS = "http://www.w3.org/2000/svg";
/** Ancho de la base respecto al de su territorio (el lado de un cuadrado con su misma área). */
const PROPORCION = 0.36;
/**
 * Ancho mínimo en pantalla con el mapa entero a la vista (px): menos no se distingue. El arsenal y el
 * puerto, algo más: solo hay uno de cada y todos lo buscan.
 */
const ANCHO_MINIMO = 15;
const ANCHO_MINIMO_LUGAR = 22;
/** Lo que se ve de la base alrededor de su centro en el suelo (unidades del mapa). */
const CAJA = { izquierda: -20, derecha: 21, arriba: -28, abajo: 14 };
/** Hasta dónde se busca sitio alrededor del número, y cada cuánto se prueba (unidades del mapa). */
const ALCANCE = 88;
const PASO = 8;

const SIGNO: Record<Construccion, string> = { capital: "★", arsenal: "✹", puerto: "⚓" };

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
export function tamanoBase(lado: number, escala: number, minimo = ANCHO_MINIMO): number {
  const ancho = RADIO_BASE * 2;
  return Math.max(Math.min(1, (lado * PROPORCION) / ancho), minimo / (ancho * escala));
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
  {
    ocupados = [],
    costa,
  }: {
    /** Otras construcciones del territorio: sitio y escala. */
    ocupados?: readonly { sitio: Punto; k: number }[];
    /** Para el puerto: qué puntos son tierra (de quien sea). Se busca la orilla, aunque esté lejos. */
    costa?: { esTierra: (x: number, y: number) => boolean; alcance: number };
  } = {},
): Punto {
  const alcance = costa ? Math.max(ALCANCE, costa.alcance) : ALCANCE;
  const paso = costa ? PASO + 2 : PASO;
  /** Parte del número (0 a 1) que quedaría encima de la base. */
  const pisa = (x: number, y: number, [ax, ay]: Punto) => {
    const w = Math.min(x + CAJA.derecha * k, ax + mw) - Math.max(x + CAJA.izquierda * k, ax - mw);
    const h = Math.min(y + CAJA.abajo * k, ay + mh) - Math.max(y + CAJA.arriba * k, ay - mh);
    return w > 0 && h > 0 ? (w * h) / (4 * mw * mh) : 0;
  };
  const cerca = vecinas.filter((v) => Math.hypot(v[0] - ancla[0], v[1] - ancla[1]) < alcance * 2);
  const choca = (x: number, y: number) =>
    ocupados.some(
      (o) =>
        Math.hypot(x - o.sitio[0], (y - o.sitio[1]) * 1.2) < RADIO_BASE * 1.7 * (k + o.k) * 0.6,
    );
  /** ¿Está en la orilla? Ni tierra adentro ni rodeado de agua. */
  const orilla = (x: number, y: number) => {
    let mar = 0;
    for (let i = 0; i < 8; i++) {
      const g = (i / 8) * Math.PI * 2;
      const r = RADIO_BASE * 1.7 * k;
      if (costa && !costa.esTierra(x + Math.cos(g) * r, y + Math.sin(g) * r)) mar++;
    }
    return mar >= 2 && mar <= 5;
  };
  let mejor: Punto = ancla;
  let nota = -Infinity;
  for (let dy = -alcance; dy <= alcance; dy += paso)
    for (let dx = -alcance; dx <= alcance; dx += paso) {
      const lejos = Math.hypot(dx, dy);
      if (lejos > alcance) continue;
      const x = ancla[0] + dx;
      const y = ancla[1] + dy;
      // Lo mejor posible aquí ya no gana: se ahorra mirar el terreno.
      const sinTierra =
        -pisa(x, y, ancla) * 0.75 -
        cerca.reduce((n, v) => n + pisa(x, y, v), 0) * 0.9 -
        lejos * (costa ? 0.001 : 0.003) +
        (dx < 0 ? 0.03 : 0);
      if (sinTierra + (costa ? 1.5 : 1) <= nota || choca(x, y)) continue;
      let suelo = 0;
      for (const u of [-1, 0, 1])
        for (const v of [-0.8, 0, 0.7])
          if (dentro(x + u * RADIO_BASE * k, y + v * RADIO_BASE * k)) suelo++;
      const n = suelo / 9 + sinTierra + (costa && suelo > 5 && orilla(x, y) ? 0.5 : 0);
      if (n > nota) {
        nota = n;
        mejor = [x, y];
      }
    }
  return mejor;
}

interface Base {
  id: string;
  tipo: Construccion;
  g: SVGGElement;
  /** Dónde está construida (unidades del mapa) y a qué escala. */
  sitio?: Punto;
  k: number;
  /** Colores con los que está dibujada (fundador y dueño actual). */
  colores?: string;
  /** Tamaño de su territorio (`ladoDe`). */
  lado?: number;
}

export interface CapaBases {
  actualizar(estado: EstadoMapa): void;
  /** Dónde está el muelle (o el misil del arsenal) de un territorio, o null si no lo hay. */
  puerto(id: string): Punto | null;
  misil(id: string): Punto | null;
  /** Dónde está en el suelo la plataforma del misil, y a qué escala. */
  plataforma(id: string): { sitio: Punto; k: number } | null;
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
  esTierra: (x: number, y: number) => boolean,
): CapaBases {
  /** Por `tipo:territorio`: en uno puede haber una capital y, además, el arsenal o el puerto. */
  const bases = new Map<string, Base>();
  let medida: MedidaBases | null = null;
  let corridas: ReadonlyMap<string, number> = new Map();

  const mover = (b: Base) => {
    if (!b.sitio) return;
    const x = b.sitio[0] + (corridas.get(b.id) ?? 0);
    b.g.setAttribute("transform", `translate(${x} ${b.sitio[1]}) scale(${b.k})`);
  };

  const colocar = (b: Base) => {
    const { id } = b;
    const ancla = anclas[id];
    if (!ancla || !medida) return;
    const camino = caminos.get(id);
    const dentro = (x: number, y: number) =>
      !camino?.isPointInFill || camino.isPointInFill(new DOMPoint(x, y));
    const vecinas = Object.entries(anclas)
      .filter(([otro]) => otro !== id)
      .map(([, a]) => a);
    b.lado ??= ladoDe(camino);
    b.k = tamanoBase(
      b.lado,
      medida.escala,
      b.tipo === "capital" ? ANCHO_MINIMO : ANCHO_MINIMO_LUGAR,
    );
    const ocupados = [...bases.values()].flatMap((o) =>
      o !== b && o.id === id && o.sitio ? [{ sitio: o.sitio, k: o.k }] : [],
    );
    b.sitio = sitioBase(ancla, vecinas, medida.insignia, b.k, dentro, {
      ocupados,
      ...(b.tipo === "puerto" && Number.isFinite(b.lado)
        ? { costa: { esTierra, alcance: b.lado } }
        : {}),
    });
    mover(b);
  };

  const crear = (id: string, tipo: Construccion): Base => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `construccion ${tipo}`);
    g.dataset.territorio = id;
    // Sin 3D (o mientras se dibuja) queda un signo.
    const signo = document.createElementNS(NS, "text");
    signo.setAttribute("text-anchor", "middle");
    signo.textContent = SIGNO[tipo];
    g.appendChild(signo);
    if (puedeAnimar()) g.classList.add("sube");
    capa.appendChild(g);
    const b: Base = { id, tipo, g, k: 1 };
    bases.set(`${tipo}:${id}`, b);
    colocar(b);
    return b;
  };

  const pintar = (b: Base, fundador: string, dueno: string) => {
    const colores = `${fundador}|${dueno}`;
    if (b.colores === colores) return;
    const conquistada = b.colores !== undefined && puedeAnimar();
    b.colores = colores;
    void imagenDe(b.tipo, fundador, dueno).then((url) => {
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
      const hay = new Set<Base>();
      const poner = (id: string, tipo: Construccion, fundador: string) => {
        const e = estado[id];
        if (!e || !anclas[id]) return;
        const b = bases.get(`${tipo}:${id}`) ?? crear(id, tipo);
        hay.add(b);
        b.g.style.display = "";
        b.g.classList.toggle("apagada", e.resaltado === "atenuado");
        pintar(b, fundador, e.color);
      };
      for (const [id, e] of Object.entries(estado)) {
        if (e.lugar) poner(id, e.lugar, e.color);
        if (e.cuartel) poner(id, "capital", e.cuartel);
      }
      for (const b of bases.values()) if (!hay.has(b)) b.g.style.display = "none";
    },
    puerto: (id) => bases.get(`puerto:${id}`)?.sitio ?? null,
    misil(id) {
      const b = bases.get(`arsenal:${id}`);
      return b?.sitio ? [b.sitio[0] + MISIL_BASE.x * b.k, b.sitio[1] + MISIL_BASE.y * b.k] : null;
    },
    plataforma(id) {
      const b = bases.get(`arsenal:${id}`);
      if (!b?.sitio) return null;
      const { x, y } = PLATAFORMA_BASE;
      return { sitio: [b.sitio[0] + x * b.k, b.sitio[1] + y * b.k], k: b.k };
    },
    medir(nueva) {
      if (medida?.escala === nueva.escala && medida.insignia[0] === nueva.insignia[0]) return;
      medida = nueva;
      for (const b of bases.values()) delete b.sitio;
      for (const b of bases.values()) colocar(b);
    },
    desplazar(d) {
      corridas = d;
      for (const b of bases.values()) mover(b);
    },
  };
}
