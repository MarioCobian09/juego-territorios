// Los modelos: lo que se construye en el mapa (capital, arsenal y puerto), el misil, el barco y la
// placa del blindaje. Propios y hechos con formas sencillas (ADR-0010).
import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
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

export function arsenal(t: Taller, en: Object3D, dueno: string): void {
  const { x, y, z } = PLATAFORMA;
  t.pieza(en, tubo(9.5, 10.5, 2, 8), HORMIGON, [x, 1, z]);
  const m = misil(t, dueno);
  m.position.set(x, y, z);
  en.add(m);
  nave(t, en, 10, 4, dueno);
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
