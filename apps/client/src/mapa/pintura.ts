// Pintura de conquista: cuando un territorio cambia de color (cambia de dueño), el color nuevo lo
// cubre poco a poco, en un círculo que crece desde el lado por el que lo atacaron (o su centro). Mientras dura, el territorio conserva
// el color de antes y encima va una copia con el nuevo, recortada por ese círculo.

const NS = "http://www.w3.org/2000/svg";
/** Duración de la pintura (ms). */
import { dur } from "../estado/velocidad";
export const PINTURA_MS = 900;

interface EnCurso {
  copia: SVGPathElement;
  /** Color que queda al terminar (el último pedido). */
  color: string;
  /** Color de antes, el que conserva el territorio mientras se pinta. */
  anterior: string;
}

export interface Pintura {
  /**
   * Relleno que debe llevar ahora el territorio `id`, que debería verse de `color` (`relleno` es ese
   * color ya con su atenuado). Si el color cambió respecto de la vez anterior, arranca la pintura y
   * devuelve el color de antes hasta que termine.
   */
  relleno(
    id: string,
    color: string | undefined,
    relleno: string | undefined,
    /** Tono (apagado, aclarado…) que lleva ahora el territorio: se aplica también al color de antes. */
    tono?: (color: string) => string,
  ): string | undefined;
  /** De dónde viene el ataque a cada territorio (puntos del mapa): por ese lado entra el color. */
  origenes(puntos: ReadonlyMap<string, readonly [number, number]>): void;
  destruir(): void;
}

/**
 * Centro del círculo que pinta la caja de un territorio y radio para cubrirla entera: el punto de la caja
 * más cercano a `desde` (el borde de ataque) o, sin ataque, su centro.
 */
export function entrada(
  caja: { x: number; y: number; width: number; height: number },
  desde?: readonly [number, number],
): { x: number; y: number; radio: number } {
  const x1 = caja.x + caja.width;
  const y1 = caja.y + caja.height;
  const x = desde ? Math.min(x1, Math.max(caja.x, desde[0])) : caja.x + caja.width / 2;
  const y = desde ? Math.min(y1, Math.max(caja.y, desde[1])) : caja.y + caja.height / 2;
  return {
    x,
    y,
    radio: Math.hypot(Math.max(x - caja.x, x1 - x), Math.max(y - caja.y, y1 - y)) + 2,
  };
}

export function crearPintura(
  capa: SVGGElement,
  caminos: ReadonlyMap<string, SVGPathElement>,
  alTerminar: (id: string) => void,
): Pintura {
  const ultimo = new Map<string, string>();
  const enCurso = new Map<string, EnCurso>();
  const marcos = new Set<number>();
  let origenes: ReadonlyMap<string, readonly [number, number]> = new Map();
  let n = 0;

  const empezar = (id: string, color: string, anterior: string): boolean => {
    const camino = caminos.get(id);
    let caja: DOMRect | undefined;
    try {
      caja = camino?.getBBox?.();
    } catch {
      caja = undefined;
    }
    if (!camino || !caja || caja.width <= 0) return false; // sin diseño (pruebas): sin animación
    const idClip = `pintura-${++n}`;
    const clip = document.createElementNS(NS, "clipPath");
    clip.setAttribute("id", idClip);
    const circulo = document.createElementNS(NS, "circle");
    const { x: cx, y: cy, radio } = entrada(caja, origenes.get(id));
    circulo.setAttribute("cx", String(cx));
    circulo.setAttribute("cy", String(cy));
    circulo.setAttribute("r", "0");
    clip.appendChild(circulo);
    const copia = document.createElementNS(NS, "path");
    copia.setAttribute("d", camino.getAttribute("d") ?? "");
    copia.setAttribute("class", "pintura-conquista");
    copia.setAttribute("clip-path", `url(#${idClip})`);
    copia.style.fill = color;
    capa.append(clip, copia);
    enCurso.set(id, { copia, color, anterior });
    const t0 = performance.now();
    const paso = (ahora: number) => {
      // El primer cuadro puede traer una marca anterior a t0: se acota a [0, 1].
      const t = Math.min(1, Math.max(0, (ahora - t0) / dur(PINTURA_MS)));
      const e = 1 - Math.pow(1 - t, 2);
      circulo.setAttribute("r", String(radio * e));
      if (t < 1) {
        const m = requestAnimationFrame(paso);
        marcos.add(m);
        return;
      }
      clip.remove();
      copia.remove();
      enCurso.delete(id);
      alTerminar(id);
    };
    marcos.add(requestAnimationFrame(paso));
    return true;
  };

  return {
    relleno(id, color, relleno, tono = (c) => c) {
      if (color === undefined) {
        ultimo.delete(id);
        return relleno;
      }
      const previo = ultimo.get(id);
      ultimo.set(id, color);
      const curso = enCurso.get(id);
      if (curso) {
        curso.color = color;
        curso.copia.style.fill = relleno ?? color;
        return tono(curso.anterior);
      }
      const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
      if (
        previo !== undefined &&
        previo !== color &&
        !reducir &&
        empezar(id, relleno ?? color, previo)
      )
        return tono(previo);
      return relleno;
    },
    origenes(puntos) {
      origenes = puntos;
    },
    destruir() {
      for (const m of marcos) cancelAnimationFrame(m);
      capa.replaceChildren();
      enCurso.clear();
    },
  };
}
