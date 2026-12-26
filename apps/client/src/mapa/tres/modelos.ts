// Los modelos: lo que se construye en el mapa (la capital y los lugares especiales), el misil, el
// barco, el avión y la placa del blindaje. Propios y hechos con formas sencillas (ADR-0010).
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Path,
  Shape,
  Vector2,
  type BufferGeometry,
  type Object3D,
} from "three";
import {
  CRISTAL,
  HORMIGON,
  LUZ,
  MURO,
  NEGRO,
  ROJO,
  caja,
  claro,
  tubo,
  type Taller,
} from "./taller";

/** Media bóveda tumbada: el hangar y su portón. */
const arco = (radio: number, fondo: number) => {
  const s = new Shape();
  s.moveTo(radio, 0);
  s.absarc(0, 0, radio, 0, Math.PI, false);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: fondo, bevelEnabled: false, curveSegments: 9 });
};

/** Nave baja con azotea del color de quien la tiene ahora y una hilera de ventanas. */
function nave(t: Taller, en: Object3D, x: number, z: number, dueno: string): void {
  t.pieza(en, caja(16, 7, 11), MURO, [x, 3.5, z]);
  t.pieza(en, caja(13.6, 0.8, 8.6), claro(dueno), [x, 7.2, z], { contorno: false });
  for (const dx of [-4.8, 0, 4.8])
    t.pieza(en, caja(3, 2.6, 0.4), CRISTAL, [x + dx, 3.8, z + 5.6], { contorno: false });
}

export function capital(t: Taller, en: Object3D, fundador: string, dueno: string): void {
  // Hangar: bóveda del color de quien fundó la capital, con su portón.
  t.pieza(en, arco(8.6, 19), claro(fundador), [-9.5, 0, -8]);
  t.pieza(en, arco(8.5, 0.4), MURO, [-9.5, 0, 11], { contorno: false });
  t.pieza(en, arco(5.6, 0.4), NEGRO, [-9.5, 0, 11.4], { contorno: false });
  nave(t, en, 9, 6, dueno);
  // Torre de mando: fuste claro, cabina de cristal y tejado del dueño.
  t.pieza(en, caja(6.4, 13, 6.4), MURO, [5.5, 6.5, -7.5]);
  t.pieza(en, tubo(5.6, 4.6, 6.4, 6), CRISTAL, [5.5, 16.2, -7.5]);
  t.pieza(en, tubo(4.2, 5.6, 1.6, 6), claro(dueno), [5.5, 20.2, -7.5]);
}

/** El misil en pie, con la base en el suelo: el mismo en el arsenal y en vuelo. Mide 24 de alto. */
export function misil(t: Taller, dueno: string): Group {
  const g = new Group();
  for (const giro of [0.4, 0.4 + Math.PI / 2])
    t.pieza(g, caja(13, 6, 1.4), ROJO, [0, 2, 0], { giro: [0, giro, 0] });
  t.pieza(g, tubo(3.6, 3.6, 17), MURO, [0, 8.5, 0]);
  t.pieza(g, tubo(3.7, 3.7, 1.8), claro(dueno), [0, 11.5, 0], { contorno: false });
  t.pieza(g, tubo(0.3, 3.6, 7), ROJO, [0, 20.5, 0]);
  return g;
}

/** Dónde está el misil en el arsenal (sin el giro de la construcción). */
export const PLATAFORMA = { x: -8, y: 3, z: 1 };

/** `cargado`: con su misil en pie; si no, solo queda la marca del despegue. */
export function arsenal(t: Taller, en: Object3D, dueno: string, cargado = true): void {
  const { x, y, z } = PLATAFORMA;
  t.pieza(en, tubo(9.5, 10.5, 2, 8), HORMIGON, [x, 1, z]);
  if (cargado) {
    const m = misil(t, dueno);
    m.position.set(x, y, z);
    en.add(m);
  } else {
    t.pieza(en, tubo(5.4, 5.4, 0.4, 10), NEGRO, [x, 2.2, z], { contorno: false });
    t.pieza(en, tubo(2.6, 2.6, 0.4, 10), "#4a4f55", [x, 2.5, z], { contorno: false });
  }
  nave(t, en, 10, 4, dueno);
}

const PIEDRA = "#c4bcab";
const PIEDRA_SOMBRA = "#9d9585";

