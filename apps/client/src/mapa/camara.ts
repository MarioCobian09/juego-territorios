// Cámara del mapa: lógica pura, sin DOM (SPEC-UX-004 §2 modo libre y §5 controles).
//
// Convenciones:
//  - La cámara es `{ zoom, x, y }`. `zoom` va de 1 (vista general: el mapa encaja entero) a 4.
//  - `(x, y)` es la posición en píxeles de la vista donde cae la esquina (0, 0) del mapa.
//  - La escala real (píxeles de pantalla por unidad del mapa) es `base * zoom`, con `base` la
//    escala que encaja el mapa completo en la vista.

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 4;
/** Un movimiento mayor de este número de píxeles es un arrastre, nunca un toque (SPEC-UX-001 §5). */
export const UMBRAL_ARRASTRE = 6;
/** Tiempo máximo entre dos toques para contar como doble toque. */
export const VENTANA_DOBLE_TOQUE_MS = 350;
/** Distancia máxima entre dos toques para contar como doble toque. */
export const DISTANCIA_DOBLE_TOQUE = 30;
/** Factor de los botones `+` y `−`. */
export const PASO_ZOOM = 1.5;

export interface Camara {
  zoom: number;
  x: number;
  y: number;
}

export interface Punto {
  x: number;
  y: number;
}

/** Tamaños del mapa (unidades del SVG) y de la vista (píxeles). */
export interface Geometria {
  mapaAncho: number;
  mapaAlto: number;
  vistaAncho: number;
  vistaAlto: number;
  /** Con `true` el mapa llena la vista (recorta lo que sobra) en vez de encajar entero. */
  cubrir?: boolean;
  /** Mar extra (fracción de la vista) que se puede recorrer más allá del borde del mapa. */
  margenMar?: number;
  /**
   * Mapa continuo (ataque entre bordes opuestos): hay una copia del mapa pegada a la izquierda (-1)
   * o a la derecha (1) y la cámara puede recorrerla.
   */
  envolver?: -1 | 0 | 1;
  /** Reinos: la tropa se lee desde lejos y crece al acercarse (ADR-0051). */
  figuras?: boolean;
  /** Zoom máximo (por defecto ZOOM_MAX): la pelea de dados se acerca más. */
  zoomMax?: number;
}

/**
 * Cuánto puede crecer el mapa para llenar la vista: solo el mar del borde. Sin tope, en una pantalla ancha
 * a México se le recortaba todo el sur.
 */
const MAX_CUBRIR = 1.03;

/** Escala que encaja el mapa completo en la vista. Con una vista vacía (sin medir) vale 1. */
export function escalaBase(g: Geometria): number {
  if (g.vistaAncho <= 0 || g.vistaAlto <= 0) return 1;
  const a = g.vistaAncho / g.mapaAncho;
  const b = g.vistaAlto / g.mapaAlto;
  const entero = Math.min(a, b);
  return g.cubrir ? Math.min(Math.max(a, b), entero * MAX_CUBRIR) : entero;
}

/** Píxeles de pantalla por unidad del mapa con esta cámara. */
export function escalaPantalla(c: Camara, g: Geometria): number {
  return escalaBase(g) * c.zoom;
}

function acotar(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor));
}

/** Posición válida en un eje: centrado si el mapa cabe, o sin salirse del mapa si no cabe. */
function limitarEje(pos: number, contenido: number, vista: number, holgura = 0): number {
  if (contenido <= vista) {
    const centro = (vista - contenido) / 2;
    return acotar(pos, centro - holgura, centro + holgura);
  }
  return acotar(pos, vista - contenido - holgura, holgura);
}

/**
 * Corrige la cámara para que el mapa no se salga de la vista (y quede centrado si cabe).
 * `holgura` (fracción de la vista) deja pasarse un poco del borde: el arrastre «estira» y al soltar
 * la cámara rebota a `limitar(c, g)`.
 */
export function limitar(c: Camara, g: Geometria, holgura = 0): Camara {
  const zoom = acotar(c.zoom, ZOOM_MIN, g.zoomMax ?? ZOOM_MAX);
  const s = escalaBase(g) * zoom;
  const lado = g.envolver ?? 0;
  // Con la copia, el contenido es el doble de ancho; a la izquierda empieza un mapa antes.
  const antes = lado < 0 ? g.mapaAncho * s : 0;
  return {
    zoom,
    x:
      limitarEje(
        c.x - antes,
        g.mapaAncho * s * (lado === 0 ? 1 : 2),
        g.vistaAncho,
        (holgura + (g.margenMar ?? 0)) * g.vistaAncho,
      ) + antes,
    y: limitarEje(c.y, g.mapaAlto * s, g.vistaAlto, (holgura + (g.margenMar ?? 0)) * g.vistaAlto),
  };
}

