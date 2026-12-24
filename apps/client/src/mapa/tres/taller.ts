// Lo común a todo lo que se modela en 3D para el mapa: piezas con su contorno negro, el sol de las
// montañas (`SOL` en tools/mapas/relieve.mjs) y la proyección. Se mira desde arriba y lo alto se
// desplaza hacia arriba en la pantalla (oblicua): así el suelo del 3D es el suelo del mapa, y con el
// tablero inclinado 45° en la pelea coincide casi con lo que se vería de verdad.
//
// Unidades: las del mapa. x hacia el este, z hacia el sur (la «y» del mapa) e y hacia arriba.
import {
  BackSide,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type OrthographicCamera,
} from "three";

export const SOL = new Vector3(-0.7, 0.62, -0.38).normalize();
/** Cuánto se ve de las paredes: unidades hacia arriba en el mapa por unidad de altura. */
export const ALZADO = 0.92;
const CONTORNO = 1.08;

export const MURO = "#f6f4ec";
export const NEGRO = "#15191c";
export const CRISTAL = "#33495a";
export const HORMIGON = "#aeb4ba";
export const ROJO = "#d6423b";
export const LUZ = "#ffe48a";

type Trio = readonly [number, number, number];

export interface Taller {
  /** Una pieza pintada en `lugar`, con su contorno (salvo `contorno: false`), dentro de `padre`. */
  pieza(
    padre: Object3D,
    forma: BufferGeometry,
    color: string,
    lugar: Trio,
    o?: { contorno?: boolean; giro?: Trio },
  ): Mesh;
  /** Para soltarlo con lo demás. */
  guardar<X extends BufferGeometry | Material>(x: X): X;
  /** Libera la memoria de todo lo hecho aquí. */
  liberar(): void;
}

export const caja = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
export const tubo = (arriba: number, abajo: number, alto: number, lados = 14) =>
  new CylinderGeometry(arriba, abajo, alto, lados);
/** El color de un jugador, apenas aclarado: al sol se ve como el de su territorio. */
export const claro = (color: string) =>
  `#${new Color(color).lerp(new Color("#fff"), 0.05).getHexString()}`;

/** Los colores de jugador son variables CSS: Three.js necesita su valor. */
export function colorReal(css: string): string {
  const variable = /^var\((--[\w-]+)\)$/.exec(css)?.[1];
  if (!variable) return css;
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || "#888888";
}

/** La misma forma algo más gruesa: en negro y vista por dentro, es su contorno. */
function contornoDe(forma: BufferGeometry): BufferGeometry {
  const g = forma.clone();
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const suma = new Map<string, Vector3[]>();
  const clave = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
  for (let i = 0; i < p.count; i++) {
    const v = new Vector3(n.getX(i), n.getY(i), n.getZ(i));
    const lista = suma.get(clave(i)) ?? [];
    if (!lista.some((w) => w.dot(v) > 0.99)) lista.push(v);
    suma.set(clave(i), lista);
  }
  const nuevas = Array.from({ length: p.count }, (_, i) => {
    const m = new Vector3();
    for (const v of suma.get(clave(i)) ?? []) m.add(v);
    return m.normalize().multiplyScalar(CONTORNO);
  });
  nuevas.forEach((m, i) => p.setXYZ(i, p.getX(i) + m.x, p.getY(i) + m.y, p.getZ(i) + m.z));
  return g;
}

export function crearTaller(): Taller {
  const basura: (BufferGeometry | Material)[] = [];
  const guardar = <X extends BufferGeometry | Material>(x: X): X => (basura.push(x), x);
  const negro = guardar(new MeshBasicMaterial({ color: NEGRO, side: BackSide }));
  return {
    pieza(padre, forma, color, [x, y, z], o = {}) {
      guardar(forma);
      const malla = new Mesh(
        forma,
        guardar(
          new MeshLambertMaterial({
            color,
            flatShading: true,
            side: DoubleSide,
            shadowSide: BackSide, // si no, cada cara se hace sombra a sí misma y sale punteada
          }),
        ),
      );
      malla.position.set(x, y, z);
      if (o.giro) malla.rotation.set(...o.giro);
      malla.castShadow = true;
      malla.receiveShadow = true;
      if (o.contorno !== false) malla.add(new Mesh(guardar(contornoDe(forma)), negro));
      padre.add(malla);
      return malla;
    },
    guardar,
    liberar() {
      for (const b of basura) b.dispose();
      basura.length = 0;
    },
  };
}

/** Cielo y sol; `alcance`: medio lado de la zona en la que hay sombras. */
export function crearLuces(alcance: number, detalle: number) {
  const cielo = new HemisphereLight("#ffffff", "#a4a9b5", 2);
  const sol = new DirectionalLight("#fff6e6", 2.5);
  sol.castShadow = true;
  sol.shadow.mapSize.set(detalle, detalle);
  sol.shadow.normalBias = 0.12;
  sol.shadow.radius = 3;
  /** Lleva el sol a donde pasan las cosas (a `alto` del suelo): sus sombras siempre caben. */
  const mirar = (x: number, alto: number, z: number, lado = alcance) => {
    sol.target.position.set(x, alto, z);
    sol.position.copy(sol.target.position).addScaledVector(SOL, 100 + lado);
    Object.assign(sol.shadow.camera, {
      left: -lado,
      right: lado,
      top: lado,
      bottom: -lado,
      near: 1,
      far: 200 + lado * 2 + alto * 2,
    });
    sol.shadow.camera.updateProjectionMatrix();
    sol.target.updateMatrixWorld();
  };
  mirar(0, 0, 0);
  return { cielo, sol, mirar };
}

const ALTURA_CAMARA = 1000;

/**
 * Pone la cámara a mirar el trozo de mapa `x0…x1`, `y0…y1`. `giro`: grados que hay que deshacer para
 * que lo alto apunte hacia arriba en la pantalla aunque el tablero esté girado.
 */
export function mirarMapa(
  camara: OrthographicCamera,
  { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number },
  giro = 0,
): void {
  camara.up.set(0, 0, -1);
  camara.position.set(0, ALTURA_CAMARA, 0);
  camara.lookAt(0, 0, 0);
  Object.assign(camara, { left: x0, right: x1, top: -y0, bottom: -y1, near: 0.1, far: 1100 });
  camara.updateProjectionMatrix();
  const g = (giro * Math.PI) / 180;
  const [sx, sy] = [Math.sin(g) * ALZADO, Math.cos(g) * ALZADO];
  // En la vista, z = altura − ALTURA_CAMARA.
  camara.projectionMatrix.multiply(
    new Matrix4().set(
      ...([1, 0, sx, sx * ALTURA_CAMARA, 0, 1, sy, sy * ALTURA_CAMARA] as const),
      ...([0, 0, 1, 0, 0, 0, 0, 1] as const),
    ),
  );
  camara.projectionMatrixInverse.copy(camara.projectionMatrix).invert();
  camara.updateMatrixWorld();
}
