// La capital: una base militar propia modelada en 3D (ADR-0045). Se dibuja una sola vez por pareja
// de colores y se guarda como imagen con su sombra: en el mapa no hay 3D en marcha.
//
// Para que parezca construida sobre el mapa y no pegada encima, el suelo de la escena coincide con el
// del mapa: se mira desde arriba y lo alto se desplaza hacia el norte (proyección oblicua). El sol es
// el mismo que ilumina las montañas (`SOL` en tools/mapas/relieve.mjs).
import type { BufferGeometry, Material, Object3D } from "three";

/** Lado del dibujo en unidades del mapa, y dónde queda en él el centro del suelo. */
export const LADO_BASE = 64;
export const SUELO_BASE = { x: 30, y: 43 };
/** Medio ancho de lo construido: lo que ocupa en el suelo (unidades del mapa). */
export const RADIO_BASE = 19;

const PIXELES = 448;
const SOL = [-0.7, 0.62, -0.38] as const;
/** Cuánto se ve de las paredes: unidades hacia arriba en el mapa por unidad de altura. */
const ALZADO = 0.92;
const CONTORNO = 0.9;

const MURO = "#f6f4ec";
const NEGRO = "#15191c";
const CRISTAL = "#33495a";

const hechas = new Map<string, Promise<string | null>>();

/** ¿Hay 3D? En pruebas o equipos sin WebGL se queda la estrella de siempre. */
const hayWebGL = (): boolean =>
  typeof WebGL2RenderingContext !== "undefined" && typeof document !== "undefined";

