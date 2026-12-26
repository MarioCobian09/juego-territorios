// Escena del mapa: inserta el SVG una sola vez y, después, solo cambia atributos, clases y las
// capas auxiliares (resaltes, selección, insignias). Sin React: MapView la maneja.
import { dibujarFlechas, type Flecha } from "./flechas";
import {
  detalleDe,
  escalaBase,
  tamanoInsignia,
  PX_NOMBRE,
  encuadrar,
  escalaBono,
  escalaContraria,
  escalaNombre,
  escalaPantalla,
  factorInsignia,
  limitar,
  encuadrarEnPostura,
  vistaGeneral,
  type Camara,
  type Caja,
  type Geometria,
  type MargenEncuadre,
  type Postura,
  type Punto,
} from "./camara";
import { aligerarCosta } from "./costa";
import { crearPintura } from "./pintura";
import { suavizarContornos } from "./suavizar";
import { sonar } from "../audio/efectos";
import { dur } from "../estado/velocidad";
import { crearCapaArboles, type Arbolado, type Claro } from "./arboles";
import { crearCapaBases } from "./bases";
import { GOLPE_PLACA, hayWebGL } from "./base3d";
import { crearCapaEfectos, puedeAnimar } from "./efectos";
import { mascaraTierra, rutaPorMar } from "./rutaMar";
import { muestrear, type RutaBarco } from "./barco";
import type { DatosBarco } from "./tres/actos";
import type { Tramo } from "./tres/actosReinos";
import type { Teatro } from "./tres/teatro";
import { ALTO_INSIGNIA, anchoInsignia, crearCapaInsignias, type CapaInsignias } from "./insignias";
import type { DinamicaMapa, EstadoMapa, GestaMapa, ResaltadoMapa, ZonaMapa } from "./tipos";
import type { RecursosMapa } from "./recursos";

const NS = "http://www.w3.org/2000/svg";
/** Parte del asalto (0 a 1) en que caen las piedras de la catapulta. */
const CAEN_PIEDRAS = 0.5;
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;
type Punto2 = readonly [number, number];
const CLASES_RESALTADO: ResaltadoMapa[] = [
  "elegible",
  "destino",
  "seleccionado",
  "atenuado",
  "objetivo",
];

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
  posicionPantalla(id: string, c?: Camara): { x: number; y: number } | null;
  /** Avisa cada vez que cambia la cámara; devuelve la baja. */
  alCambiarCamara(f: () => void): () => void;
  /** Vuelve a medir la vista (cambio de tamaño de la ventana) y reajusta la cámara. */
  medir(): void;
  aplicarEstado(estado: EstadoMapa): void;
  /** Dibuja las flechas de ataque (vacío: ninguna). */
  flechas(lista: readonly Flecha[]): void;
  /** Gira las insignias para compensar un giro del mapa (grados). */
  girarInsignias(grados: number): void;
  /** Perfila las zonas dadas y escribe su nombre encima (vacío: ninguna). */
  zonas(lista: readonly ZonaMapa[]): void;
  /** Deja visibles solo los nombres de estos territorios (null: todos). */
  soloNombres(ids: readonly string[] | null): void;
  /** Pelea de dados: lo que no pelea se apaga más y los círculos se ocultan (van en el HUD). */
  pelea(si: boolean): void;
  /** Explosión en la insignia de un territorio (perdió ejércitos en una batalla). */
  estallar(id: string): void;
  /** De qué territorio viene el último ataque a cada uno (la conquista se pinta desde ese lado). */
  origenesAtaque(origenes: Readonly<Record<string, string>>): void;
  /** Una ficha con `n` ejércitos viaja de un territorio a otro. */
  viajar(desde: string, hasta: string, glifo: string): void;
  /** «+n» que sube y se desvanece sobre la insignia (otro jugador colocó ejércitos). */
  sumar(id: string, n: number): void;
  /** Lo que pasa con las dinámicas: el misil que cae, la bomba recibida, el blindaje (null: nada). */
  dinamica(d: DinamicaMapa | null): void;
  /** Una marcha, un asedio o una obra de Reinos (ADR-0047). */
  gesta(g: GestaMapa): void;
  /** Encuadra los territorios dados (vista general si no hay ninguno); con `ms`, animado. Devuelve la cámara final. */
  encuadrar(
    ids: readonly string[],
    ms?: number,
    desplazados?: Record<string, number>,
    margen?: MargenEncuadre,
    postura?: Postura,
  ): Camara;
  /** Ángulo (grados) de la recta que va del ancla de `a` a la de `b`. */
  angulo(a: string, b: string): number;
  /**
   * Lado de la copia del mapa que pone a `b` junto a `a` cuando el camino corto cruza el borde
   * (Alaska ↔ Kamchatka): -1 izquierda, 1 derecha, 0 si no hace falta.
   */
  ladoEnvolver(a: string, b: string): -1 | 0 | 1;
  /** Muestra (lado ≠ 0) o quita la copia del mapa; `desplazados`: territorios que se ven en la copia. */
  envolver(lado: -1 | 0 | 1, desplazados?: Record<string, number>): void;
  /** Desplazamiento (unidades del mapa) con el que se ve un territorio ahora (0 si es el original). */
  desplazamiento(id: string): number;
  /** Ancho del mapa en unidades del SVG. */
  anchoMapa(): number;
  /** Lleva la cámara a `c` con una animación suave de `ms`. */
  irACamara(c: Camara, ms: number): void;
  /** Zoom máximo permitido (4 por defecto; la pelea de dados lo sube). */
  zoomMaximo(z: number | null): void;
  /** Id del territorio bajo un objetivo de evento, o null si es el fondo. */
  /** Territorio tocado; con la copia del mapa visible hace falta el punto (coordenadas de cliente). */
  territorioEn(objetivo: EventTarget | null, punto?: { x: number; y: number }): string | null;
  /** Dibujos sobre el mar (modo Reinos): SVG en coordenadas del mapa, debajo de la tierra. */
  decorar(svg: string): void;
  /** Bosques sobre la tierra; se apartan de la tropa y de las ciudades. */
  plantar(lista: readonly Arbolado[]): void;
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
/** El SVG se dibuja un 60 % más grande que la vista, centrado, para cubrirla al inclinarse. */
const MARGEN_SVG = 1.6;
/** Lo que tarda en caer y encajar la placa del blindaje. */
const CAIDA_PLACA_MS = 950;
/** El avión y el camión vistos de lado, mientras no hay 3D (unidades de una insignia). */
const GLIFO_AVION =
  '<path d="M15 0c0-2-2-3-4-3H3l-6-9h-3l3 9h-6l-3-4h-2l1.6 7L-14 7h2l3-4h6l-3 9h3l6-9h8c2 0 4-1 4-3z" fill="#f6f4ec" stroke="#15191c" stroke-width="1.6" stroke-linejoin="round"/>';