/** Vista general: el mapa completo, centrado. */
export function vistaGeneral(g: Geometria): Camara {
  // Centrada a propósito: con `margenMar` cualquier esquina sería válida para `limitar`.
  const s = escalaBase(g) * ZOOM_MIN;
  return limitar(
    {
      zoom: ZOOM_MIN,
      x: (g.vistaAncho - g.mapaAncho * s) / 2,
      y: (g.vistaAlto - g.mapaAlto * s) / 2,
    },
    g,
  );
}

/** Punto del mapa que está bajo el punto `p` de la vista. */
export function aCoordenadasMapa(c: Camara, g: Geometria, p: Punto): Punto {
  const s = escalaPantalla(c, g);
  return { x: (p.x - c.x) / s, y: (p.y - c.y) / s };
}

/** Cambia el zoom dejando fijo el punto del mapa que está bajo `p` (cursor o centro del pellizco). */
export function zoomHacia(c: Camara, g: Geometria, nuevoZoom: number, p: Punto): Camara {
  const zoom = acotar(nuevoZoom, ZOOM_MIN, ZOOM_MAX);
  const bajo = aCoordenadasMapa(c, g, p);
  const s = escalaBase(g) * zoom;
  return limitar({ zoom, x: p.x - bajo.x * s, y: p.y - bajo.y * s }, g);
}

/** Multiplica el zoom por `factor` hacia el punto `p`. */
export function zoomPorFactor(c: Camara, g: Geometria, factor: number, p: Punto): Camara {
  return zoomHacia(c, g, c.zoom * factor, p);
}

/** Desplaza la cámara `dx`, `dy` píxeles (arrastre). */
export function desplazar(c: Camara, g: Geometria, dx: number, dy: number, holgura = 0): Camara {
  return limitar({ zoom: c.zoom, x: c.x + dx, y: c.y + dy }, g, holgura);
}

/** Dos dedos: posiciones de cada uno. */
export type ParDePuntos = readonly [Punto, Punto];