/** Cuatro torreones unidos por una muralla y, en medio, el torreón mayor con su bandera. */
export function fortaleza(t: Taller, en: Object3D, dueno: string): void {
  t.pieza(en, caja(25, 8, 3), PIEDRA_SOMBRA, [0, 4, -9]);
  for (const x of [-13, 13]) t.pieza(en, caja(3, 8, 17), PIEDRA_SOMBRA, [x, 4, 0]);
  t.pieza(en, caja(12, 15, 9), PIEDRA, [0, 7.5, -2]);
  for (const x of [-4.7, 0, 4.7])
    for (const z of [-5.2, 1.2]) t.pieza(en, caja(2.6, 2.6, 2.6), PIEDRA, [x, 16.2, z]);
  t.pieza(en, tubo(0.45, 0.45, 13, 6), NEGRO, [0, 22, -2], { contorno: false });
  t.pieza(en, caja(9, 5, 0.7), claro(dueno), [4.7, 25.4, -2]);
  t.pieza(en, caja(25, 8, 3), PIEDRA, [0, 4, 9]);
  t.pieza(en, arco(3.4, 0.5), NEGRO, [0, 2.4, 10.6], { contorno: false });
  t.pieza(en, caja(6.8, 2.6, 0.5), NEGRO, [0, 1.3, 10.85], { contorno: false });
  for (const [x, z] of [
    [-13, -9],
    [13, -9],
    [-13, 9],
    [13, 9],
  ] as const) {
    t.pieza(en, tubo(4.1, 4.6, 12, 8), PIEDRA, [x, 6, z]);
    t.pieza(en, tubo(5.2, 4.6, 2.6, 8), PIEDRA, [x, 13, z]);
    t.pieza(en, tubo(3.8, 3.8, 0.7, 8), claro(dueno), [x, 14.4, z], { contorno: false });
  }
}

/** Un diente del tejado de la fábrica: sube en rampa y cae a plomo. */
const diente = (ancho: number, alto: number, fondo: number) => {
  const s = new Shape();
  s.moveTo(-ancho / 2, 0);
  s.lineTo(ancho / 2, 0);
  s.lineTo(-ancho / 2, alto);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: fondo, bevelEnabled: false });
};

/** Nave con tejado de sierra del dueño y dos chimeneas que echan humo. */
export function fabrica(t: Taller, en: Object3D, dueno: string): void {
  for (const [x, alto] of [
    [5, 21],
    [12, 17],
  ] as const) {
    t.pieza(en, tubo(1.9, 2.8, alto), MURO, [x, alto / 2, -8]);
    t.pieza(en, tubo(2.15, 2.3, 3), ROJO, [x, alto - 3, -8], { contorno: false });
    for (const [dx, dy, r] of [
      [0.6, 2.4, 2.5],
      [3.4, 5.4, 3.3],
    ] as const)
      t.pieza(en, new IcosahedronGeometry(r, 1), "#e6ebef", [x + dx, alto + dy, -8]);
  }
  t.pieza(en, caja(30, 9, 14), MURO, [-2, 4.5, 1]);
  for (const x of [-12, -2, 8]) t.pieza(en, diente(10, 6.4, 14), claro(dueno), [x, 9, -6]);
  t.pieza(en, caja(8, 6.4, 0.5), NEGRO, [-9.5, 3.2, 8.2], { contorno: false });
  for (const x of [0.5, 5.5, 10.5])
    t.pieza(en, caja(3.4, 3, 0.4), CRISTAL, [x, 5, 8.2], { contorno: false });
  t.pieza(en, caja(5, 4.4, 4.4), "#e0a63a", [6.5, 2.2, 12.6]);
  t.pieza(en, caja(5, 4.4, 4.4), "#e0a63a", [12.4, 2.2, 11.4]);
}