const GLIFO_CAMION =
  '<g stroke="#15191c" stroke-width="1.6" stroke-linejoin="round"><path d="M-13-7H4V5h-17z" fill="#7d8a5c"/><path d="M4-3h6l3 4v4H4z" fill="#f6f4ec"/><circle cx="-8" cy="6" r="3" fill="#2b2f33"/><circle cx="8" cy="6" r="3" fill="#2b2f33"/></g>';

/** Territorios cuyo número cambia con lo que va a verse: hasta entonces se queda como estaba. */
function numerosQueCambian(d: DinamicaMapa): readonly string[] {
  if (d.tipo === "turno") return d.fabricas;
  if (d.tipo === "traslado") return [d.desde, d.hasta];
  return d.tipo === "bomba" ? [d.territorio] : [];
}

export function crearEscena(
  vista: HTMLElement,
  lienzo: HTMLElement,
  recursos: RecursosMapa,
  conFiguras = false,
): Escena {
  lienzo.innerHTML = recursos.svg;
  const raiz = lienzo.querySelector("svg");
  if (!raiz) throw new Error("El SVG del mapa no tiene elemento <svg>");
  if (!raiz.hasAttribute("viewBox"))
    raiz.setAttribute("viewBox", `0 0 ${recursos.ancho} ${recursos.alto}`);

  // Contornos como curvas (los polígonos se veían en zigzag con mucho zoom) y el resplandor de la
  // costa pintado una vez (el filtro en vivo trababa el zoom).
  suavizarContornos(raiz);
  const bajaCosta = aligerarCosta(raiz);

  // El terreno: una imagen translúcida con las luces y sombras de las montañas, ya recortada a la
  // tierra, bajo las fronteras de continente y los números (ADR-0045).
  const continentes = raiz.querySelector("#continentes");
  if (recursos.relieve && continentes) {
    const terreno = document.createElementNS(NS, "image");
    terreno.setAttribute("id", "relieve");
    terreno.setAttribute("width", String(recursos.ancho));
    terreno.setAttribute("height", String(recursos.alto));
    terreno.setAttribute("href", recursos.relieve);
    continentes.before(terreno);
  }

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
  const capaPintura = crearCapa(raiz, "capa-pintura", nombres);
  const capaResaltes = crearCapa(raiz, "capa-resaltes", nombres);
  const capaSeleccion = crearCapa(raiz, "capa-seleccion", nombres);
  let mascara: ReturnType<typeof mascaraTierra> | null = null;
  const esTierra = (x: number, y: number) =>
    (mascara ??= mascaraTierra(
      recursos.ancho,
      recursos.alto,
      [...caminos.values()].map((c) => c.getAttribute("d") ?? ""),
    ))(x, y);
  const arboles = crearCapaArboles(crearCapa(raiz, "capa-arboles", nombres), esTierra);
  const bases = crearCapaBases(
    crearCapa(raiz, "capa-bases", nombres),
    recursos.anclas,
    caminos,
    esTierra,
  );
  /** Los huecos que se dejan entre los árboles. */
  let despejado = "";
  const despejar = () => {
    if (!hayBosque) return;
    const claros: Claro[] = bases.claros();
    const firma = JSON.stringify(claros);
    if (firma === despejado) return;
    despejado = firma;
    arboles.despejar(claros);
  };
  let hayBosque = false;
  const capaSuelo = crearCapa(raiz, "capa-suelo", nombres);
  let enPelea = false;
  const capaFlechas = crearCapa(raiz, "capa-flechas", nombres);
  // Lo que pasa en 3D sobre el mapa: se carga cuando la partida tiene dinámicas (ADR-0046).
  let teatro: Teatro | null = null;
  let teatroPedido = false;
  let destruida = false;
  /** Lo que el tablero está girado, al revés: para que lo alto siga apuntando hacia arriba. */
  let giroContrario = 0;
  const enTres = (): Teatro | null => (teatro?.listo() ? teatro : null);
  const pedirTeatro = () => {
    if (teatroPedido || !hayWebGL() || !puedeAnimar()) return;
    teatroPedido = true;
    void import("./tres/teatro")
      .then((m) => {
        if (destruida) return;
        teatro = m.crearTeatro(lienzo, () => ({
          escala: escalaPantalla(camara, geometria),
          x: camara.x,
          y: camara.y,
          ancho: geometria.vistaAncho,
          alto: geometria.vistaAlto,
          giro: giroContrario,
        }));
      })
      .catch(() => undefined);
  };
  const insignias: CapaInsignias = crearCapaInsignias(raiz, recursos.anclas, (id) => {
    const t = enTres();
    const ancla = recursos.anclas[id];
    if (!t || !ancla) return false;
    const x = ancla[0] + escena.desplazamiento(id);
    t.romper([x, ancla[1]], escalaContraria(camara, geometria), dur(1000));
    return true;
  });
  const efectos = crearCapaEfectos(capaSuelo, crearCapa(raiz, "capa-aire", null));
  /** Territorios cuyo número espera a algo que aún no se ha visto: un misil, un avión, una fábrica. */
  let esperando: readonly string[] = [];
  /** Arsenales cuyo misil nuevo aún no se ha visto llegar. */
  let sinCargar: readonly string[] = [];
  /** Territorio blindado cuya placa no se ve porque aún tiene que caer. */
  let placaEnEspera: string | null = null;

  // Contornos y nombres de las zonas resaltadas (vista de misión); los nombres van encima de todo.
  const capaZonas = crearCapa(raiz, "capa-zonas", capaFlechas);
  const capaRotulosZona = crearCapa(raiz, "capa-rotulos-zona", null);
  let posicionZonas: { texto: SVGTextElement; x: number; y: number }[] = [];
  const colocarZonas = () => {
    const s = escalaPantalla(camara, geometria);
    for (const z of posicionZonas)
      z.texto.setAttribute("transform", `translate(${z.x} ${z.y - 24 / s}) scale(${1 / s})`);
  };

  let geometria: Geometria = {
    mapaAncho: recursos.ancho,
    mapaAlto: recursos.alto,
    vistaAncho: 0,
    vistaAlto: 0,
    figuras: conFiguras,
  };
  let camara: Camara = { zoom: 1, x: 0, y: 0 };
  // Copia del mapa para los ataques entre bordes opuestos (ver `envolver`).
  let base: SVGGElement | null = null;
  let copia: SVGUseElement | null = null;
  let desplazamientos = new Map<string, number>();
  let ultimasFlechas: Parameters<Escena["flechas"]>[0] = [];
  /** El barco que navega: qué ataque es, cuándo zarpó y desde cuándo no se dibuja. */
  let zarpe: { clave: string; en: number; fuera?: number } | null = null;
  type Barco3d = { clave: string; datos: () => DatosBarco };
  let barco3d: Barco3d | null = null;
  const rutasBarco = new Map<string, readonly (readonly [number, number])[] | null>();
  let animacion = 0;
  /** ¿La animación en curso es un viaje a otro encuadre (`irACamara`)? */
  let viajando = false;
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
      ((ALTO_INSIGNIA / 2) * factorInsignia(camara.zoom, conFiguras) + margen + PX_NOMBRE * 0.75) /
      s;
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
    raiz.style.transformOrigin = "0 0";
    const { vistaAncho: vw, vistaAlto: vh } = geometria;
    if (vw > 0 && vh > 0) {
      // El SVG mide la vista (con un margen para cuando el mapa se inclina) y la cámara mueve su
      // viewBox: siempre se rasteriza a la resolución de la pantalla, nítido a cualquier zoom.
      const k = MARGEN_SVG;
      const ox = (-(k - 1) / 2) * vw;
      const oy = (-(k - 1) / 2) * vh;
      raiz.setAttribute(
        "viewBox",
        `${(ox - camara.x) / s} ${(oy - camara.y) / s} ${(vw * k) / s} ${(vh * k) / s}`,
      );
      raiz.style.width = `${vw * k}px`;
      raiz.style.height = `${vh * k}px`;
      raiz.style.transform = `translate(${ox}px, ${oy}px)`;
    } else {
      raiz.style.width = `${recursos.ancho * s}px`;
      raiz.style.height = `${recursos.alto * s}px`;
      raiz.style.transform = `translate(${camara.x}px, ${camara.y}px)`;
    }
    lienzo.dataset.zoom = String(camara.zoom);
    lienzo.dataset.detalle = detalleDe(camara.zoom);
    insignias.escalar(escalaContraria(camara, geometria));
    bases.escalar(escalaContraria(camara, geometria));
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
    colocarZonas();
    for (const f of oyentes) f();
  };

  const medir = () => {
    geometria = {
      ...geometria,
      vistaAncho: vista.clientWidth,
      vistaAlto: vista.clientHeight,
    };
    // Sin acercar, el mapa se vuelve a centrar (al girar el teléfono quedaba corrido a un lado).
    camara =
      geometria.cubrir === true && camara.zoom <= 1
        ? vistaGeneral(geometria)
        : limitar(camara, geometria);
    const s = escalaBase(geometria);
    const k = tamanoInsignia(geometria) / s;
    bases.medir({ escala: s, insignia: [(anchoInsignia("10") / 2) * k, (ALTO_INSIGNIA / 2) * k] });
    despejar();
    aplicarCamara();
  };

  /** Cuánto se agrandan los efectos: siempre visibles, y sin llenar la pantalla con mucho zoom. */
  const escalaEfectos = () =>
    Math.max(0.95, 0.68 / escalaBase(geometria)) / Math.sqrt(Math.max(1, camara.zoom));

  /** Por dónde navega un ataque del puerto; si el camino corto cruza el borde del mapa, también. */
  const rutaBarco = (f: Flecha): RutaBarco | null => {
    const a = bases.puerto(f.desde) ?? recursos.anclas[f.desde];
    const ancla = recursos.anclas[f.hasta];
    if (!a || !ancla) return null;
    const dx = escena.ladoEnvolver(f.desde, f.hasta) * recursos.ancho;
    const b = [ancla[0] + dx, ancla[1]] as const;
    const clave = `${f.desde}|${f.hasta}`;
    let puntos = rutasBarco.get(clave);
    if (puntos === undefined)
      rutasBarco.set(clave, (puntos = rutaPorMar(a, b, esTierra, recursos.alto)));
    if (!puntos || puntos.length < 2) return null;
    const doble = dx !== 0 && (geometria.envolver ?? 0) === 0;
    const ahora = performance.now();
    if (f.tipo === "ataque") {
      const sigue = zarpe?.clave === clave && ahora - (zarpe.fuera ?? ahora) < 1500;
      if (!sigue) sonar("barco");
      zarpe = { clave, en: sigue && zarpe ? zarpe.en : ahora };
      const muestra = enTres() && muestrear(puntos);
      if (muestra)
        barco3d = {
          clave: `${clave}|${zarpe.en}`,
          datos: () => ({
            ...muestra,
            color: f.color ?? "#5f6b75",
            viajeMs: dur(Math.min(2800, Math.max(1500, muestra.largo * 3.6))),
            k: escalaEfectos,
            vuelta: doble ? recursos.ancho : 0,
          }),
        };
    }
    return {
      soloRuta: barco3d !== null,
      puntos,
      destino: b,
      k: escalaEfectos(),
      copias: doble ? [0, -dx] : [0],
      llevaMs: zarpe ? ahora - zarpe.en : 0,
    };
  };

  /** La ruta marítima dibujada en el mapa entre dos territorios, de punta a punta, o null si no hay. */
  const rutaDibujada = (desde: string, hasta: string): Punto2[] | null => {
    const r = rutas.find((x) =>
      [`${desde}|${hasta}`, `${hasta}|${desde}`].includes(x.dataset.ruta ?? ""),
    );
    const a = recursos.anclas[desde];
    if (!r?.getTotalLength || !a) return null;
    const largo = r.getTotalLength();
    const n = Math.max(2, Math.ceil(largo / 12));
    const puntos = Array.from({ length: n + 1 }, (_, i): Punto2 => {
      const p = r.getPointAtLength((largo * i) / n);
      return [p.x, p.y];
    });
    const lejos = (p: Punto2 | undefined) => (p ? Math.hypot(p[0] - a[0], p[1] - a[1]) : 0);
    return lejos(puntos[0]) <= lejos(puntos.at(-1)) ? puntos : puntos.reverse();
  };

  /** De un punto a otro sin meterse en el agua: en línea recta, salvo que haya una bahía en medio. */
  const porTierra = (a: Punto2, b: Punto2): Punto2[] => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
    let agua = 0;
    for (let j = 1; j < n; j++)
      if (!esTierra(mezcla(a[0], b[0], j / n), mezcla(a[1], b[1], j / n))) agua++;
    const rodeo = agua > 2 ? rutaPorMar(a, b, (x, y) => !esTierra(x, y), recursos.alto) : null;
    return rodeo ? [a, ...rodeo.slice(1, -1), b] : [a, b];
  };

  /**
   * De un territorio a otro que queda más cerca por el borde del mapa: cuánto se corre el origen para que el
   * viaje sea recto y, si no se ve la copia pegada a ese lado, el ancho en el que da la vuelta.
   */
  const porElBorde = (desde: string, hasta: string) => {
    const corrido = escena.ladoEnvolver(hasta, desde) * recursos.ancho;
    const seVe = (geometria.envolver ?? 0) !== 0;
    return { corrido, vuelta: corrido !== 0 && !seVe ? recursos.ancho : 0 };
  };

  /** El camino de una tropa: por tierra, de número a número; por una ruta marítima, en nave. */
  const tramosDe = (por: readonly string[]): Tramo[] => {
    const tramos: { mar: boolean; camino: Punto2[] }[] = [];
    const andar = (a: Punto2, b: Punto2) => {
      const ultimo = tramos.at(-1);
      const puntos = porTierra(a, b);
      if (ultimo && !ultimo.mar) ultimo.camino.push(...puntos.slice(1));
      else tramos.push({ mar: false, camino: puntos });
    };
    por.slice(1).forEach((id, i) => {
      const desde = por[i] ?? "";
      const [a, b] = [recursos.anclas[desde], recursos.anclas[id]];
      if (!a || !b) return;
      const mar = rutaDibujada(desde, id);
      const [zarpa, llega] = [mar?.[0], mar?.at(-1)];
      if (!mar || !zarpa || !llega) return andar(a, b);
      andar(a, zarpa);
      tramos.push({ mar: true, camino: mar });
      andar(llega, b);
    });
    return tramos;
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

  /** Puntos del borde de los territorios (o las esquinas de sus cajas, si no hay diseño: pruebas). */
  const contorno = (ids: readonly string[], cajas: readonly Caja[]): Punto[] => {
    const puntos: Punto[] = [];
    for (const id of ids) {
      const camino = caminos.get(id);
      const largo = camino?.getTotalLength?.() ?? 0;
      for (let i = 0; camino && largo > 0 && i < 48; i++) {
        const p = camino.getPointAtLength((largo * i) / 48);
        puntos.push({ x: p.x, y: p.y });
      }
    }
    if (puntos.length > 0) return puntos;
    return cajas.flatMap((c) => [
      { x: c.x, y: c.y },
      { x: c.x + c.ancho, y: c.y },
      { x: c.x, y: c.y + c.alto },
      { x: c.x + c.ancho, y: c.y + c.alto },
    ]);
  };

  const territorioEn = (
    objetivo: EventTarget | null,
    punto?: { x: number; y: number },
  ): string | null => {
    // Toque en la copia del mapa: se busca qué territorio original queda debajo, corrido un mapa.
    if (copia && objetivo === copia && punto) {
      const m = raiz.getScreenCTM?.();
      if (!m) return null;
      const q = new DOMPoint(punto.x, punto.y).matrixTransform(m.inverse());
      const dx = Number(copia.getAttribute("x") ?? 0);
      const enOriginal = new DOMPoint(q.x - dx, q.y);
      for (const [id, camino] of caminos) {
        if (camino.isPointInFill?.(enOriginal)) return id;
      }
      return null;
    }
    if (!(objetivo instanceof Element)) return null;
    const p = objetivo.closest("path.territorio[id]");
    return p && caminos.has(p.id) ? p.id : null;
  };

  /** `color` (el del dueño) con el tono de su resaltado: apagado, aclarado o tal cual. */
  const tono = (color: string, resaltado: ResaltadoMapa | undefined): string =>
    resaltado === "atenuado"
      ? `color-mix(in srgb, ${color} ${enPelea ? 26 : 62}%, var(--apagado, #000))`
      : resaltado === "objetivo"
        ? `color-mix(in srgb, ${color} 78%, #fff)`
        : color;
  const rellenoDe = (e: EstadoMapa[string] | undefined): string | undefined =>
    e === undefined ? undefined : tono(e.relleno ?? e.color, e.resaltado);
  // Al cambiar de dueño, el color nuevo se pinta poco a poco (ver pintura.ts).
  let ultimoEstado: EstadoMapa = {};
  const pintura = crearPintura(capaPintura, caminos, (id) => {
    const relleno = rellenoDe(ultimoEstado[id]);
    if (relleno !== undefined) caminos.get(id)?.style.setProperty("fill", relleno);
  });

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
    zoomMaximo(z) {
      geometria = { ...geometria, zoomMax: z ?? undefined };
    },
    rebotar() {
      const destino = limitar(camara, geometria);
      const desde = camara;
      if (destino.x === desde.x && destino.y === desde.y) return;
      if (viajando) return; // la cámara va a otro sitio: cortarla la dejaba a medio camino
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
    posicionPantalla(id, c = camara) {
      const a = recursos.anclas[id];
      if (!a) return null;
      const s = escalaPantalla(c, geometria);
      return { x: c.x + a[0] * s, y: c.y + a[1] * s };
    },
    irACamara(c, ms) {
      const destino = limitar(c, geometria);
      const desde = camara;
      if (animacion) cancelAnimationFrame(animacion);
      const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
      viajando = ms > 0 && !reducir;
      if (!viajando) {
        camara = destino;
        aplicarCamara();
        return;
      }
      // Se interpola el zoom en escala logarítmica y el punto del mapa que queda en el centro.
      const { vistaAncho: vw, vistaAlto: vh } = geometria;
      const s0 = escalaPantalla(desde, geometria);
      const s1 = escalaPantalla(destino, geometria);
      const m0 = { x: (vw / 2 - desde.x) / s0, y: (vh / 2 - desde.y) / s0 };
      const m1 = { x: (vw / 2 - destino.x) / s1, y: (vh / 2 - destino.y) / s1 };
      const t0 = performance.now();
      const paso = (ahora: number) => {
        const t = Math.min(1, (ahora - t0) / ms);
        // Arranca rápido y frena suave (la curva simétrica parecía «costarle» al empezar).
        const e = 1 - Math.pow(1 - t, 3);
        const zoom = desde.zoom * Math.pow(destino.zoom / desde.zoom, e);
        const s = s0 * Math.pow(s1 / s0, e);
        const mx = m0.x + (m1.x - m0.x) * e;
        const my = m0.y + (m1.y - m0.y) * e;
        camara = t < 1 ? { zoom, x: vw / 2 - mx * s, y: vh / 2 - my * s } : destino;
        viajando = t < 1;
        aplicarCamara();
        animacion = t < 1 ? requestAnimationFrame(paso) : 0;
      };
      animacion = requestAnimationFrame(paso);
    },
    alCambiarCamara(f) {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    medir,
    aplicarEstado(estado) {
      ultimoEstado = estado;
      if (Object.values(estado).some((e) => e.lugar ?? e.construido)) pedirTeatro();
      for (const [id, camino] of caminos) {
        const e = estado[id];
        const relleno = pintura.relleno(id, e?.color, rellenoDe(e), (c) => tono(c, e?.resaltado));
        if (relleno !== undefined) camino.style.setProperty("fill", relleno);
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

      bases.actualizar(estado);
      despejar();
      insignias.actualizar(estado);
    },
    flechas(lista) {
      ultimasFlechas = lista;
      if (zarpe && !lista.some((f) => f.porMar && f.tipo === "ataque"))
        zarpe.fuera ??= performance.now();
      barco3d = null;
      dibujarFlechas(
        capaFlechas,
        recursos.anclas,
        lista,
        recursos.ancho,
        (geometria.envolver ?? 0) !== 0,
        rutaBarco,
      );
      const navega = barco3d as Barco3d | null; // lo puso `rutaBarco` al dibujarla
      teatro?.barco(navega?.clave ?? null, navega?.datos, zarpe ? performance.now() - zarpe.en : 0);
    },
    zonas(lista) {
      capaZonas.replaceChildren();
      capaRotulosZona.replaceChildren();
      posicionZonas = [];
      for (const z of lista) {
        const silueta = raiz.querySelector(`#silueta-${z.id}`);
        if (silueta) {
          const c = document.createElementNS(NS, "path");
          c.setAttribute("d", silueta.getAttribute("d") ?? "");
          c.setAttribute("class", "resalte-zona");
          c.style.stroke = z.color;
          c.style.setProperty("--z", z.color);
          capaZonas.appendChild(c);
        }
        const anclas = z.territorios.flatMap((t) => {
          const a = recursos.anclas[t];
          return a ? [a] : [];
        });
        if (anclas.length === 0) continue;
        const texto = document.createElementNS(NS, "text");
        texto.setAttribute("class", "rotulo-zona");
        texto.setAttribute("text-anchor", "middle");
        texto.textContent = z.nombre;
        capaRotulosZona.appendChild(texto);
        posicionZonas.push({
          texto,
          x: anclas.reduce((n, a) => n + a[0], 0) / anclas.length,
          y: Math.min(...anclas.map((a) => a[1])),
        });
      }
      colocarZonas();
    },
    soloNombres(ids) {
      const ver = ids === null ? null : new Set(ids);
      for (const t of rotulos)
        t.classList.toggle(
          "nombre-oculto",
          ver !== null && !ver.has(t.getAttribute("data-territorio") ?? ""),
        );
    },
    pelea(si) {
      if (si === enPelea) return;
      enPelea = si;
      lienzo.dataset.pelea = si ? "si" : "no";
      escena.aplicarEstado(ultimoEstado);
    },
    estallar(id) {
      insignias.estallar(id);
    },
    sumar(id, n) {
      insignias.sumar(id, n);
    },
    dinamica(d) {
      const cambian = d ? numerosQueCambian(d) : [];
      for (const id of esperando) if (!cambian.includes(id)) insignias.soltar(id);
      esperando = cambian;
      for (const id of cambian) insignias.retener(id);
      // El misil nuevo no está en el arsenal hasta que se ve llegar.
      const porLlegar = d?.tipo === "turno" ? d.misiles : [];
      for (const id of sinCargar) if (!porLlegar.includes(id)) bases.descargar(id, false);
      sinCargar = porLlegar;
      for (const id of sinCargar) bases.descargar(id, true);
      if (placaEnEspera !== null && (d?.tipo !== "escudo" || d.territorio !== placaEnEspera)) {
        insignias.encajarPlaca(placaEnEspera);
        placaEnEspera = null;
      }
      if (!d) return;
      const t = enTres();
      // La placa no asoma antes de caer, aunque el estado ya la traiga.
      if (d.tipo === "escudo" && t) {
        insignias.esperarPlaca(d.territorio);
        placaEnEspera = d.territorio;
      }
      if (d.enEspera) return;
      esperando = []; // a partir de aquí, cada número se suelta cuando le toca
      const k = escalaEfectos();
      const colorDe = (id: string) => ultimoEstado[id]?.color ?? "#5f6b75";
      if (d.tipo === "turno") {
        sinCargar = [];
        for (const [i, id] of d.misiles.entries()) {
          const ancla = recursos.anclas[id];
          if (!ancla) continue;
          const armar = () => {
            const suelo = bases.plataforma(id) ?? { sitio: ancla, k: k / 2 };
            efectos.armar(
              bases.misil(id) ?? ancla,
              k,
              t
                ? (ms) => {
                    t.armar(suelo.sitio, suelo.k, k, colorDe(id), ms);
                    window.setTimeout(() => bases.descargar(id, false), ms * 0.96);
                  }
                : undefined,
            );
            if (!t || !puedeAnimar()) bases.descargar(id, false);
          };
          if (i === 0 || !puedeAnimar()) armar();
          else window.setTimeout(armar, dur(i * 260));
        }
        const dar = () => {
          if (destruida) return;
          sonar("fabrica");
          for (const id of d.fabricas) {
            insignias.soltar(id);
            insignias.sumar(id, d.cuantos);
          }
        };
        if (d.fabricas.length === 0) return;
        if (puedeAnimar()) window.setTimeout(dar, dur(d.misiles.length > 0 ? 700 : 150));
        else dar();
        return;
      }
      if (d.tipo === "traslado") {
        const { desde, hasta, por } = d;
        const ms = dur(d.ms);
        const [a, b] = [desde, hasta].map((id) => bases.pista(id) ?? recursos.anclas[id]);
        insignias.soltar(desde);
        insignias.sumar(desde, -d.cuantos);
        const llegar = () => {
          if (destruida) return;
          insignias.soltar(hasta);
          insignias.sumar(hasta, d.cuantos);
        };
        if (!a || !b || !puedeAnimar()) return llegar();
        if (por) {
          const tramos = t ? tramosDe(por) : [];
          if (t && tramos.length > 0) t.convoy({ tramos, k, color: colorDe(desde), ms });
          else escena.viajar(desde, hasta, GLIFO_CAMION);
          window.setTimeout(llegar, ms * 0.95);
          return;
        }
        sonar("avion");
        const { corrido, vuelta } = porElBorde(desde, hasta);
        const color = colorDe(desde);
        if (t) t.avion({ a: [a[0] + corrido, a[1]], b, k, color, ms, vuelta });
        else escena.viajar(desde, hasta, GLIFO_AVION);
        window.setTimeout(llegar, ms * 0.95);
        return;
      }
      const { territorio: id } = d;
      const ancla = recursos.anclas[id];
      if (!ancla) return;
      if (d.tipo === "escudo") {
        const onda = () => efectos.onda(caminos.get(id), ancla, k);
        placaEnEspera = null;
        if (!t) {
          insignias.encajarPlaca(id); // por si se quedó esperando a un 3D que ya no está
          return onda();
        }
        const ms = dur(CAIDA_PLACA_MS);
        t.placa(ancla, escalaContraria(camara, geometria), ms);
        window.setTimeout(onda, ms * GOLPE_PLACA);
        window.setTimeout(() => insignias.encajarPlaca(id), ms * 0.97);
      } else {
        const desde = d.desde ?? id;
        const [x, y] = bases.misil(desde) ?? recursos.anclas[desde] ?? ancla;
        const { corrido, vuelta } = porElBorde(desde, id);
        const suelo = bases.plataforma(desde) ?? { sitio: [x, y] as const, k: k / 2 };
        const caer = () => {
          insignias.soltar(id);
          insignias.estallar(id);
          if (d.quitados) insignias.sumar(id, -d.quitados);
        };
        const volar = (vueloMs: number) =>
          t?.misil({
            a: [suelo.sitio[0] + corrido, suelo.sitio[1]],
            ka: suelo.k,
            b: ancla,
            k,
            color: colorDe(desde),
            vueloMs,
            explosionMs: dur(1500),
            vuelta,
          });
        efectos.misil([x + corrido, y], ancla, k, caer, t ? volar : undefined);
      }
    },
    gesta(g) {
      const t = enTres();
      const k = () => escalaContraria(camara, geometria);
      const { color, ms } = g;
      if (g.tipo === "marcha") {
        const [desde, hasta] = [g.por[0], g.por.at(-1)];
        if (desde === undefined || hasta === undefined) return;
        const tramos = t ? tramosDe(g.por) : [];
        if (!t || tramos.length === 0) return escena.viajar(desde, hasta, g.glifo);
        if (tramos.some((x) => x.mar)) sonar("barco");
        t.marcha({ tropa: g.tropa, color, tramos, ms, k });
      } else if (g.tipo === "asedio") {
        const [a, b] = [recursos.anclas[g.desde], recursos.anclas[g.a]];
        if (g.piedras.includes(true))
          window.setTimeout(() => bases.temblar(g.a), ms * CAEN_PIEDRAS);
        if (t && a && b) t.asedio({ a, b, color, piedras: g.piedras, ms, k: k() });
      } else if (t) {
        for (const id of g.en) {
          const ciudad = bases.ciudad(id);
          const lugar = ciudad ?? bases.solar(id);
          if (!lugar) continue;
          // El tablero ya trae el castillo, o está a punto: no se ve hasta que está levantado.
          bases.enObras(id, true);
          window.setTimeout(() => bases.enObras(id, false), ms);
          const monumento = ciudad?.que.replace(/^[a-z]+-/, "") ?? "";
          t.obra({ p: lugar.sitio, k: lugar.k, monumento, color, ms });
        }
      }
    },
    origenesAtaque(origenes) {
      const puntos = new Map<string, readonly [number, number]>();
      for (const [id, desde] of Object.entries(origenes)) {
        const a = recursos.anclas[desde];
        // Entre bordes opuestos del mapa (Alaska ↔ Kamchatka) el ataque entra por el lado contrario.
        if (a) puntos.set(id, [a[0] + escena.ladoEnvolver(id, desde) * recursos.ancho, a[1]]);
      }
      pintura.origenes(puntos);
    },
    viajar(desde, hasta, glifo) {
      const corrido = escena.ladoEnvolver(desde, hasta) * recursos.ancho;
      insignias.viajar(desde, hasta, glifo, corrido);
    },
    decorar(svg) {
      raiz.querySelector("#capa-decorado")?.remove();
      if (svg === "") return;
      const mar = raiz.querySelector("#rutas") ?? raiz.querySelector("#tierra");
      crearCapa(raiz, "capa-decorado", mar?.parentNode === raiz ? mar : null).innerHTML = svg;
    },
    plantar(lista) {
      hayBosque = lista.length > 0;
      despejado = "";
      arboles.plantar(lista);
      despejar();
    },
    girarInsignias(grados) {
      giroContrario = grados;
      insignias.girar(grados);
    },
    ladoEnvolver(a, b) {
      const pa = recursos.anclas[a];
      const pb = recursos.anclas[b];
      if (!pa || !pb) return 0;
      const dx = pb[0] - pa[0];
      if (Math.abs(dx) <= recursos.ancho / 2) return 0;
      return dx > 0 ? -1 : 1;
    },
    envolver(lado, desplazados = {}) {
      desplazamientos = new Map(Object.entries(desplazados));
      if (lado !== 0) {
        if (!base) {
          // Solo el terreno (hasta la capa de pintura) en un grupo, para repetirlo con <use>. El mar ya
          // cubre de sobra a los lados; nombres, insignias, selección y flechas quedan encima de la
          // copia y son los de verdad (las insignias del otro lado se corren, ver `desplazar`).
          base = document.createElementNS(NS, "g");
          base.setAttribute("id", "mundo-base");
          // Las capas propias (pintura, resaltes…) se dejan fuera: en la copia no les llegan sus estilos
          // CSS y se verían en negro.
          const tope = raiz.querySelector(":scope > #capa-pintura");
          for (const hijo of [...raiz.childNodes]) {
            if (hijo === tope) break;
            if (hijo instanceof Element && ["defs", "title"].includes(hijo.tagName.toLowerCase()))
              continue;
            if (hijo instanceof Element && (hijo.id === "mar" || hijo.id === "oceanos")) continue;
            base.appendChild(hijo);
          }
          raiz.insertBefore(base, tope);
        }
        if (!copia) {
          copia = document.createElementNS(NS, "use");
          copia.setAttribute("href", "#mundo-base");
          copia.style.pointerEvents = "visiblePainted"; // se puede tocar (ver territorioEn)
          raiz.insertBefore(copia, base.nextSibling);
        }
        copia.setAttribute("x", String(lado * recursos.ancho));
      } else {
        copia?.remove();
        copia = null;
      }
      insignias.desplazar(desplazamientos);
      bases.desplazar(desplazamientos);
      geometria = { ...geometria, envolver: lado };
      escena.flechas(ultimasFlechas); // con o sin copia, la flecha cambia de forma
    },
    desplazamiento: (id) => desplazamientos.get(id) ?? 0,
    anchoMapa: () => recursos.ancho,
    angulo(a, b) {
      const [p, q] = [recursos.anclas[a], recursos.anclas[b]];
      return p && q ? (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI : 0;
    },
    encuadrar(ids, ms = 0, desplazados = {}, margen, postura) {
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
        if (caja) caja = { ...caja, x: caja.x + (desplazados[id] ?? 0) };
        return caja ? [caja] : [];
      });
      const destino =
        postura && typeof margen === "object"
          ? encuadrarEnPostura(contorno(ids, cajas), geometria, margen, postura)
          : limitar(encuadrar(cajas, geometria, margen), geometria);
      if (ms > 0) escena.irACamara(destino, ms);
      else escena.fijarCamara(destino);
      return destino;
    },
    territorioEn,
    destruir() {
      destruida = true;
      teatro?.destruir();
      pintura.destruir();
      bajaCosta();
      lienzo.replaceChildren();
    },
  };

  camara = vistaGeneral(geometria);
  medir();
  return escena;
}