function distancia(a: Punto, b: Punto): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function medio(a: Punto, b: Punto): Punto {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Pellizco: el zoom sigue la razón entre las distancias de los dos dedos y la cámara sigue al
 * punto medio, de modo que el punto del mapa bajo el medio inicial queda bajo el medio actual.
 */
export function pellizcar(c: Camara, g: Geometria, antes: ParDePuntos, ahora: ParDePuntos): Camara {
  const d0 = distancia(antes[0], antes[1]);
  const d1 = distancia(ahora[0], ahora[1]);
  const m0 = medio(antes[0], antes[1]);
  const m1 = medio(ahora[0], ahora[1]);
  const factor = d0 > 0 ? d1 / d0 : 1;
  const zoom = acotar(c.zoom * factor, ZOOM_MIN, ZOOM_MAX);
  const bajo = aCoordenadasMapa(c, g, m0);
  const s = escalaBase(g) * zoom;
  return limitar({ zoom, x: m1.x - bajo.x * s, y: m1.y - bajo.y * s }, g);
}

/** `true` si el movimiento total supera el umbral y por tanto es un arrastre (estrictamente mayor). */
export function superaUmbral(dx: number, dy: number, umbral = UMBRAL_ARRASTRE): boolean {
  return Math.hypot(dx, dy) > umbral;
}

export interface ToqueRegistrado {
  /** Instante en milisegundos. */
  t: number;
  x: number;
  y: number;
}

/** `true` si `actual` es el segundo toque de un doble toque respecto a `previo`. */
export function esDobleToque(
  previo: ToqueRegistrado | null,
  actual: ToqueRegistrado,
  ventanaMs = VENTANA_DOBLE_TOQUE_MS,
  distanciaMax = DISTANCIA_DOBLE_TOQUE,
): boolean {
  if (!previo) return false;
  return (
    actual.t - previo.t <= ventanaMs &&
    Math.hypot(actual.x - previo.x, actual.y - previo.y) <= distanciaMax
  );
}

/** Nivel de detalle según el zoom (SPEC-UX-004 §4). */
export type Detalle = "general" | "medio" | "alto";

export function detalleDe(zoom: number): Detalle {
  if (zoom < 1.5) return "general";
  if (zoom <= 2.5) return "medio";
  return "alto";
}

/** Cuánto más grande que a 1× se ve una insignia con este zoom (SPEC-UX-004 §4: √zoom). */
export const MAXIMO_INSIGNIA = 1.35;
/** Con figuras (Reinos) acercarse sí las agranda: hay sitio y son lo que se quiere ver. */
export const MAXIMO_FIGURAS = 2.3;
export function factorInsignia(zoom: number, figuras = false): number {
  return figuras
    ? Math.min(zoom ** 0.75, MAXIMO_FIGURAS)
    : Math.min(Math.sqrt(zoom), MAXIMO_INSIGNIA);
}

/**
 * Escala que se aplica a una insignia (dibujada en píxeles) para que en pantalla mida
 * √zoom veces su tamaño base: el doble a 4× que a 1×.
 */
/** Tamaño base de las insignias (ADR-0029: más pequeñas, tapaban el mapa). */
export const TAMANO_INSIGNIA = 0.8;

/**
 * Tamaño base según la pantalla: en teléfonos (lado corto de la vista pequeño) las bolitas van más
 * chicas, porque con el mapa entero a la vista se pisan (sobre todo en Europa).
 */
export function tamanoInsignia(g: Geometria): number {
  const lado = Math.min(g.vistaAncho, g.vistaAlto);
  if (g.figuras === true) return TAMANO_INSIGNIA * (lado < 620 ? 0.86 : 1);
  if (lado < 420) return TAMANO_INSIGNIA * 0.72;
  if (lado < 620) return TAMANO_INSIGNIA * 0.86;
  return TAMANO_INSIGNIA;
}

export function escalaContraria(c: Camara, g: Geometria): number {
  return (tamanoInsignia(g) * factorInsignia(c.zoom, g.figuras)) / escalaPantalla(c, g);
}

/** Tamaño en pantalla (px) de los nombres de territorio, a cualquier zoom. */
export const PX_NOMBRE = 16;
/** Tamaño de letra de los nombres en el SVG (unidades del mapa). */
export const TAMANO_NOMBRE_MAPA = 10;

/** Escala de un nombre de territorio (dibujado a TAMANO_NOMBRE_MAPA) para que mida PX_NOMBRE en pantalla. */
export function escalaNombre(c: Camara, g: Geometria): number {
  return PX_NOMBRE / (TAMANO_NOMBRE_MAPA * escalaPantalla(c, g));
}

/** Límites de la escala en pantalla (px por unidad del mapa) de las píldoras de bono de continente. */
export const ESCALA_BONO_MIN = 0.7;
export const ESCALA_BONO_MAX = 1;

/**
 * Escala que se aplica a una píldora de continente (dibujada en unidades del mapa) para que en
 * pantalla nunca sea ni diminuta ni enorme: su escala en pantalla es la del mapa acotada a
 * [ESCALA_BONO_MIN, ESCALA_BONO_MAX]. Solo se ve con zoom < 1,5× (SPEC-UX-004 §4).
 */
export function escalaBono(c: Camara, g: Geometria): number {
  const s = escalaPantalla(c, g);
  return Math.min(ESCALA_BONO_MAX, Math.max(ESCALA_BONO_MIN, s)) / s;
}

/** Caja envolvente en unidades del mapa. */
export interface Caja {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/** Margen (px) que se deja alrededor al encuadrar. */
export const MARGEN_ENCUADRE = 32;

/**
 * Cámara que encuadra todas las cajas (con margen), con el zoom acotado a [1, 4] y centrada en su
 * caja envolvente. Sin cajas: la vista general.
 */
/** Margen de encuadre: igual por todos lados (número) o con más aire arriba y abajo (tarjetas del HUD). */
export type MargenEncuadre = number | { x: number; sup: number; inf: number };

export function encuadrar(
  cajas: readonly Caja[],
  g: Geometria,
  margen: MargenEncuadre = MARGEN_ENCUADRE,
): Camara {
  if (cajas.length === 0) return vistaGeneral(g);
  const mx = typeof margen === "number" ? margen : margen.x;
  const sup = typeof margen === "number" ? margen : margen.sup;
  const inf = typeof margen === "number" ? margen : margen.inf;
  const x0 = Math.min(...cajas.map((c) => c.x));
  const y0 = Math.min(...cajas.map((c) => c.y));
  const x1 = Math.max(...cajas.map((c) => c.x + c.ancho));
  const y1 = Math.max(...cajas.map((c) => c.y + c.alto));
  const ancho = x1 - x0;
  const alto = y1 - y0;
  const base = escalaBase(g);
  const libreAlto = Math.max(g.vistaAlto - sup - inf, 1);
  const sx = ancho > 0 ? Math.max(g.vistaAncho - 2 * mx, 1) / ancho : Number.POSITIVE_INFINITY;
  const sy = alto > 0 ? libreAlto / alto : Number.POSITIVE_INFINITY;
  const zoom = acotar(Math.min(sx, sy) / base, ZOOM_MIN, g.zoomMax ?? ZOOM_MAX);
  const s = base * zoom;
  return limitar(
    {
      zoom,
      x: g.vistaAncho / 2 - ((x0 + x1) / 2) * s,
      // El centro de la zona libre (entre las tarjetas de arriba y de abajo), no el de la pantalla.
      y: sup + libreAlto / 2 - ((y0 + y1) / 2) * s,
    },
    g,
  );
}

/** Postura del tablero en la pelea: giro e inclinación en grados (los mismos del CSS de `.mapa-3d`). */
export interface Postura {
  giro: number;
  inclinacion: number;
}

/** Origen de la transformación de `.mapa-3d` (fracción de la vista): `transform-origin: 50% 55%`. */
const ORIGEN_POSTURA = { x: 0.5, y: 0.55 };

/**
 * Como `encuadrar`, pero con el mapa girado e inclinado: mide los puntos ya girados (un par en
 * vertical que se pone en horizontal cabe mucho más grande) y los centra en la zona libre.
 */
export function encuadrarEnPostura(
  puntos: readonly Punto[],
  g: Geometria,
  margen: { x: number; sup: number; inf: number },
  postura: Postura,
): Camara {
  if (puntos.length === 0) return vistaGeneral(g);
  const a = (postura.giro * Math.PI) / 180;
  const [cos, sen] = [Math.cos(a), Math.sin(a)];
  const aplasta = Math.cos((postura.inclinacion * Math.PI) / 180);
  const xs = puntos.map((p) => p.x * cos - p.y * sen);
  const ys = puntos.map((p) => p.x * sen + p.y * cos);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  const libreAncho = Math.max(g.vistaAncho - 2 * margen.x, 1);
  const libreAlto = Math.max(g.vistaAlto - margen.sup - margen.inf, 1);
  const base = escalaBase(g);
  const ajuste = Math.min(
    libreAncho / Math.max(x1 - x0, 1),
    libreAlto / Math.max((y1 - y0) * aplasta, 1),
  );
  const zoom = acotar(ajuste / base, ZOOM_MIN, g.zoomMax ?? ZOOM_MAX);
  const s = base * zoom;
  // Centro buscado, deshaciendo la inclinación y el giro alrededor del origen.
  const ox = g.vistaAncho * ORIGEN_POSTURA.x;
  const oy = g.vistaAlto * ORIGEN_POSTURA.y;
  const dx = g.vistaAncho / 2 - ox;
  const dy = (margen.sup + libreAlto / 2 - oy) / aplasta;
  const mx = (x0 + x1) / 2;
  const my = (y0 + y1) / 2;
  return limitar(
    {
      zoom,
      x: ox + dx * cos + dy * sen - (mx * cos + my * sen) * s,
      y: oy - dx * sen + dy * cos - (my * cos - mx * sen) * s,
    },
    g,
  );
}

/**
 * Cuánto hay que correr una caja (el selector − / + / ✓) para que no quede fuera de la pantalla ni bajo
 * la barra de arriba o la columna de botones de la derecha.
 */
export function meterEnZonaLibre(
  caja: { x: number; y: number; ancho: number; alto: number },
  vista: { ancho: number; alto: number },
): [number, number] {
  const arriba = vista.alto > 500 ? 130 : 96; // con «Finalizar» y las pestañas
  const eje = (v: number, largo: number, min: number, max: number): number =>
    largo > max - min || v < min ? min - v : v + largo > max ? max - largo - v : 0;
  return [
    eje(caja.x, caja.ancho, 8, vista.ancho - 112),
    eje(caja.y, caja.alto, arriba, vista.alto - 8),
  ];
}
