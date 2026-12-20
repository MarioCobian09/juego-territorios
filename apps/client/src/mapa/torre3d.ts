// La capital como torre en 3D: un bastión propio (tambor, almenas y bandera). Se dibuja una sola vez
// por pareja de colores y se guarda como imagen: en el mapa no hay 3D en marcha (ADR-0041).

const ANCHO = 160;
const ALTO = 200;
const PIEDRA = "#e9e1cf";

const hechas = new Map<string, Promise<string | null>>();

/** ¿Hay 3D? En pruebas o equipos sin WebGL se queda la estrella de siempre. */
const hayWebGL = (): boolean =>
  typeof WebGL2RenderingContext !== "undefined" && typeof document !== "undefined";

async function dibujar(base: string, bandera: string): Promise<string | null> {
  const T = await import("three");
  const lienzo = document.createElement("canvas");
  const pintor = new T.WebGLRenderer({
    canvas: lienzo,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  pintor.setSize(ANCHO, ALTO, false);
  const escena = new T.Scene();
  const piezas: { dispose(): void }[] = [];
  const pieza = (
    forma: InstanceType<
      typeof T.CylinderGeometry | typeof T.BoxGeometry | typeof T.ExtrudeGeometry
    >,
    color: string,
    x: number,
    y: number,
    z = 0,
  ) => {
    const material = new T.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true });
    const malla = new T.Mesh(forma, material);
    malla.position.set(x, y, z);
    escena.add(malla);
    piezas.push(forma, material);
    return malla;
  };
  // Basamento del color fundador, tambor de piedra, cornisa y almenas.
  pieza(new T.CylinderGeometry(1.45, 1.65, 0.55, 8), base, 0, 0.27);
  pieza(new T.CylinderGeometry(0.95, 1.15, 1.9, 8), PIEDRA, 0, 1.45);
  pieza(new T.CylinderGeometry(1.2, 1.0, 0.4, 8), base, 0, 2.55);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.25;
    const almena = pieza(
      new T.BoxGeometry(0.46, 0.45, 0.32),
      PIEDRA,
      Math.sin(a) * 0.93,
      2.97,
      Math.cos(a) * 0.93,
    );
    almena.rotation.y = a;
  }
  pieza(new T.BoxGeometry(0.42, 0.75, 0.2), "#3b2f26", 0, 0.92, 1.08);
  // Mástil y bandera de quien la tiene ahora.
  pieza(new T.CylinderGeometry(0.07, 0.07, 1.9, 6), "#4a3a2c", 0, 3.65);
  const paño = new T.Shape();
  paño.moveTo(0, 0.45);
  paño.quadraticCurveTo(0.7, 0.75, 1.55, 0.4);
  paño.lineTo(1.2, 0);
  paño.lineTo(1.55, -0.4);
  paño.quadraticCurveTo(0.7, -0.15, 0, -0.45);
  pieza(new T.ExtrudeGeometry(paño, { depth: 0.08, bevelEnabled: false }), bandera, 0.05, 4.1);

  escena.add(new T.HemisphereLight("#ffffff", "#5a5a6e", 1.6));
  const sol = new T.DirectionalLight("#ffffff", 1.8);
  sol.position.set(-4, 7, 5);
  escena.add(sol);
  const camara = new T.OrthographicCamera(-2, 2, 2.5, -2.5, 0.1, 40);
  camara.position.set(2.4, 7.2, 10);
  camara.lookAt(0, 2.3, 0);
  pintor.render(escena, camara);
  const url = lienzo.toDataURL("image/png");
  for (const p of piezas) p.dispose();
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

/** La imagen de la torre, o `null` si aquí no se puede dibujar en 3D. */
export function imagenTorre(base: string, bandera: string): Promise<string | null> {
  if (!hayWebGL()) return Promise.resolve(null);
  const clave = `${base}|${bandera}`;
  let hecha = hechas.get(clave);
  if (!hecha) {
    hecha = dibujar(colorReal(base), colorReal(bandera)).catch(() => null);
    hechas.set(clave, hecha);
  }
  return hecha;
}
