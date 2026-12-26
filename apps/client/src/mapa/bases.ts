// Lo construido sobre el terreno: las capitales (ADR-0045), los lugares especiales (ADR-0049) y las
// ciudades de Reinos (ADR-0047). A diferencia de las insignias, es parte del mapa: no cambia de sitio
// ni de tamaño al acercarse.
import {
  MISIL_BASE,
  PLATAFORMA_BASE,
  RADIO_BASE,
  imagenDe,
  marcoDe,
  type Construccion,
  type Estampa,
} from "./base3d";
import type { Claro } from "./arboles";
import { ALTO_INSIGNIA } from "./insignias";
import type { Construido, EstadoMapa } from "./tipos";

const NS = "http://www.w3.org/2000/svg";
/** Ancho de la base respecto al de su territorio (el lado de un cuadrado con su misma área). */
const PROPORCION = 0.36;
/**
 * Ancho mínimo en pantalla con el mapa entero a la vista (px): menos no se distingue. Los lugares
 * especiales, algo más: son pocos y todos los buscan.
 */
const ANCHO_MINIMO = 15;
const ANCHO_MINIMO_LUGAR = 22;
/** Las ciudades de Reinos son lo que se disputa: mandan en su territorio. */
const CIUDAD = { proporcion: 0.5, minimo: 24, tope: 1.2 };
/** La tropa de Reinos ocupa más que un número: cuántas insignias de ancho y de alto. */
const TROPA = [2.1, 1.75] as const;
/** Alto del nombre que va al pie de la ciudad (px a escala 1). */
const ALTO_ROTULO = 17;
/** Hasta dónde llega por abajo lo construido: ahí empieza el rótulo. */
const PIE = { ciudad: 15, castillo: 22 };
/** Lo que se ve de la base alrededor de su centro en el suelo (unidades del mapa). */
const CAJA = { izquierda: -20, derecha: 21, arriba: -28, abajo: 14 };
/** Hasta dónde se busca sitio alrededor del número, y cada cuánto se prueba (unidades del mapa). */
const ALCANCE = 88;
const PASO = 8;

