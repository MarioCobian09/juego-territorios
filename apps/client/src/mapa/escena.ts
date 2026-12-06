// Escena del mapa: inserta el SVG una sola vez y, después, solo cambia atributos, clases y las
// capas auxiliares (resaltes, selección, insignias). Sin React: MapView la maneja.
import {
  detalleDe,
  escalaContraria,
  escalaPantalla,
  limitar,
  vistaGeneral,
  type Camara,
  type Geometria,
} from "./camara";
import { ALTO_INSIGNIA, crearCapaInsignias, type CapaInsignias } from "./insignias";
import type { EstadoMapa, ResaltadoMapa } from "./tipos";
import type { RecursosMapa } from "./recursos";

const NS = "http://www.w3.org/2000/svg";
const CLASES_RESALTADO: ResaltadoMapa[] = ["elegible", "destino", "seleccionado", "atenuado"];

export interface Escena {
  camara(): Camara;
  geometria(): Geometria;
  /** Escala real: píxeles de pantalla por unidad del mapa. */
  escala(): number;
  /** Aplica la cámara (corrigiéndola para que el mapa no se salga de la vista). */
  fijarCamara(c: Camara): void;
  /** Vuelve a medir la vista (cambio de tamaño de la ventana) y reajusta la cámara. */
  medir(): void;
  aplicarEstado(estado: EstadoMapa): void;
  /** Id del territorio bajo un objetivo de evento, o null si es el fondo. */
  territorioEn(objetivo: EventTarget | null): string | null;
  destruir(): void;
}

function crearCapa(raiz: SVGSVGElement, id: string, antesDe: Element | null): SVGGElement {
  const g = document.createElementNS(NS, "g");
  g.setAttribute("id", id);
  g.setAttribute("pointer-events", "none");
  raiz.insertBefore(g, antesDe);
  return g;
}

/**
 * Inserta el SVG dentro de `lienzo`. `vista` es el elemento visible (recorta y se mide); `lienzo`
 * es el que se mueve y escala con la cámara.
 */
