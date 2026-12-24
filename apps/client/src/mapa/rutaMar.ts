// Por dónde navega un ataque desde el puerto (ADR-0046): el camino más corto por el agua entre dos
// territorios, sin cruzar tierra. Es puro: solo pregunta si un punto del mapa es tierra.

type Punto = readonly [number, number];

/** Lado de cada casilla de la búsqueda (unidades del mapa): tiene que caber en el estrecho de Gibraltar. */
const PASO = 8;
/** Lo que cuesta cada casilla: en tierra tanto que se deja cuanto antes; pegado a la costa, algo más. */
const COSTE = { tierra: 30, orilla: 1.3, mar: 1 };
/** Con más casillas de tierra que estas antes o después del agua no es un viaje en barco. */
const TIERRA_MAXIMA = 19;
/** Unidades del mapa por píxel de la máscara de tierra. */
const DETALLE = 2;

/**
 * Puntos por los que pasa el barco, del embarque al desembarco (los tramos por tierra del principio y
 * del final no cuentan), o `null` si no hay agua de por medio o queda lejos.
 */
export function rutaPorMar(
  desde: Punto,
  hasta: Punto,
  esTierra: (x: number, y: number) => boolean,
  /** Alto del mapa: el barco no se sale de él por arriba ni por abajo. */
  alto: number,
): Punto[] | null {
  const margen = Math.max(260, Math.abs(hasta[0] - desde[0]) * 0.35);
  const x0 = Math.min(desde[0], hasta[0]) - margen;
  const columnas = Math.ceil((Math.max(desde[0], hasta[0]) + margen - x0) / PASO);
  const filas = Math.ceil(alto / PASO);
  const total = columnas * filas;
  const centro = (c: number): Punto => [
    x0 + ((c % columnas) + 0.5) * PASO,
    (Math.floor(c / columnas) + 0.5) * PASO,
  ];
  const casilla = ([x, y]: Punto) =>
    Math.min(filas - 1, Math.max(0, Math.floor(y / PASO))) * columnas +
    Math.min(columnas - 1, Math.max(0, Math.floor((x - x0) / PASO)));

  /** 0: sin mirar; 1: agua; 2: tierra. Hay paso si el centro es agua o lo es media casilla. */
  const suelo = new Uint8Array(total);
  const tierra = (c: number): boolean => {
    if (suelo[c] === 0) {
      const [x, y] = centro(c);
      const r = PASO * 0.35;
      const agua =
        !esTierra(x, y) ||
        [-r, r].reduce((n, d) => n + +!esTierra(x + d, y) + +!esTierra(x, y + d), 0) >= 2;
      suelo[c] = agua ? 1 : 2;
    }
    return suelo[c] === 2;
  };
  /** Recorre las casillas de alrededor; `f` devuelve true para parar. */
  const alrededor = (c: number, f: (v: number, paso: number) => boolean | void): boolean => {
    const col = c % columnas;
    const fila = Math.floor(c / columnas);
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        if (i === 0 && j === 0) continue;
        if (col + i < 0 || col + i >= columnas || fila + j < 0 || fila + j >= filas) continue;
        if (f(c + j * columnas + i, i !== 0 && j !== 0 ? Math.SQRT2 : 1)) return true;
      }
    return false;
  };
  const coste = (c: number) =>
    tierra(c) ? COSTE.tierra : alrededor(c, tierra) ? COSTE.orilla : COSTE.mar;

  // A*: la cola guarda [prioridad, casilla] en un montículo.
  const inicio = casilla(desde);
  const fin = casilla(hasta);
  const loQueFalta = (c: number) => {
    const dx = Math.abs((c % columnas) - (fin % columnas));
    const dy = Math.abs(Math.floor(c / columnas) - Math.floor(fin / columnas));
    return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
  };
  const cola = new Monticulo();
  const mejor = new Float64Array(total).fill(Infinity);
  const previa = new Int32Array(total).fill(-1);
  const cerrada = new Uint8Array(total);
  mejor[inicio] = 0;
  cola.meter(loQueFalta(inicio), inicio);
  for (let c = cola.sacar(); c !== undefined && c !== fin; c = cola.sacar()) {
    if (cerrada[c]) continue;
    cerrada[c] = 1;
    const aqui = c;
    alrededor(aqui, (v, paso) => {
      if (cerrada[v]) return;
      const g = (mejor[aqui] as number) + paso * coste(v);
      if (g >= (mejor[v] as number)) return;
      mejor[v] = g;
      previa[v] = aqui;
      cola.meter(g + loQueFalta(v), v);
    });
  }

  const camino: number[] = [];
  for (let c = fin; c >= 0; c = previa[c] as number) camino.unshift(c);
  const primera = camino.findIndex((c) => !tierra(c));
  if (primera < 0 || primera > TIERRA_MAXIMA) return null;
  let ultima = camino.length - 1;
  while (tierra(camino[ultima] as number)) ultima--;
  if (camino.length - 1 - ultima > TIERRA_MAXIMA) return null;
  return enderezar(
    camino.slice(primera, ultima + 1).map(centro),
    // Recto solo por agua abierta: rozar la costa se deja como lo trazó la búsqueda.
    (p) => coste(casilla(p)) === COSTE.mar,
  );
}