type Tipo = Construccion | "ciudad";
const SIGNO: Record<Tipo, string> = {
  capital: "★",
  arsenal: "✹",
  puerto: "⚓\uFE0E",
  fortaleza: "♖",
  fabrica: "⚙\uFE0E",
  aeropuerto: "✈\uFE0E",
  radar: "◎",
  ciudad: "♜",
};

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
export function tamanoBase(
  lado: number,
  escala: number,
  minimo = ANCHO_MINIMO,
  proporcion = PROPORCION,
  tope = 1,
): number {
  const ancho = RADIO_BASE * 2;
  return Math.max(Math.min(tope, (lado * proporcion) / ancho), minimo / (ancho * escala));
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
    pie,
    cerca: centro = ancla,
  }: {
    /** Otras construcciones del territorio: sitio y escala. */
    ocupados?: readonly { sitio: Punto; k: number }[];
    /** Para el puerto: qué puntos son tierra (de quien sea). Se busca la orilla, aunque esté lejos. */
    costa?: { esTierra: (x: number, y: number) => boolean; alcance: number };
    /** Medio ancho y alto de su rótulo, que va debajo (unidades del mapa). */
    pie?: Punto;
    /** De dónde no conviene alejarse, si no es del número. */
    cerca?: Punto | undefined;
  } = {},
): Punto {
  const alcance = costa ? Math.max(ALCANCE, costa.alcance) : ALCANCE;
  const paso = costa ? PASO + 2 : PASO;
  /** Parte del número (0 a 1) que quedaría encima de la base. */
  const pisa = (x: number, y: number, [ax, ay]: Punto) => {
    const tapa = (x0: number, x1: number, y0: number, y1: number) => {
      const w = Math.min(x + x1, ax + mw) - Math.max(x + x0, ax - mw);
      const h = Math.min(y + y1, ay + mh) - Math.max(y + y0, ay - mh);
      return w > 0 && h > 0 ? (w * h) / (4 * mw * mh) : 0;
    };
    const base = tapa(CAJA.izquierda * k, CAJA.derecha * k, CAJA.arriba * k, CAJA.abajo * k);
    if (!pie) return base;
    // Un nombre tapado no se lee: pesa más que un tejado.
    return base + 2.5 * tapa(-pie[0], pie[0], CAJA.abajo * k, CAJA.abajo * k + pie[1]);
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
        Math.hypot(x - centro[0], y - centro[1]) * (costa ? 0.001 : 0.003) +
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
  tipo: Tipo;
  g: SVGGElement;
  /** Lo que lleva escrito al pie (ciudades). */
  rotulo?: SVGGElement;
  codigoRotulo?: string;
  /** Ancho de ese letrero (px a escala 1) y dónde está la ciudad de verdad. */
  ancho?: number;
  cerca?: Punto | undefined;
  amurallada?: boolean;
  /** Dónde está construida (unidades del mapa) y a qué escala. */
  sitio?: Punto;
  k: number;
  /** Cómo está dibujada (qué es, su fundador y su dueño actual) y de quién era. */
  colores?: string;
  dueno?: string;
  /** El arsenal, sin misil. */
  gastado?: boolean;
  /** Tamaño de su territorio (`ladoDe`). */
  lado?: number;
}

export interface CapaBases {
  actualizar(estado: EstadoMapa): void;
  /** Dónde está el muelle (o la pista, o el misil del arsenal) de un territorio, o null si no lo hay. */
  puerto(id: string): Punto | null;
  pista(id: string): Punto | null;
  misil(id: string): Punto | null;
  /** Dónde está en el suelo la plataforma del misil, y a qué escala. */
  plataforma(id: string): { sitio: Punto; k: number } | null;
  /** Enseña el arsenal sin su misil, aunque ya lo tenga (todavía no se ha visto llegar). */
  descargar(id: string, si: boolean): void;
  medir(medida: MedidaBases): void;
  /** Contra-escala de los rótulos: no crecen con el mapa. */
  escalar(contra: number): void;
  /** Dónde está la ciudad (o el castillo) de un territorio, a qué escala y cuál es, o null si no hay. */
  ciudad(id: string): { sitio: Punto; k: number; que: string } | null;
  /** Dónde se levantaría un castillo en un territorio sin ciudad. */
  solar(id: string): { sitio: Punto; k: number } | null;
  /** Lo que hay que dejar libre de árboles: la tropa de cada territorio y las ciudades con su nombre. */
  claros(): Claro[];
  /** No enseña la ciudad (aunque aún no exista) mientras se levanta su muralla en 3D. */
  enObras(id: string, si: boolean): void;
  /** Le ha caído una piedra. */
  temblar(id: string): void;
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
  /** Por `tipo:territorio`: en uno puede haber una capital y, además, un lugar especial. */
  const bases = new Map<string, Base>();
  let medida: MedidaBases | null = null;
  let corridas: ReadonlyMap<string, number> = new Map();
  let contra = 1;
  const obras = new Set<string>();
  const descargados = new Set<string>();

  const mover = (b: Base) => {
    if (!b.sitio) return;
    const x = b.sitio[0] + (corridas.get(b.id) ?? 0);
    b.g.setAttribute("transform", `translate(${x} ${b.sitio[1]}) scale(${b.k})`);
    const pie = b.sitio[1] + (b.amurallada ? PIE.castillo : PIE.ciudad) * b.k;
    b.rotulo?.setAttribute("transform", `translate(${x} ${pie}) scale(${contra})`);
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
    const ciudad = b.tipo === "ciudad";
    b.k = ciudad
      ? tamanoBase(b.lado, medida.escala, CIUDAD.minimo, CIUDAD.proporcion, CIUDAD.tope)
      : tamanoBase(b.lado, medida.escala, b.tipo === "capital" ? ANCHO_MINIMO : ANCHO_MINIMO_LUGAR);
    const [mw, mh] = medida.insignia;
    /** Unidades del mapa por cada px de una insignia. */
    const px = mh / (ALTO_INSIGNIA / 2);
    const insignia: Punto = ciudad ? [mw * TROPA[0], mh * TROPA[1]] : [mw, mh];
    const ocupados = [...bases.values()].flatMap((o) =>
      o !== b && o.id === id && o.sitio ? [{ sitio: o.sitio, k: o.k }] : [],
    );
    b.sitio = sitioBase(ancla, vecinas, insignia, b.k, dentro, {
      ocupados,
      ...(ciudad
        ? { pie: [((b.ancho ?? 0) / 2) * px, ALTO_ROTULO * px] as const, cerca: b.cerca }
        : {}),
      ...(b.tipo === "puerto" && Number.isFinite(b.lado)
        ? { costa: { esTierra, alcance: b.lado } }
        : {}),
    });
    mover(b);
  };

  const sacudir = (b: Base) => {
    b.g.classList.remove("sube", "tiembla");
    void b.g.getBoundingClientRect(); // reinicia la animación
    b.g.classList.add("tiembla");
  };

  const crear = (id: string, tipo: Tipo, c?: Construido): Base => {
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
    const b: Base = { id, tipo, g, k: 1, ancho: c?.anchoRotulo ?? 0, cerca: c?.cerca };
    bases.set(`${tipo}:${id}`, b);
    colocar(b);
    return b;
  };

  const pintar = (b: Base, fundador: string, dueno: string, que: Estampa) => {
    const colores = `${que}|${fundador}|${dueno}`;
    if (b.colores === colores) return;
    // Tiembla al cambiar de manos, no porque el arsenal gaste o cargue su misil.
    const conquistada = b.dueno !== undefined && b.dueno !== dueno && puedeAnimar();
    b.colores = colores;
    b.dueno = dueno;
    void imagenDe(que, fundador, dueno).then((url) => {
      if (!url || b.colores !== colores) return;
      let imagen = b.g.querySelector("image");
      if (!imagen) {
        imagen = document.createElementNS(NS, "image");
        b.g.replaceChildren(imagen);
      }
      const { lado, suelo } = marcoDe(que);
      imagen.setAttribute("x", String(-suelo.x));
      imagen.setAttribute("y", String(-suelo.y));
      imagen.setAttribute("width", String(lado));
      imagen.setAttribute("height", String(lado));
      imagen.setAttribute("href", url);
      if (conquistada) sacudir(b);
    });
  };

  /** La ciudad de Reinos: su dibujo plano mientras llega el 3D, y al pie, su nombre. */
  const edificar = (b: Base, c: Construido) => {
    if (!b.g.querySelector("image") && b.colores === undefined) b.g.innerHTML = c.plano;
    const amurallada = c.que.startsWith("castillo");
    if (b.codigoRotulo !== c.rotulo || b.amurallada !== amurallada) {
      if (!b.rotulo) {
        b.rotulo = document.createElementNS(NS, "g");
        b.rotulo.setAttribute("class", "rotulo-construido");
        capa.appendChild(b.rotulo);
      }
      b.codigoRotulo = c.rotulo;
      b.amurallada = amurallada;
      b.rotulo.innerHTML = c.rotulo;
      mover(b);
    }
    pintar(b, "", c.color, c.que);
  };

  return {
    actualizar(estado) {
      const hay = new Set<Base>();
      const poner = (id: string, tipo: Tipo, fundador: string) => {
        const e = estado[id];
        if (!e || !anclas[id]) return;
        const b = bases.get(`${tipo}:${id}`) ?? crear(id, tipo, e.construido);
        hay.add(b);
        b.g.style.display = "";
        if (b.rotulo) b.rotulo.style.display = "";
        b.g.classList.toggle("apagada", e.resaltado === "atenuado");
        b.g.classList.toggle("en-obras", tipo === "ciudad" && obras.has(id));
        if (tipo !== "ciudad")
          pintar(
            b,
            fundador,
            e.color,
            tipo === "arsenal" && (e.gastado || descargados.has(id)) ? "arsenal-vacio" : tipo,
          );
        else if (e.construido) edificar(b, e.construido);
        if (tipo === "arsenal") b.gastado = e.gastado === true;
      };
      for (const [id, e] of Object.entries(estado)) {
        if (e.lugar) poner(id, e.lugar, e.color);
        if (e.cuartel) poner(id, "capital", e.cuartel);
        if (e.construido) poner(id, "ciudad", "");
      }
      for (const b of bases.values())
        if (!hay.has(b)) for (const g of [b.g, b.rotulo]) if (g) g.style.display = "none";
    },
    ciudad(id) {
      const b = bases.get(`ciudad:${id}`);
      return b?.sitio && b.g.style.display !== "none"
        ? { sitio: b.sitio, k: b.k, que: b.colores?.split("|")[0] ?? "" }
        : null;
    },
    solar(id) {
      const g = document.createElementNS(NS, "g");
      const b: Base = bases.get(`ciudad:${id}`) ?? { id, tipo: "ciudad", g, k: 1 };
      if (!b.sitio) colocar(b);
      return b.sitio ? { sitio: b.sitio, k: b.k } : null;
    },
    claros() {
      if (!medida) return [];
      const [mw, mh] = [medida.insignia[0] * 1.3, medida.insignia[1] * 1.2];
      const tropa = Object.values(anclas).map(([x, y]) => ({ x, y, mw, mh }));
      const ciudades = [...bases.values()].flatMap((b) => {
        if (b.tipo !== "ciudad" || !b.sitio || b.g.style.display === "none") return [];
        const [x, y] = b.sitio;
        return [{ x, y: y + 2 * b.k, mw: 20 * b.k, mh: 22 * b.k }];
      });
      return [...tropa, ...ciudades];
    },
    enObras(id, si) {
      if (si) obras.add(id);
      else obras.delete(id);
      bases.get(`ciudad:${id}`)?.g.classList.toggle("en-obras", si);
    },
    descargar(id, si) {
      if (si) descargados.add(id);
      else descargados.delete(id);
      const b = bases.get(`arsenal:${id}`);
      if (b?.dueno === undefined) return;
      pintar(b, b.dueno, b.dueno, si || b.gastado ? "arsenal-vacio" : "arsenal");
    },
    temblar(id) {
      const b = bases.get(`ciudad:${id}`);
      if (b && puedeAnimar()) sacudir(b);
    },
    escalar(nueva) {
      contra = nueva;
      for (const b of bases.values()) if (b.rotulo) mover(b);
    },
    puerto: (id) => bases.get(`puerto:${id}`)?.sitio ?? null,
    pista: (id) => bases.get(`aeropuerto:${id}`)?.sitio ?? null,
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