async function dibujar(fundador: string, dueno: string): Promise<string | null> {
  const T = await import("three");
  const lienzo = document.createElement("canvas");
  const pintor = new T.WebGLRenderer({
    canvas: lienzo,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  pintor.setSize(PIXELES, PIXELES, false);
  pintor.shadowMap.enabled = true;
  pintor.shadowMap.type = T.PCFSoftShadowMap;

  const escena = new T.Scene();
  const base = new T.Group();
  base.rotation.y = 0.42; // de esquina: se ven dos paredes de cada edificio
  escena.add(base);
  const basura: (BufferGeometry | Material)[] = [];
  const negro = new T.MeshBasicMaterial({ color: NEGRO, side: T.BackSide });
  basura.push(negro);

  /** La misma pieza algo más gruesa y en negro, vista por dentro: su contorno. */
  const contornoDe = (forma: BufferGeometry): BufferGeometry => {
    const g = forma.clone();
    const p = g.getAttribute("position");
    const n = g.getAttribute("normal");
    const suma = new Map<string, InstanceType<typeof T.Vector3>[]>();
    const clave = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    for (let i = 0; i < p.count; i++) {
      const v = new T.Vector3(n.getX(i), n.getY(i), n.getZ(i));
      const lista = suma.get(clave(i)) ?? [];
      if (!lista.some((w) => w.dot(v) > 0.99)) lista.push(v);
      suma.set(clave(i), lista);
    }
    const nuevas = Array.from({ length: p.count }, (_, i) => {
      const m = new T.Vector3();
      for (const v of suma.get(clave(i)) ?? []) m.add(v);
      return m.normalize().multiplyScalar(CONTORNO * 1.2);
    });
    nuevas.forEach((m, i) => p.setXYZ(i, p.getX(i) + m.x, p.getY(i) + m.y, p.getZ(i) + m.z));
    return g;
  };
  const pieza = (
    forma: BufferGeometry,
    color: string,
    [x, y, z]: readonly [number, number, number],
    o: { padre?: Object3D; contorno?: boolean; giro?: readonly [number, number, number] } = {},
  ) => {
    const material = new T.MeshLambertMaterial({ color, flatShading: true, side: T.DoubleSide });
    const malla = new T.Mesh(forma, material);
    malla.position.set(x, y, z);
    if (o.giro) malla.rotation.set(...o.giro);
    malla.castShadow = true;
    malla.receiveShadow = true;
    basura.push(forma, material);
    if (o.contorno !== false) {
      const borde = contornoDe(forma);
      basura.push(borde);
      malla.add(new T.Mesh(borde, negro));
    }
    (o.padre ?? base).add(malla);
    return malla;
  };
  const claro = (color: string) =>
    `#${new T.Color(color).lerp(new T.Color("#fff"), 0.05).getHexString()}`;
  const caja = (w: number, h: number, d: number) => new T.BoxGeometry(w, h, d);

  // Hangar: bóveda del color de quien fundó la capital, con su portón.
  const arco = (radio: number, fondo: number) => {
    const s = new T.Shape();
    s.moveTo(radio, 0);
    s.absarc(0, 0, radio, 0, Math.PI, false);
    s.closePath();
    return new T.ExtrudeGeometry(s, { depth: fondo, bevelEnabled: false, curveSegments: 9 });
  };
  pieza(arco(8.6, 19), claro(fundador), [-9.5, 0, -8]);
  pieza(arco(8.5, 0.4), MURO, [-9.5, 0, 11], { contorno: false });
  pieza(arco(5.6, 0.4), NEGRO, [-9.5, 0, 11.4], { contorno: false });

  // Cuartel bajo, con azotea del color de quien la tiene ahora y una hilera de ventanas.
  pieza(caja(16, 7, 11), MURO, [9, 3.5, 6]);
  pieza(caja(13.6, 0.8, 8.6), claro(dueno), [9, 7.2, 6], { contorno: false });
  for (const x of [4.2, 9, 13.8])
    pieza(caja(3, 2.6, 0.4), CRISTAL, [x, 3.8, 11.6], { contorno: false });

  // Torre de mando: fuste claro, cabina de cristal y tejado del dueño.
  pieza(caja(6.4, 13, 6.4), MURO, [5.5, 6.5, -7.5]);
  pieza(new T.CylinderGeometry(5.6, 4.6, 6.4, 6), CRISTAL, [5.5, 16.2, -7.5]);
  pieza(new T.CylinderGeometry(4.2, 5.6, 1.6, 6), claro(dueno), [5.5, 20.2, -7.5]);

  // El suelo solo recoge la sombra: debajo se ve el terreno del mapa.
  const formaSuelo = new T.PlaneGeometry(200, 200);
  formaSuelo.rotateX(-Math.PI / 2);
  const sombra = new T.ShadowMaterial({ opacity: 0.42 });
  basura.push(formaSuelo, sombra);
  const suelo = new T.Mesh(formaSuelo, sombra);
  suelo.receiveShadow = true;
  escena.add(suelo);

  escena.add(new T.HemisphereLight("#ffffff", "#a4a9b5", 2));
  const sol = new T.DirectionalLight("#fff6e6", 2.5);
  sol.position.set(SOL[0] * 80, SOL[1] * 80, SOL[2] * 80);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, {
    left: -40,
    right: 40,
    top: 40,
    bottom: -40,
    near: 1,
    far: 200,
  });
  sol.shadow.normalBias = 0.12;
  sol.shadow.radius = 3;
  escena.add(sol);

  const camara = new T.OrthographicCamera(
    -SUELO_BASE.x,
    LADO_BASE - SUELO_BASE.x,
    SUELO_BASE.y,
    SUELO_BASE.y - LADO_BASE,
    0.1,
    200,
  );
  camara.up.set(0, 0, -1);
  camara.position.set(0, 100, 0);
  camara.lookAt(0, 0, 0);
  // Oblicua: en la vista, y += ALZADO · altura (z de cámara = altura − 100).
  camara.projectionMatrix.multiply(
    new T.Matrix4().set(1, 0, 0, 0, 0, 1, ALZADO, ALZADO * 100, 0, 0, 1, 0, 0, 0, 0, 1),
  );
  camara.projectionMatrixInverse.copy(camara.projectionMatrix).invert();
  escena.traverse((o) => (o.frustumCulled = false));
  pintor.render(escena, camara);
  const url = lienzo.toDataURL("image/png");
  for (const b of basura) b.dispose();
  sol.shadow.dispose();
  pintor.dispose();
  pintor.forceContextLoss();
  return url;
}

/** Los colores de jugador son variables CSS: Three.js necesita su valor. */
function colorReal(css: string): string {
  const variable = /^var\((--[\w-]+)\)$/.exec(css)?.[1];
  if (!variable) return css;
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || "#888888";
}

/** La imagen de la base (fundador, dueño actual), o `null` si aquí no se puede dibujar en 3D. */
export function imagenBase(fundador: string, dueno: string): Promise<string | null> {
  if (!hayWebGL()) return Promise.resolve(null);
  const clave = `${fundador}|${dueno}`;
  let hecha = hechas.get(clave);
  if (!hecha) {
    hecha = dibujar(colorReal(fundador), colorReal(dueno)).catch(() => null);
    hechas.set(clave, hecha);
  }
  return hecha;
}