export function crearEscena(
  vista: HTMLElement,
  lienzo: HTMLElement,
  recursos: RecursosMapa,
): Escena {
  lienzo.innerHTML = recursos.svg;
  const raiz = lienzo.querySelector("svg");
  if (!raiz) throw new Error("El SVG del mapa no tiene elemento <svg>");

  const caminos = new Map<string, SVGPathElement>();
  for (const p of raiz.querySelectorAll<SVGPathElement>("path.territorio[id]")) {
    caminos.set(p.id, p);
  }
  const rutas = Array.from(raiz.querySelectorAll<SVGPathElement>("#rutas [data-ruta]"));

  // Capas que agrega la vista (SPEC-MAP-001 §2.1): entre los contornos de continente y los nombres.
  const nombres = raiz.querySelector("#nombres");
  // Rótulos de territorio: cada uno se coloca justo debajo de su insignia (ver `colocarNombres`).
  const rotulos = Array.from(raiz.querySelectorAll<SVGTextElement>("#nombres text[data-territorio]"));
  const posicionRotulos = new Map<SVGTextElement, [number, number]>();
  for (const t of rotulos) {
    const x = Number(t.getAttribute("x"));
    const y = Number(t.getAttribute("y"));
    if (Number.isFinite(x) && Number.isFinite(y)) posicionRotulos.set(t, [x, y]);
  }
  let contraRotulos = Number.NaN;
  const capaResaltes = crearCapa(raiz, "capa-resaltes", nombres);
  const capaSeleccion = crearCapa(raiz, "capa-seleccion", nombres);
  const insignias: CapaInsignias = crearCapaInsignias(raiz, recursos.anclas);

  let geometria: Geometria = {
    mapaAncho: recursos.ancho,
    mapaAlto: recursos.alto,
    vistaAncho: 0,
    vistaAlto: 0,
  };
  let camara: Camara = { zoom: 1, x: 0, y: 0 };
  let firmaResaltes = "";
  let firmaSeleccion = "";

  /**
   * La insignia mide lo mismo en pantalla a cualquier zoom y el rótulo escala con el mapa, así que
   * el desplazamiento del rótulo se recalcula con la escala: su borde superior queda unos píxeles
   * por debajo de la insignia y centrado en su ancla.
   */
  const colocarNombres = (contra: number) => {
    if (contra === contraRotulos) return;
    contraRotulos = contra;
    const margen = 3;
    for (const [texto, [x, y]] of posicionRotulos) {
      const ancla = recursos.anclas[texto.getAttribute("data-territorio") ?? ""];
      if (!ancla) continue;
      // El texto de 10 unidades tiene su línea base ~7,5 unidades bajo su borde superior.
      const dx = ancla[0] - x;
      const dy = ancla[1] + (ALTO_INSIGNIA / 2 + margen) * contra + 7.5 - y;
      texto.setAttribute("transform", `translate(${dx} ${dy})`);
    }
  };

  const aplicarCamara = () => {
    const s = escalaPantalla(camara, geometria);
    raiz.style.transformOrigin = "0 0";
    raiz.style.transform = `translate(${camara.x}px, ${camara.y}px) scale(${s})`;
    lienzo.dataset.zoom = String(camara.zoom);
    lienzo.dataset.detalle = detalleDe(camara.zoom);
    const contra = escalaContraria(camara, geometria);
    insignias.escalar(contra);
    colocarNombres(contra);
  };

  const medir = () => {
    geometria = {
      ...geometria,
      vistaAncho: vista.clientWidth,
      vistaAlto: vista.clientHeight,
    };
    camara = limitar(camara, geometria);
    aplicarCamara();
  };

  const clonarContorno = (id: string, clase: string): SVGPathElement | null => {
    const origen = caminos.get(id);
    if (!origen) return null;
    const c = document.createElementNS(NS, "path");
    c.setAttribute("d", origen.getAttribute("d") ?? "");
    c.setAttribute("class", clase);
    c.setAttribute("data-territorio", id);
    return c;
  };

  const rellenar = (capa: SVGGElement, ids: string[], clase: string) => {
    capa.replaceChildren();
    for (const id of ids) {
      const c = clonarContorno(id, clase);
      if (c) capa.appendChild(c);
    }
  };

  const territorioEn = (objetivo: EventTarget | null): string | null => {
    if (!(objetivo instanceof Element)) return null;
    const p = objetivo.closest("path.territorio[id]");
    return p && caminos.has(p.id) ? p.id : null;
  };

  const escena: Escena = {
    camara: () => camara,
    geometria: () => geometria,
    escala: () => escalaPantalla(camara, geometria),
    fijarCamara(c) {
      camara = limitar(c, geometria);
      aplicarCamara();
    },
    medir,
    aplicarEstado(estado) {
      for (const [id, camino] of caminos) {
        const e = estado[id];
        if (e) camino.style.setProperty("fill", e.color);
        else camino.style.removeProperty("fill");
        for (const r of CLASES_RESALTADO) {
          camino.classList.toggle(`res-${r}`, e?.resaltado === r);
        }
      }

      // Los contornos de «elegible», «destino» y «seleccionado» se dibujan en capas superiores
      // para que no los tape el borde de los vecinos. Solo se reconstruyen si cambian.
      const con = (r: ResaltadoMapa) =>
        Object.keys(estado)
          .filter((id) => estado[id]?.resaltado === r && caminos.has(id))
          .sort();
      const elegibles = con("elegible");
      const destinos = con("destino");
      const seleccionados = con("seleccionado");

      const firmaR = `${elegibles.join(",")}|${destinos.join(",")}`;
      if (firmaR !== firmaResaltes) {
        firmaResaltes = firmaR;
        capaResaltes.replaceChildren();
        for (const id of elegibles) {
          const c = clonarContorno(id, "resalte resalte-elegible");
          if (c) capaResaltes.appendChild(c);
        }
        for (const id of destinos) {
          const c = clonarContorno(id, "resalte resalte-destino");
          if (c) capaResaltes.appendChild(c);
        }
      }

      const firmaS = seleccionados.join(",");
      if (firmaS !== firmaSeleccion) {
        firmaSeleccion = firmaS;
        rellenar(capaSeleccion, seleccionados, "resalte resalte-seleccion");
        // Las rutas marítimas que usa el territorio seleccionado se destacan.
        const sel = new Set(seleccionados);
        for (const r of rutas) {
          const extremos = (r.getAttribute("data-ruta") ?? "").split("|");
          r.classList.toggle("ruta-activa", extremos.some((x) => sel.has(x)));
        }
      }

      insignias.actualizar(estado);
    },
    territorioEn,
    destruir() {
      lienzo.replaceChildren();
    },
  };

  camara = vistaGeneral(geometria);
  medir();
  return escena;
}