/** Avión de transporte, con el morro hacia +x y la panza en el suelo. Mide unos 30 de largo. */
export function avion(t: Taller, color: string): Group {
  const g = new Group();
  const TUMBADO = [0, 0, -Math.PI / 2] as const;
  /** Un ala vista desde arriba, en flecha: `x` del encastre, su cuerda, hasta dónde llega y cuánto se echa atrás. */
  const ala = (x: number, cuerda: number, lejos: number, atras: number, punta: number) => {
    const s = new Shape();
    s.moveTo(x, 0);
    s.lineTo(x - atras, lejos);
    s.lineTo(x - atras - punta, lejos);
    s.lineTo(x - cuerda, 0);
    s.lineTo(x - atras - punta, -lejos);
    s.lineTo(x - atras, -lejos);
    s.closePath();
    return s;
  };
  t.pieza(g, levantar(ala(5.5, 8, 17, 8, 3.4), 1.1), claro(color), [0, 2.2, 0]);
  for (const z of [-7, 7])
    t.pieza(g, tubo(1.3, 1.1, 4.4, 10), MURO, [2.6, 1.8, z], { giro: TUMBADO });
  t.pieza(g, tubo(2.7, 2.7, 19), MURO, [0.5, 3.6, 0], { giro: TUMBADO });
  t.pieza(g, tubo(0.9, 2.7, 4.6), MURO, [12.2, 3.6, 0], { giro: TUMBADO });
  t.pieza(g, tubo(2.7, 1.1, 5.4), MURO, [-11.6, 3.9, 0], { giro: TUMBADO });
  t.pieza(g, caja(2.4, 1.7, 3.6), CRISTAL, [10.4, 5.2, 0], { contorno: false });
  t.pieza(g, levantar(ala(-9.8, 4.4, 7, 3.4, 2), 0.8), claro(color), [0, 4.4, 0]);
  t.pieza(g, caja(4.2, 7.4, 0.9), claro(color), [-12.4, 8.6, 0], { giro: [0, 0, 0.32] });
  return g;
}

/** Camión de tropa con la lona de su dueño, el morro hacia +x. */
export function camion(t: Taller, color: string): Group {
  const g = new Group();
  const RUEDA = [Math.PI / 2, 0, 0] as const;
  for (const x of [-7, 0, 8])
    for (const z of [-4.2, 4.2])
      t.pieza(g, tubo(2.3, 2.3, 1.8, 10), NEGRO, [x, 2.3, z], { contorno: false, giro: RUEDA });
  t.pieza(g, caja(23, 1.8, 7.4), "#5a6168", [0, 3.6, 0]);
  t.pieza(g, caja(14, 7.4, 8.8), claro(color), [-4.4, 8.2, 0]);
  t.pieza(g, caja(6.6, 6.6, 8), MURO, [7.4, 7.8, 0]);
  t.pieza(g, caja(0.5, 2.8, 6.6), CRISTAL, [10.8, 9, 0], { contorno: false });
  return g;
}

/** La pista con un avión listo, la torre de control y la terminal. */
export function aeropuerto(t: Taller, en: Object3D, dueno: string): void {
  t.pieza(en, caja(44, 1, 13), "#5a6168", [0, 0.5, 6]);
  for (const x of [-17, -8.5, 0, 8.5, 17])
    t.pieza(en, caja(4.4, 0.3, 1), MURO, [x, 1.1, 6], { contorno: false });
  t.pieza(en, caja(4.6, 13, 4.6), MURO, [-13, 6.5, -9]);
  t.pieza(en, tubo(5.4, 3.8, 5, 6), CRISTAL, [-13, 15.4, -9]);
  t.pieza(en, tubo(3.8, 5.4, 1.6, 6), claro(dueno), [-13, 18.7, -9]);
  nave(t, en, 6, -9, dueno);
  const a = avion(t, dueno);
  a.position.set(3, 1.4, 6);
  a.scale.setScalar(0.8);
  en.add(a);
}