/** Quita los puntos que sobran cuando se puede ir en línea recta de uno a otro. */
function enderezar(puntos: Punto[], libre: (p: Punto) => boolean): Punto[] {
  const recto = (a: Punto, b: Punto) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (PASO / 2));
    for (let i = 1; i < n; i++)
      if (!libre([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])) return false;
    return true;
  };
  const r: Punto[] = [];
  for (let i = 0; i < puntos.length;) {
    r.push(puntos[i] as Punto);
    let j = puntos.length - 1;
    while (j > i + 1 && !recto(puntos[i] as Punto, puntos[j] as Punto)) j--;
    i = j > i ? j : i + 1;
  }
  return r;
}

/**
 * Qué puntos del mapa son tierra, de una vez para todo el mapa: se pinta en pequeño y se miran los
 * píxeles (preguntar a cada territorio costaba demasiado). Sin lienzo (pruebas), todo es tierra.
 */
export function mascaraTierra(
  ancho: number,
  alto: number,
  trazos: Iterable<string>,
): (x: number, y: number) => boolean {
  if (typeof Path2D === "undefined") return () => true;
  const W = Math.ceil(ancho / DETALLE);
  const H = Math.ceil(alto / DETALLE);
  const lienzo = document.createElement("canvas");
  lienzo.width = W;
  lienzo.height = H;
  const c = lienzo.getContext("2d");
  if (!c) return () => true;
  c.scale(1 / DETALLE, 1 / DETALLE);
  for (const d of trazos) c.fill(new Path2D(d));
  const { data } = c.getImageData(0, 0, W, H);
  return (x, y) => {
    // A los lados el mapa se repite; arriba y abajo hay mar.
    const i = Math.floor((((x % ancho) + ancho) % ancho) / DETALLE);
    const j = Math.floor(y / DETALLE);
    return j >= 0 && j < H && (data[(j * W + i) * 4 + 3] ?? 0) > 110;
  };
}

/** Trazo SVG que pasa cerca de los puntos con las esquinas redondeadas. */
export function trazoSuave(puntos: readonly Punto[]): string {
  const [p, ...resto] = puntos;
  if (!p) return "";
  let d = `M${p[0]},${p[1]}`;
  resto.forEach((q, i) => {
    const s = resto[i + 1];
    d += s ? ` Q${q[0]},${q[1]} ${(q[0] + s[0]) / 2},${(q[1] + s[1]) / 2}` : ` L${q[0]},${q[1]}`;
  });
  return d;
}

/** Cola de prioridad mínima (montículo binario). */
class Monticulo {
  private readonly datos: [number, number][] = [];

  meter(prioridad: number, valor: number): void {
    const d = this.datos;
    let i = d.push([prioridad, valor]) - 1;
    while (i > 0) {
      const padre = (i - 1) >> 1;
      if (d[padre]![0] <= d[i]![0]) break;
      [d[padre], d[i]] = [d[i]!, d[padre]!];
      i = padre;
    }
  }

  sacar(): number | undefined {
    const d = this.datos;
    const primero = d[0];
    const ultimo = d.pop();
    if (!primero || !ultimo) return undefined;
    if (d.length > 0) {
      d[0] = ultimo;
      for (let i = 0; ;) {
        const hijo = [2 * i + 1, 2 * i + 2]
          .filter((k) => k < d.length)
          .reduce((m, k) => (d[k]![0] < d[m]![0] ? k : m), i);
        if (hijo === i) break;
        [d[hijo], d[i]] = [d[i]!, d[hijo]!];
        i = hijo;
      }
    }
    return primero[1];
  }
}
