// Dónde cae y dónde se alinea cada dado (puro). Coordenadas del tablero, con «y» hacia abajo.
export interface Punto {
  x: number;
  y: number;
}

/** Lo que se ve del tablero. */
export interface Zona {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface SitioDado {
  cae: Punto;
  /** Frente a su pareja; el que no tiene pareja, detrás de los suyos. */
  alineado: Punto;
}

/** Distancias en lados de dado. */
const FILA_CAE = 1.5;
const FILA_DUELO = 1.65;
/** Entre los centros de los dos bandos: así no se enciman en ninguna dirección, ni con 3 contra 2. */
const ENTRE_BANDOS = 3.6;
/** Medio dado y un poco de aire: el dado rueda y tiene altura. */
const BORDE = 0.75;

const acotar = (v: number, a: number, b: number) =>
  a > b ? (a + b) / 2 : Math.min(b, Math.max(a, v));

export function disponerDados(o: {
  zona: Zona;
  lado: number;
  origen: Punto;
  destino: Punto;
  atacante: number;
  defensor: number;
}): { atacante: SitioDado[]; defensor: SitioDado[] } {
  const { zona, lado } = o;
  const borde = lado * BORDE;
  const meter = (p: Punto, medioAncho: number, medioAlto: number): Punto => ({
    x: acotar(p.x, zona.x0 + borde + medioAncho, zona.x1 - borde - medioAncho),
    y: acotar(p.y, zona.y0 + borde + medioAlto, zona.y1 - borde - medioAlto),
  });
  const medioAlto = (n: number) => ((n - 1) / 2) * lado * FILA_CAE;
  const ha = medioAlto(o.atacante);
  const hd = medioAlto(o.defensor);
  let a = meter(o.origen, 0, ha);
  let d = meter(o.destino, 0, hd);

  // Territorios pegados: los bandos se separan sobre su recta y luego vuelven juntos a lo visible.
  const dist = Math.hypot(d.x - a.x, d.y - a.y);
  const minimo = lado * ENTRE_BANDOS;
  if (dist < minimo) {
    const ux = dist > 1 ? (d.x - a.x) / dist : 1;
    const uy = dist > 1 ? (d.y - a.y) / dist : 0;
    const falta = (minimo - dist) / 2;
    a = { x: a.x - ux * falta, y: a.y - uy * falta };
    d = { x: d.x + ux * falta, y: d.y + uy * falta };
    const corregir = (va: number, vd: number, ma: number, md: number, v0: number, v1: number) => {
      const sobraAbajo = Math.max(0, v0 + borde - Math.min(va - ma, vd - md));
      const sobraArriba = Math.max(0, Math.max(va + ma, vd + md) - (v1 - borde));
      return sobraAbajo - sobraArriba;
    };
    const cx = corregir(a.x, d.x, 0, 0, zona.x0, zona.x1);
    const cy = corregir(a.y, d.y, ha, hd, zona.y0, zona.y1);
    a = { x: a.x + cx, y: a.y + cy };
    d = { x: d.x + cx, y: d.y + cy };
  }

  // El duelo: cada pareja en una fila, frente a frente, alrededor del centro de los dos.
  const pares = Math.min(o.atacante, o.defensor);
  const sobra = o.atacante !== o.defensor ? lado * 1.5 : 0;
  const cabe = (zona.x1 - zona.x0) / 2 - borde - sobra;
  const mitad = Math.max(lado * 1.4, Math.min(Math.abs(d.x - a.x) * 0.3, cabe));
  const filas = Math.max(o.atacante, o.defensor);
  const medio = meter(
    { x: (a.x + d.x) / 2, y: (a.y + d.y) / 2 },
    mitad + sobra,
    ((filas - 1) / 2) * lado * FILA_DUELO,
  );
  const sentido = d.x >= a.x ? 1 : -1;
  const bando = (n: number, ancla: Punto, signo: number): SitioDado[] =>
    Array.from({ length: n }, (_, i) => ({
      cae: { x: ancla.x, y: ancla.y + (i - (n - 1) / 2) * lado * FILA_CAE },
      alineado:
        i < pares
          ? { x: medio.x + signo * mitad, y: medio.y + (i - (pares - 1) / 2) * lado * FILA_DUELO }
          : {
              x: medio.x + signo * (mitad + sobra),
              y: medio.y + (i - pares - (n - pares - 1) / 2) * lado * FILA_DUELO,
            },
    }));
  return { atacante: bando(o.atacante, a, -sentido), defensor: bando(o.defensor, d, sentido) };
}