/** Una antena de plato que mira al cielo y, al lado, los interceptores en su lanzador. */
export function radar(t: Taller, en: Object3D, dueno: string): void {
  t.pieza(en, tubo(8.4, 9.6, 3, 8), HORMIGON, [-7, 1.5, 0]);
  t.pieza(en, tubo(2.2, 3.4, 9), MURO, [-7, 7, 0]);
  const plato = new Group();
  t.pieza(plato, tubo(10.6, 3, 4.4, 18), MURO, [0, 2.2, 0]);
  t.pieza(plato, tubo(9.4, 9.4, 0.4, 18), claro(dueno), [0, 4.5, 0], { contorno: false });
  t.pieza(plato, tubo(3.4, 3.4, 0.4, 14), MURO, [0, 4.8, 0], { contorno: false });
  t.pieza(plato, tubo(0.5, 0.5, 6.4, 6), NEGRO, [0, 7.6, 0], { contorno: false });
  t.pieza(plato, new IcosahedronGeometry(1.6, 1), ROJO, [0, 11, 0]);
  plato.position.set(-7, 12.6, 0);
  plato.rotation.set(0.62, 0, -0.42);
  en.add(plato);
  t.pieza(en, caja(13, 3.4, 11), HORMIGON, [11, 1.7, 5]);
  t.pieza(en, caja(11, 6.4, 8.4), claro(dueno), [11, 6.6, 5]);
  for (const x of [7.8, 11, 14.2])
    for (const z of [2.8, 7]) {
      t.pieza(en, tubo(1.25, 1.25, 3.4, 8), MURO, [x, 11, z]);
      t.pieza(en, tubo(0.2, 1.25, 2.6, 8), ROJO, [x, 14, z]);
    }
}

export function puerto(t: Taller, en: Object3D, dueno: string): void {
  // Un faro con su linterna, el almacén y dos contenedores en el muelle.
  t.pieza(en, caja(38, 1.6, 9), HORMIGON, [0, 0.8, 9]);
  t.pieza(en, tubo(4.8, 6.4, 6), MURO, [-9, 4, -3]);
  t.pieza(en, tubo(4.1, 4.8, 5.4), ROJO, [-9, 9.6, -3]);
  t.pieza(en, tubo(3.4, 4.1, 5.4), MURO, [-9, 15, -3]);
  t.pieza(en, tubo(4.8, 4.8, 1), NEGRO, [-9, 18.2, -3], { contorno: false });
  t.pieza(en, tubo(2.8, 2.8, 4, 8), LUZ, [-9, 20.6, -3]);
  t.pieza(en, tubo(0.4, 4, 3.2, 8), ROJO, [-9, 24, -3]);
  nave(t, en, 9, -3, dueno);
  t.pieza(en, caja(8, 4.4, 4.4), claro(dueno), [4, 3.8, 10]);
  t.pieza(en, caja(8, 4.4, 4.4), "#e0a63a", [13.5, 3.8, 10]);
}

