// Escena del mapa: inserta el SVG una sola vez y, después, solo cambia atributos, clases y las
// capas auxiliares (resaltes, selección, insignias). Sin React: MapView la maneja.
import { dibujarFlechas, type Flecha } from "./flechas";
import {
  detalleDe,
  PX_NOMBRE,
  encuadrar,
  escalaBono,
  escalaContraria,
  escalaNombre,
  escalaPantalla,
  factorInsignia,
  limitar,
  vistaGeneral,
  type Camara,
  type Caja,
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
  fijarCamara(c: Camara, holgura?: number): void;
  /** Llena la vista con el mapa (recortándolo) en vez de encajarlo entero. */
  cubrir(si: boolean): void;
  /** Mar extra (fracción de la vista) que se puede recorrer más allá del mapa, en los cuatro lados. */
  margenMar(fraccion: number): void;
  /** Devuelve la cámara a sus límites con una animación corta (rebote tras estirar el borde). */
  rebotar(): void;
  /** Posición en pantalla (px de la vista) del ancla de un territorio. */
  posicionPantalla(id: string): { x: number; y: number } | null;
  /** Avisa cada vez que cambia la cámara; devuelve la baja. */
  alCambiarCamara(f: () => void): () => void;
  /** Vuelve a medir la vista (cambio de tamaño de la ventana) y reajusta la cámara. */
  medir(): void;
  aplicarEstado(estado: EstadoMapa): void;
  /** Dibuja las flechas de ataque (vacío: ninguna). */
  flechas(lista: readonly Flecha[]): void;
  /** Gira las insignias para compensar un giro del mapa (grados). */
  girarInsignias(grados: number): void;
  /** Encuadra los territorios dados (vista general si no hay ninguno). */
  encuadrar(ids: readonly string[]): void;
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
/** Margen (px) que las píldoras de continente dejan al borde de la vista. */
const MARGEN_BONO = 4;

export function crearEscena(
  vista: HTMLElement,
  lienzo: HTMLElement,
  recursos: RecursosMapa,
): Escena {
  lienzo.innerHTML = recursos.svg;
  const raiz = lienzo.querySelector("svg");
  if (!raiz) throw new Error("El SVG del mapa no tiene elemento <svg>");
  if (!raiz.hasAttribute("viewBox"))
    raiz.setAttribute("viewBox", `0 0 ${recursos.ancho} ${recursos.alto}`);

  const caminos = new Map<string, SVGPathElement>();
  for (const p of raiz.querySelectorAll<SVGPathElement>("path.territorio[id]")) {
    caminos.set(p.id, p);
  }
  const rutas = Array.from(raiz.querySelectorAll<SVGPathElement>("#rutas [data-ruta]"));

  // Capas que agrega la vista (SPEC-MAP-001 §2.1): entre los contornos de continente y los nombres.
  const nombres = raiz.querySelector("#nombres");
  // Rótulos de territorio: cada uno se coloca justo debajo de su insignia (ver `colocarNombres`).
  const rotulos = Array.from(
    raiz.querySelectorAll<SVGTextElement>("#nombres text[data-territorio]"),
  );
  const posicionRotulos = new Map<SVGTextElement, [number, number]>();
  for (const t of rotulos) {
    const x = Number(t.getAttribute("x"));
    const y = Number(t.getAttribute("y"));
    if (Number.isFinite(x) && Number.isFinite(y)) posicionRotulos.set(t, [x, y]);
  }
  // Píldoras de bono de continente (`#bonos`): cada una se posiciona con `translate(x,y)`; se les
  // añade una contra-escala para que no crezcan con el mapa (el CSS las oculta desde 1,5×).
  const posicionBonos = new Map<SVGGElement, { x: number; y: number; medio: number }>();
  for (const g of raiz.querySelectorAll<SVGGElement>("#bonos > g[data-continente]")) {
    const m = /translate\(\s*([-\d.]+)[ ,]+([-\d.]+)\s*\)/.exec(g.getAttribute("transform") ?? "");
    if (m) {
      const medio = Number(g.querySelector("rect")?.getAttribute("width") ?? 0) / 2;
      posicionBonos.set(g, { x: Number(m[1]), y: Number(m[2]), medio });
    }
  }
  let claveRotulos = "";
  const capaResaltes = crearCapa(raiz, "capa-resaltes", nombres);
  const capaSeleccion = crearCapa(raiz, "capa-seleccion", nombres);
  const capaFlechas = crearCapa(raiz, "capa-flechas", nombres);
  const insignias: CapaInsignias = crearCapaInsignias(raiz, recursos.anclas);

  let geometria: Geometria = {
    mapaAncho: recursos.ancho,
    mapaAlto: recursos.alto,
    vistaAncho: 0,
    vistaAlto: 0,
  };
  let camara: Camara = { zoom: 1, x: 0, y: 0 };
  let animacion = 0;
  const oyentes = new Set<() => void>();
  let firmaResaltes = "";
  let firmaSeleccion = "";

  /**
   * Los rótulos no escalan con el mapa: se contra-escalan para medir `PX_NOMBRE` en pantalla y se
   * colocan bajo su insignia (cuyo alto en pantalla crece con √zoom), centrados en su ancla.
   */
  const colocarNombres = () => {
    const s = escalaPantalla(camara, geometria);
    const clave = `${s}|${camara.zoom}`;
    if (clave === claveRotulos) return;
    claveRotulos = clave;
    const k = escalaNombre(camara, geometria);
    const margen = 3;
    // Borde superior del texto: bajo la insignia; la línea base queda 0,75 de la letra más abajo.
    const bajada =
      ((ALTO_INSIGNIA / 2) * factorInsignia(camara.zoom) + margen + PX_NOMBRE * 0.75) / s;
    for (const [texto, [x, y]] of posicionRotulos) {
      const ancla = recursos.anclas[texto.getAttribute("data-territorio") ?? ""];
      if (!ancla) continue;
      texto.setAttribute(
        "transform",
        `translate(${ancla[0]} ${ancla[1] + bajada}) scale(${k}) translate(${-x} ${-y})`,
      );
    }
  };

  const aplicarCamara = () => {
    const s = escalaPantalla(camara, geometria);
    // El SVG se dibuja a su tamaño en pantalla (no con `scale`): así el vector se rasteriza nítido
    // también cuando el mapa se inclina en 3D. El desplazamiento sí va con `translate`.
    raiz.style.transformOrigin = "0 0";
    raiz.style.width = `${recursos.ancho * s}px`;
    raiz.style.height = `${recursos.alto * s}px`;
    raiz.style.transform = `translate(${camara.x}px, ${camara.y}px)`;
    lienzo.dataset.zoom = String(camara.zoom);
    lienzo.dataset.detalle = detalleDe(camara.zoom);
    insignias.escalar(escalaContraria(camara, geometria));
    const kb = escalaBono(camara, geometria);
    // Cada píldora se desplaza lo justo para verse entera dentro de la vista (no se recorta en el borde).
    for (const [g, p] of posicionBonos) {
      let x = p.x;
      if (geometria.vistaAncho > 0) {
        const mitad = p.medio * kb;
        const min = (MARGEN_BONO - camara.x) / s + mitad;
        const max = (geometria.vistaAncho - MARGEN_BONO - camara.x) / s - mitad;
        if (min <= max) x = Math.min(max, Math.max(min, x));
      }
      g.setAttribute("transform", `translate(${x} ${p.y}) scale(${kb})`);
    }
    colocarNombres();
    for (const f of oyentes) f();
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
    fijarCamara(c, holgura = 0) {
      camara = limitar(c, geometria, holgura);
      aplicarCamara();
    },
    cubrir(si) {
      if (geometria.cubrir === si) return;
      geometria = { ...geometria, cubrir: si };
      camara = si ? vistaGeneral(geometria) : limitar(camara, geometria);
      aplicarCamara();
    },
    margenMar(fraccion) {
      if ((geometria.margenMar ?? 0) === fraccion) return;
      geometria = { ...geometria, margenMar: fraccion };
      camara = limitar(camara, geometria);
      aplicarCamara();
    },
    rebotar() {
      const destino = limitar(camara, geometria);
      const desde = camara;
      if (destino.x === desde.x && destino.y === desde.y) return;
      if (animacion) cancelAnimationFrame(animacion);
      const t0 = performance.now();
      const paso = (ahora: number) => {
        const t = Math.min(1, (ahora - t0) / 260);
        const e = 1 - Math.pow(1 - t, 3);
        camara = {
          zoom: desde.zoom,
          x: desde.x + (destino.x - desde.x) * e,
          y: desde.y + (destino.y - desde.y) * e,
        };
        aplicarCamara();
        animacion = t < 1 ? requestAnimationFrame(paso) : 0;
      };
      animacion = requestAnimationFrame(paso);
    },
    posicionPantalla(id) {
      const a = recursos.anclas[id];
      if (!a) return null;
      const s = escalaPantalla(camara, geometria);
      return { x: camara.x + a[0] * s, y: camara.y + a[1] * s };
    },
    alCambiarCamara(f) {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    medir,
    aplicarEstado(estado) {
      for (const [id, camino] of caminos) {
        const e = estado[id];
        if (e)
          camino.style.setProperty(
            "fill",
            e.resaltado === "atenuado" ? `color-mix(in srgb, ${e.color} 45%, #000)` : e.color,
          );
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
          r.classList.toggle(
            "ruta-activa",
            extremos.some((x) => sel.has(x)),
          );
        }
      }

      insignias.actualizar(estado);
    },
    flechas(lista) {
      dibujarFlechas(capaFlechas, recursos.anclas, lista);
    },
    girarInsignias(grados) {
      insignias.girar(grados);
    },
    encuadrar(ids) {
      const cajas = ids.flatMap((id) => {
        const camino = caminos.get(id);
        const ancla = recursos.anclas[id];
        let caja: Caja | null = null;
        try {
          const b = camino?.getBBox?.();
          if (b && b.width > 0 && b.height > 0)
            caja = { x: b.x, y: b.y, ancho: b.width, alto: b.height };
        } catch {
          // sin diseño (pruebas): se usa el ancla
        }
        if (!caja && ancla) caja = { x: ancla[0] - 20, y: ancla[1] - 20, ancho: 40, alto: 40 };
        return caja ? [caja] : [];
      });
      escena.fijarCamara(encuadrar(cajas, geometria));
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