/** Una forma dibujada en planta (x, sur) puesta de pie: de `y` hacia arriba, `alto` de gruesa. */
export function levantar(s: Shape, alto: number, abajo = 1): BufferGeometry {
  const g = new ExtrudeGeometry(s, { depth: alto, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  if (abajo !== 1) {
    // El casco se estrecha hacia la quilla.
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const u = abajo + (1 - abajo) * (p.getY(i) / alto);
      p.setXYZ(i, p.getX(i) * (0.5 + u / 2), p.getY(i), p.getZ(i) * u);
    }
    g.computeVertexNormals();
  }
  return g;
}

/** La cubierta del barco vista desde arriba, con la proa hacia +x. */
export function cubierta(k = 1): Shape {
  const s = new Shape();
  s.moveTo(-22 * k, -5 * k);
  s.quadraticCurveTo(-23.5 * k, 0, -22 * k, 5 * k);
  s.quadraticCurveTo(-8 * k, 7.6 * k, 8 * k, 6.6 * k);
  s.quadraticCurveTo(19 * k, 5 * k, 27 * k, 0);
  s.quadraticCurveTo(19 * k, -5 * k, 8 * k, -6.6 * k);
  s.quadraticCurveTo(-8 * k, -7.6 * k, -22 * k, -5 * k);
  return s;
}

/** Barco de guerra, con la proa hacia +x y la línea de flotación en el suelo. */
export function barco(t: Taller, color: string): Group {
  const g = new Group();
  t.pieza(g, levantar(cubierta(), 8, 0.72), claro(color), [0, -1, 0]);
  t.pieza(g, levantar(cubierta(0.9), 0.5), HORMIGON, [0.6, 7, 0], { contorno: false });
  // Castillo, puente con cristales y tejado del color de quien ataca.
  t.pieza(g, caja(17, 4.6, 8.4), MURO, [-7, 9.8, 0]);
  t.pieza(g, caja(8, 5.4, 7), MURO, [-2.6, 14.8, 0]);
  t.pieza(g, caja(8.4, 1.9, 7.4), CRISTAL, [-2.4, 15.6, 0], { contorno: false });
  t.pieza(g, caja(8.6, 0.9, 7.6), claro(color), [-2.6, 17.9, 0], { contorno: false });
  t.pieza(g, tubo(2.3, 2.7, 7.4), ROJO, [-11, 15.6, 0]);
  t.pieza(g, tubo(2.45, 2.4, 1.8), NEGRO, [-11, 18.8, 0], { contorno: false });
  t.pieza(g, tubo(0.5, 0.5, 9, 6), NEGRO, [-3.4, 22.6, 0], { contorno: false });
  // Torreta de proa, con su cañón.
  t.pieza(g, tubo(3, 3.6, 3.4, 8), HORMIGON, [11.5, 9.2, 0]);
  t.pieza(g, tubo(0.75, 0.75, 10, 8), NEGRO, [17.5, 10.4, 0], {
    contorno: false,
    giro: [0, 0, -Math.PI / 2 + 0.12],
  });
  return g;
}

/** Contorno del blindaje: medio ancho 24, de −29 (norte) a 30 (la punta), como la insignia. */
function bordeDerecho(): Vector2[] {
  const p = new Path();
  p.moveTo(0, -29);
  p.bezierCurveTo(8, -24, 16, -22, 24, -22);
  p.lineTo(24, -3);
  p.bezierCurveTo(24, 13, 13, 23, 0, 30);
  return p.getPoints(7);
}

const ACERO = "#d3dbe0";
const FILO = "#86929c";

/** De puntos (x, sur) a una pieza tumbada de `alto` de gruesa. */
function plancha(puntos: readonly Vector2[], alto: number, hueco?: readonly Vector2[]) {
  const s = new Shape(puntos.map((v) => new Vector2(v.x, -v.y)));
  if (hueco) s.holes.push(new Path(hueco.map((v) => new Vector2(v.x, -v.y))));
  const g = new ExtrudeGeometry(s, { depth: alto, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

const espejo = (v: readonly Vector2[]) => v.map((q) => new Vector2(-q.x, q.y)).reverse();

/** La placa, tumbada sobre el terreno: dos planchas que se juntan en una arista, filo y remaches. */
export function placa(t: Taller, g: Object3D): void {
  const derecha = bordeDerecho();
  const todo = [...derecha, ...espejo(derecha).slice(1, -1)];
  t.pieza(g, plancha(todo, 3), FILO, [0, 0, 0]);
  const dentro = derecha.map((v) => new Vector2(v.x * 0.84, v.y * 0.86));
  for (const lado of [1, -1]) {
    const media = lado > 0 ? dentro : espejo(dentro);
    t.pieza(g, plancha(media, 1.6), ACERO, [0, 4.2, 0], {
      contorno: false,
      giro: [0, 0, -0.17 * lado],
    });
  }
  for (const [x, z] of [
    [21.5, -19.5],
    [21.8, -4],
    [13.5, 15.5],
  ] as const)
    for (const lado of [1, -1])
      t.pieza(g, new CylinderGeometry(1.1, 1.3, 1.4, 8), "#eef3f6", [x * lado, 3.6, z], {
        contorno: false,
      });
}

/** La placa hecha pedazos: cada uno con su centro, para que salga despedido desde ahí. */
export function pedazosPlaca(t: Taller): { pieza: Object3D; x: number; z: number }[] {
  const derecha = bordeDerecho();
  const borde = [...derecha, ...espejo(derecha).slice(1, -1)];
  const [cx, cz] = [2, -3];
  const cortes = [0, 3, 6, 9, 12, 16, 20, 24].map((i) => Math.min(i, borde.length));
  return cortes.flatMap((desde, i) => {
    const hasta = cortes[i + 1] ?? borde.length;
    if (hasta <= desde) return [];
    const arco = [...borde.slice(desde, hasta + 1), ...(hasta >= borde.length ? [borde[0]!] : [])];
    const puntos = [new Vector2(cx, cz), ...arco];
    const x = puntos.reduce((n, v) => n + v.x, 0) / puntos.length;
    const z = puntos.reduce((n, v) => n + v.y, 0) / puntos.length;
    const g = new Group();
    const local = puntos.map((v) => new Vector2(v.x - x, v.y - z));
    t.pieza(g, plancha(local, 3.4), i % 2 ? ACERO : "#b3bec6", [0, 0, 0]);
    return [{ pieza: g, x, z }];
  });
}
