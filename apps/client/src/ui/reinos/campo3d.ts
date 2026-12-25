// La batalla en 3D (ADR-0047): las dos huestes en un prado, con la ciudad o el castillo al fondo. Quién
// tira y quién cae lo dice el motor; aquí solo se ve. Los dados y las cuentas van encima, en la página.
//
// Cada tipo de figura se funde en dos mallas (cuerpo y contorno) que se repiten: aunque haya cuarenta en
// el campo, la gráfica solo recibe unas pocas órdenes por cuadro.
import {
  BackSide,
  BufferAttribute,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  Fog,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Rango, TiradaReino, Tropa, Unidad } from "@territorios/shared";
import {
  BRAZO_ARRIBA,
  BRAZO_ATRAS,
  bosque,
  catapulta,
  ciudad,
  esMonumento,
  miniatura,
} from "../../mapa/tres/medieval";
import { TIERRA, crearNube, type Bola } from "../../mapa/tres/nube";
import { NEGRO, caja, colorReal, crearTaller, tubo, type Taller } from "../../mapa/tres/taller";
import { fondoDe, formacion, vivasDe, type Puesto } from "./formacion";

type Bando = "atacante" | "defensor";
const BANDOS: readonly Bando[] = ["atacante", "defensor"];
/** Hacia dónde mira cada bando. */
const RUMBO: Record<Bando, 1 | -1> = { atacante: 1, defensor: -1 };

export interface DatosCampo {
  tropas: Record<Bando, Tropa>;
  colores: Record<Bando, string>;
  castillo: boolean;
  /** El monumento de la ciudad que se disputa (vacío: en el campo). */
  monumento: string;
  tiradas: readonly TiradaReino[];
  /** Cuándo empezó la escena (`performance.now()`) y lo que tardan en llegar las huestes. */
  inicio: number;
  entraMs: number;
  /** Lo que dura el golpe de la tirada `i`, desde que caen los dados. */
  golpeMs(i: number): number;
}

/** Dónde va la cuenta de cada tipo de tropa, en tanto por ciento del campo. */
export interface Cuenta {
  bando: Bando;
  unidad: Unidad;
  x: number;
  y: number;
}

export interface Campo {
  /** La tirada que se ve (−1: aún llegan; pasada la última, se acabó) y si ya cayeron los dados. */
  paso(p: { i: number; golpe: boolean }): void;
  destruir(): void;
}

const tramo = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const suave = (t: number) => t * t * (3 - 2 * t);
const frena = (t: number) => 1 - (1 - t) ** 3;
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;
const azar = (i: number, j = 0) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/** En qué parte del golpe (0 a 1) llega el daño de cada rango. */
const IMPACTO: Record<Rango, number> = {
  asedio: 0.5,
  arquero: 0.46,
  caballeria: 0.42,
  general: 0.4,
};
/** Tope de puntos por cuadro: en pantallas muy densas baja la nitidez, no la fluidez. */
const PUNTOS_MAX = 2.4e6;
/** Con este tiempo medio por cuadro (ms), la próxima batalla se ve con los dibujos planos. */
const LENTO_MS = 75;
const FOV = 25;
/** Desde qué altura se mira (radianes sobre el horizonte). */
const PICADO = 0.42;

let equipoLento = false;
/** ¿Se puede pelear en 3D? No, si este equipo ya resultó lento. */
export const campoListo = (): boolean => !equipoLento;

// --- Un solo lienzo para todas las batallas: preparar otro cuesta más que la batalla ---
let pintor: WebGLRenderer | null = null;
function pedirPintor(): WebGLRenderer {
  if (pintor && !pintor.getContext().isContextLost()) return pintor;
  pintor = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  pintor.setClearColor(0x000000, 0);
  pintor.shadowMap.enabled = true;
  return pintor;
}
/** Al salir de la partida: la gráfica queda libre. */
export function soltar(): void {
  pintor?.dispose();
  pintor?.forceContextLoss();
  pintor = null;
}

/** Todo un grupo en dos geometrías: el cuerpo, con el color en cada vértice, y su contorno. */
export function fundir(o: Object3D): { cuerpo: BufferGeometry; contorno: BufferGeometry } {
  o.updateMatrixWorld(true);
  const alReves = o.matrixWorld.clone().invert();
  const cuerpo: BufferGeometry[] = [];
  const contorno: BufferGeometry[] = [];
  o.traverse((m) => {
    if (!(m instanceof Mesh)) return;
    const material = m.material as MeshLambertMaterial;
    const forma = m.geometry as BufferGeometry;
    const g = forma.index ? forma.toNonIndexed() : forma.clone();
    for (const a of Object.keys(g.attributes)) if (a !== "position") g.deleteAttribute(a);
    g.applyMatrix4(alReves.clone().multiply(m.matrixWorld));
    if (material.side === BackSide) return void contorno.push(g);
    const n = g.getAttribute("position").count;
    const { r, g: v, b } = material.color;
    const color = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.set([r, v, b], i * 3);
    g.setAttribute("color", new BufferAttribute(color, 3));
    g.computeVertexNormals();
    cuerpo.push(g);
  });
  const junta = (l: BufferGeometry[]) => {
    const r = mergeGeometries(l);
    for (const g of l) g.dispose();
    return r;
  };
  return { cuerpo: junta(cuerpo), contorno: junta(contorno) };
}

interface Figura extends Puesto {
  bando: Bando;
  /** Cuándo cae (ms), o `null` si sigue en pie. */
  cae: number | null;
}

/** Copias de una misma figura: cada cuadro se dice dónde va cada una. */
interface Copias {
  poner(i: number, m: Matrix4): void;
  listo(): void;
}

export function crearCampo(
  padre: HTMLElement,
  d: DatosCampo,
  alMedir: (cuentas: Cuenta[]) => void,
): Campo | null {
  let lienzo: WebGLRenderer;
  try {
    lienzo = pedirPintor();
  } catch {
    return null;
  }
  const el = lienzo.domElement;
  el.className = "rn-lienzo";
  el.setAttribute("aria-hidden", "true");
  padre.appendChild(el);

  const escena = new Scene();
  escena.fog = new Fog("#e6d6a6", 330, 900);
  const camara = new PerspectiveCamera(FOV, 2, 10, 1400);
  const sol = new DirectionalLight("#fff1d6", 2.7);
  sol.position.set(-90, 150, 105);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 1024);
  sol.shadow.normalBias = 0.2;
  sol.shadow.radius = 3;
  Object.assign(sol.shadow.camera, {
    ...{ left: -170, right: 170, top: 120, bottom: -90, near: 10, far: 420 },
  });
  escena.add(new HemisphereLight("#fffaf0", "#9a9a6a", 2), sol);

  const basura: { dispose(): void }[] = [];
  const guardar = <X extends { dispose(): void }>(x: X): X => (basura.push(x), x);
  const pintado = guardar(
    new MeshLambertMaterial({
      ...{ vertexColors: true, flatShading: true, side: DoubleSide, shadowSide: BackSide },
    }),
  );
  const negro = guardar(new MeshBasicMaterial({ color: NEGRO, side: BackSide }));

  /** Modela algo una vez y lo deja fundido. */
  const modelar = (hacer: (t: Taller, g: Group) => void) => {
    const t = crearTaller();
    const g = new Group();
    hacer(t, g);
    const r = fundir(g);
    t.liberar();
    return { cuerpo: guardar(r.cuerpo), contorno: guardar(r.contorno) };
  };
  const copiar = (m: { cuerpo: BufferGeometry; contorno: BufferGeometry }, n: number): Copias => {
    const mallas = [
      new InstancedMesh(m.cuerpo, pintado, n),
      new InstancedMesh(m.contorno, negro, n),
    ];
    for (const x of mallas) {
      x.frustumCulled = false;
      escena.add(guardar(x));
    }
    (mallas[0] as InstancedMesh).castShadow = true;
    (mallas[0] as InstancedMesh).receiveShadow = true;
    return {
      poner: (i, matriz) => mallas.forEach((x) => x.setMatrixAt(i, matriz)),
      listo: () => mallas.forEach((x) => (x.instanceMatrix.needsUpdate = true)),
    };
  };

  // --- El paisaje: prado, lomas, bosque y, si la hay, la ciudad que se disputa ---
  const paisaje = modelar((t, g) => {
    t.pieza(g, caja(1600, 2, 1100), "#a9ad66", [0, -1, -200], { contorno: false });
    for (let i = 0; i < 9; i++) {
      const claros = tubo(1, 1, 0.12, 22);
      claros.scale(26 + azar(i, 1) * 44, 1, 10 + azar(i, 2) * 16);
      t.pieza(g, claros, i % 2 ? "#b7b771" : "#9ba25a", [-150 + i * 38, 0, azar(i, 3) * 130 - 90], {
        contorno: false,
      });
    }
    // Las lomas del horizonte, cada vez más pálidas.
    for (const [x, z, r, alto, color] of [
      [-250, -330, 150, 58, "#a5aa78"],
      [40, -390, 210, 74, "#b3b489"],
      [300, -340, 170, 62, "#a9ad7c"],
      [-90, -300, 120, 34, "#9ba363"],
      [170, -290, 120, 32, "#a2a869"],
    ] as const) {
      const loma = new SphereGeometry(1, 18, 9);
      loma.scale(r, alto, 60);
      t.pieza(g, loma, color, [x, -4, z]);
    }
    const arbol = (x: number, z: number, k: number, cual: number, especie: string) => {
      const a = new Group();
      a.position.set(x, 0, z);
      a.scale.setScalar(k);
      g.add(a);
      bosque(t, a, especie, cual);
    };
    arbol(-150, -96, 2.6, 0, "robles");
    arbol(-108, -128, 2.4, 2, "abetos");
    arbol(-52, -142, 2.3, 1, "robles");
    arbol(8, -150, 2.4, 2, "abetos");
    arbol(196, -120, 2.6, 0, "abetos");
    arbol(-206, -60, 2.8, 2, "robles");
    if (!d.castillo && !d.monumento) arbol(112, -110, 2.7, 0, "robles");
    // Matas de hierba.
    for (let i = 0; i < 46; i++) {
      const [x, z] = [azar(i, 5) * 340 - 170, azar(i, 6) * 190 - 120];
      t.pieza(
        g,
        tubo(0.1, 1.5, 3 + azar(i, 7) * 3, 5),
        i % 3 ? "#8f9a52" : "#c3bf74",
        [x, 1.5, z],
        {
          contorno: false,
        },
      );
    }
  });
  const suelo = new Mesh(paisaje.cuerpo, pintado);
  suelo.receiveShadow = true;
  escena.add(suelo, new Mesh(paisaje.contorno, negro));
  if (d.castillo || d.monumento) {
    const plaza = modelar((t, g) =>
      ciudad(
        ...([t, g, esMonumento(d.monumento) ? d.monumento : null] as const),
        ...([colorReal(d.colores.defensor), d.castillo] as const),
      ),
    );
    const lejos = new Group();
    for (const [g, m] of [
      [plaza.cuerpo, pintado],
      [plaza.contorno, negro],
    ] as const) {
      const malla = new Mesh(g, m);
      malla.castShadow = malla.receiveShadow = m === pintado;
      lejos.add(malla);
    }
    lejos.position.set(96, 0, -92);
    lejos.rotation.y = -0.32;
    lejos.scale.setScalar(2.35);
    escena.add(lejos);
  }

  // --- Las huestes ---
  const figuras: Figura[] = [];
  /** Las figuras de cada tipo y sus copias; en las catapultas, el brazo y la piedra van aparte. */
  const grupos: {
    bando: Bando;
    unidad: Unidad;
    suyas: Figura[];
    copias: Copias;
    brazo?: { copias: Copias; piedra: Copias; eje: Vector3; cuchara: Vector3 };
  }[] = [];
  for (const bando of BANDOS) {
    const color = colorReal(d.colores[bando]);
    const puestos = formacion(d.tropas[bando]);
    for (const unidad of ["lacayo", "arquero", "caballeria", "asedio"] as const) {
      const suyas = puestos
        .filter((p) => p.unidad === unidad)
        .map((p): Figura => ({ ...p, x: -p.x * RUMBO[bando], bando, cae: null }));
      if (suyas.length === 0) continue;
      figuras.push(...suyas);
      if (unidad !== "asedio") {
        const m = modelar((t, g) => void g.add(miniatura(t, unidad, color)));
        grupos.push({ bando, unidad, suyas, copias: copiar(m, suyas.length) });
        continue;
      }
      const eje = new Vector3();
      const cuchara = new Vector3();
      const partes: Object3D[] = [];
      const base = modelar((t, g) => {
        const c = catapulta(t, g, color);
        eje.copy(c.brazo.position);
        cuchara.copy(c.piedra.position);
        c.brazo.remove(c.piedra);
        g.remove(c.brazo);
        c.brazo.position.set(0, 0, 0);
        c.brazo.rotation.set(0, 0, 0);
        c.piedra.position.set(0, 0, 0);
        partes.push(c.brazo, c.piedra);
        // Se funden antes de que el taller suelte sus formas.
        for (const p of partes) {
          const f = fundir(p);
          p.userData.fundido = { cuerpo: guardar(f.cuerpo), contorno: guardar(f.contorno) };
        }
      });
      const [brazo, piedra] = partes.map((p) => {
        const f = p.userData.fundido as { cuerpo: BufferGeometry; contorno: BufferGeometry };
        return copiar(f, suyas.length);
      });
      if (!brazo || !piedra) continue;
      grupos.push({
        ...{ bando, unidad, suyas, copias: copiar(base, suyas.length) },
        brazo: { copias: brazo, piedra, eje, cuchara },
      });
    }
  }
  const delBando = (b: Bando) => figuras.filter((f) => f.bando === b);
  const enPie = (b: Bando) => delBando(b).filter((f) => f.cae === null);

  // --- Lo que vuela ---
  interface Tiro {
    de: Vector3;
    a: Vector3;
    sale: number;
    ms: number;
    alto: number;
  }
  const MAX_FLECHAS = 40;
  const MAX_PIEDRAS = 12;
  const flechas: Tiro[] = [];
  const piedras: Tiro[] = [];
  const copiasFlecha = copiar(
    modelar((t, g) => {
      const giro = [0, 0, Math.PI / 2] as const;
      t.pieza(g, tubo(0.34, 0.34, 13, 6), "#7a5230", [0, 0, 0], { giro });
      t.pieza(g, tubo(0.05, 1, 2.8, 6), "#c3ccd2", [7.6, 0, 0], { giro: [0, 0, -Math.PI / 2] });
      for (const r of [0, Math.PI / 2])
        t.pieza(g, caja(3.4, 1.9, 0.2), "#f4ecd8", [-5.6, 0, 0], { giro: [r, 0, 0] });
    }),
    MAX_FLECHAS,
  );
  const copiasPiedra = copiar(
    modelar((t, g) => void t.pieza(g, new DodecahedronGeometry(3.6, 0), "#aa9c82", [0, 0, 0])),
    MAX_PIEDRAS,
  );
  /** Polvaredas: dónde, desde cuándo, lo que duran, su radio y cuántas bolas. */
  const polvaredas: { x: number; z: number; sale: number; ms: number; r: number; n: number }[] = [];
  const POLVO = 110;
  const nube = crearNube(POLVO, 0.42, { perspectiva: true, tinte: TIERRA });
  escena.add(nube.objeto);
  const polvareda = (x: number, z: number, sale: number, ms: number, r: number, n: number) => {
    polvaredas.push({ x, z, sale, ms, r, n });
    if (polvaredas.length > 40) polvaredas.shift();
  };

  // --- La cámara: se acerca a lo que ocupan las dos huestes ---
  const medio = Math.max(84, ...BANDOS.map((b) => fondoDe(formacion(d.tropas[b])) + 8));
  const mira = new Vector3(0, 21, 0);
  const desde = new Vector3(0, Math.sin(PICADO), Math.cos(PICADO));
  let distancia = 300;
  let [w, h] = [0, 0];
  const colocarCamara = (lejos: number, tiembla = 0, t = 0) => {
    camara.position.copy(mira).addScaledVector(desde, distancia * lejos);
    camara.position.x += Math.sin(t / 13) * tiembla;
    camara.position.y += Math.cos(t / 17) * tiembla;
    camara.lookAt(mira.x, mira.y, mira.z);
  };
  const medir = () => {
    const [nw, nh] = [padre.clientWidth, padre.clientHeight];
    if (nw === 0 || nh === 0 || (nw === w && nh === h)) return;
    [w, h] = [nw, nh];
    lienzo.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(PUNTOS_MAX / (w * h))),
    );
    lienzo.setSize(w, h);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    distancia = Math.max(215, medio / (Math.tan((FOV * Math.PI) / 360) * camara.aspect) + 30);
    colocarCamara(1);
    camara.updateMatrixWorld();
    const p = new Vector3();
    alMedir(
      grupos.map(({ bando, unidad, suyas }) => {
        const x = suyas.reduce((n, f) => n + f.x, 0) / suyas.length;
        // A los pies de cada grupo; la caballería, que está detrás, sobre sus cabezas.
        const z = Math.max(...suyas.map((f) => f.z));
        if (z < -30) p.set(x, 47, z).project(camara);
        else p.set(x, 0, z + 14).project(camara);
        return { bando, unidad, x: (p.x + 1) * 50, y: (1 - p.y) * 50 };
      }),
    );
  };

  // --- Qué está pasando ---
  let ahoraEs: { i: number; golpe: boolean; en: number } = { i: -1, golpe: true, en: d.inicio };
  const tiradaDe = () => d.tiradas[ahoraEs.i] ?? null;
  const acabado = () => ahoraEs.i >= d.tiradas.length;
  /** ¿Le toca pelear a esta figura en la tirada de ahora? */
  const pelea = (f: Figura): Rango | null => {
    const t = tiradaDe();
    if (!t || t[f.bando].length === 0) return null;
    if (t.rango === "general") return f.unidad === "asedio" ? null : "general";
    return t.rango === f.unidad ? t.rango : null;
  };

  const golpear = (i: number, en: number) => {
    const t = d.tiradas[i];
    if (!t) return;
    const ms = d.golpeMs(i);
    const llega = en + ms * IMPACTO[t.rango];
    for (const bando of BANDOS) {
      const otro: Bando = bando === "atacante" ? "defensor" : "atacante";
      const rivales = enPie(otro);
      const suyos = enPie(bando).filter((f) => f.unidad === t.rango);
      const n = t[bando].length;
      if (n === 0 || rivales.length === 0) continue;
      if (t.rango === "arquero" || t.rango === "asedio") {
        if (suyos.length === 0) continue;
        const flecha = t.rango === "arquero";
        const cuantos = flecha ? Math.min(14, n * 2 + 2) : Math.min(6, n);
        for (let j = 0; j < cuantos; j++) {
          const de = suyos[j % suyos.length] as Figura;
          const a = rivales[Math.floor(azar(j, i + 11) * rivales.length)] as Figura;
          const r = flecha ? 9 : 5;
          const sale = en + ms * (flecha ? 0.03 + 0.1 * azar(j, i) : 0.1 + 0.02 * (j % 3));
          const tiro: Tiro = {
            de: new Vector3(
              de.x + RUMBO[bando] * (flecha ? 12 : 4),
              flecha ? 16 : 36,
              de.z + (azar(j, 3) - 0.5) * 6,
            ),
            a: new Vector3(a.x + (azar(j, 4) - 0.5) * r * 2, 0, a.z + (azar(j, 5) - 0.5) * r * 1.6),
            sale,
            ms: llega - sale + ms * 0.08 * azar(j, 8),
            alto: flecha ? 30 + 14 * azar(j, 9) : 46,
          };
          const [lista, tope] = flecha ? [flechas, MAX_FLECHAS] : [piedras, MAX_PIEDRAS];
          lista.push(tiro);
          if (lista.length > tope) lista.shift();
          if (!flecha) polvareda(tiro.a.x, tiro.a.z, sale + tiro.ms, 620, 15, 9);
        }
      } else {
        for (const f of suyos) polvareda(f.x + RUMBO[bando] * 14, f.z, en, ms * 0.9, 9, 4);
      }
    }
    if (t.rango === "general" || t.rango === "caballeria")
      for (const z of [-16, 4, 22]) polvareda(azar(z, i) * 14 - 7, z, llega, 520, 11, 6);
    contarBajas(t, llega, ms);
  };

  /** Caen los que sobran según lo que quedó de cada tipo. */
  const contarBajas = (t: TiradaReino, llega: number, ms: number) => {
    for (const { bando, unidad, suyas } of grupos) {
      const queda = (bando === "atacante" ? t.quedaAtacante : t.quedaDefensor)[unidad];
      const vivas = vivasDe(unidad, queda, d.tropas[bando][unidad]);
      for (const f of suyas)
        if (f.i >= vivas && f.cae === null) f.cae = llega + azar(f.i, vivas) * ms * 0.16;
    }
  };

  // --- Cada cuadro ---
  const [m4, brazo4, q, giro, sitio, tam] = [
    new Matrix4(),
    new Matrix4(),
    new Quaternion(),
    new Euler(0, 0, 0, "YZX"),
    new Vector3(),
    new Vector3(1, 1, 1),
  ];
  const CERO = new Matrix4().makeScale(0, 0, 0);

  /** Sitio, postura y tamaño de una figura en este instante; `null` si ya no se ve. */
  const postura = (f: Figura, ahora: number): Matrix4 | null => {
    const lado = RUMBO[f.bando];
    const fase = azar(f.i, f.unidad.length + (lado > 0 ? 0 : 7)) * Math.PI * 2;
    let { x } = f;
    let y = 0;
    let inclina = 0.025 * Math.sin(ahora / 420 + fase);
    let gira = 0.16 * Math.sin(fase * 3) - lado * 0.12;
    // Llegan a paso de marcha.
    const entra = tramo(0, 1, (ahora - d.inicio) / d.entraMs - 0.08 * azar(f.i, 2));
    if (entra < 1) {
      const u = frena(entra);
      x -= lado * 175 * (1 - u);
      if (f.unidad !== "asedio") y = 5.5 * Math.abs(Math.sin(u * 22 + fase)) * (1 - entra * 0.6);
      inclina -= 0.1 * (1 - entra);
    }
    const rango = pelea(f);
    const vivo = f.cae === null || ahora < f.cae;
    if (rango && vivo) {
      const ms = d.golpeMs(ahoraEs.i);
      if (!ahoraEs.golpe) {
        // Los dados ruedan: se tensan.
        const u = suave(tramo(0, ms * 0.8, ahora - ahoraEs.en));
        if (rango !== "asedio") x -= lado * 4 * u;
        inclina += (rango === "caballeria" ? 0.28 : rango === "asedio" ? 0 : 0.12) * u;
      } else {
        const u = tramo(0, 1, (ahora - ahoraEs.en) / ms);
        const golpe = IMPACTO[rango];
        const va = u < golpe ? suave(u / golpe) : 1 - suave(tramo(golpe + 0.06, 1, u));
        if (rango === "caballeria") {
          // La carga: a galope hasta el enemigo, y vuelta.
          x += lado * (Math.abs(f.x) + 14) * va;
          y = 8 * Math.abs(Math.sin(u * Math.PI * 5)) * (u < 1 ? 1 : 0);
          inclina -= 0.16 * Math.sin(u * Math.PI * 10) * (u < 1 ? 1 : 0);
          if (u > golpe + 0.06)
            gira += Math.PI * suave(tramo(golpe, golpe + 0.16, u)) * (1 - suave(tramo(0.86, 1, u)));
        } else if (rango === "general") {
          x += lado * Math.min(30, Math.abs(f.x) - 9) * va;
          y = 5 * Math.abs(Math.sin(u * Math.PI * 4)) * (u < 1 ? 1 : 0);
          inclina -= 0.34 * Math.sin(Math.PI * tramo(golpe - 0.18, golpe + 0.2, u));
        } else if (rango === "arquero") {
          inclina +=
            0.12 * (1 - frena(tramo(0, 0.12, u))) - 0.06 * Math.sin(Math.PI * tramo(0, 0.4, u));
        } else x -= lado * 3.5 * Math.sin(Math.PI * tramo(0.1, 0.4, u));
      }
    }
    if (acabado() && vivo) y += 9 * Math.abs(Math.sin((ahora - ahoraEs.en) / 170 + fase));
    let talla = 1;
    if (f.cae !== null && ahora >= f.cae) {
      const s = (ahora - f.cae) / 1000;
      if (s > 1.15) return null;
      // Salta hacia atrás, cae de espaldas y se hunde.
      const u = tramo(0, 0.34, s);
      x -= lado * 13 * frena(u);
      y = 11 * 4 * u * (1 - u) + 3 * u;
      inclina = 1.5 * u * u;
      talla = 1 - suave(tramo(0.75, 1.15, s));
    }
    giro.set(0, (lado > 0 ? 0 : Math.PI) + gira, inclina);
    return m4.compose(
      sitio.set(x, y, f.z),
      q.setFromEuler(giro),
      tam.setScalar(Math.max(0.001, talla)),
    );
  };

  /** Cómo está el brazo de una catapulta: tensado, suelto o volviendo. */
  const brazoDe = (f: Figura, ahora: number): { angulo: number; cargada: boolean } => {
    if (pelea(f) !== "asedio") return { angulo: BRAZO_ATRAS, cargada: true };
    const ms = d.golpeMs(ahoraEs.i);
    if (!ahoraEs.golpe)
      return { angulo: BRAZO_ATRAS + 0.16 * tramo(0, ms, ahora - ahoraEs.en), cargada: true };
    const u = (ahora - ahoraEs.en) / ms;
    const suelta = frena(tramo(0.02, 0.12, u));
    const vuelve = suave(tramo(0.6, 0.98, u));
    return {
      angulo: mezcla(BRAZO_ATRAS + 0.16, BRAZO_ARRIBA, suelta * (1 - vuelve)),
      cargada: u < 0.1 || u > 0.98,
    };
  };

  const velocidad = new Vector3();
  const este = new Vector3(1, 0, 0);
  /** Las flechas quedan un rato clavadas donde caen. */
  const CLAVADA = 1500;
  const pintarTiros = (ahora: number) => {
    for (let i = 0; i < MAX_FLECHAS; i++) {
      const t = flechas[i];
      const u = t ? (ahora - t.sale) / t.ms : -1;
      if (!t || u < 0 || ahora > t.sale + t.ms + CLAVADA) {
        copiasFlecha.poner(i, CERO);
        continue;
      }
      const v = Math.min(1, u);
      sitio.lerpVectors(t.de, t.a, v);
      sitio.y += t.alto * 4 * v * (1 - v);
      velocidad.subVectors(t.a, t.de);
      velocidad.y += t.alto * 4 * (1 - 2 * v);
      q.setFromUnitVectors(este, velocidad.normalize());
      const seVa = 1 - tramo(CLAVADA - 300, CLAVADA, ahora - t.sale - t.ms);
      copiasFlecha.poner(i, m4.compose(sitio, q, tam.setScalar(Math.max(0.001, 1.1 * seVa))));
    }
    copiasFlecha.listo();
    for (let i = 0; i < MAX_PIEDRAS; i++) {
      const t = piedras[i];
      const u = t ? (ahora - t.sale) / t.ms : -1;
      if (!t || u < 0 || u > 1) {
        copiasPiedra.poner(i, CERO);
        continue;
      }
      sitio.lerpVectors(t.de, t.a, u);
      sitio.y += t.alto * 4 * u * (1 - u);
      q.setFromEuler(giro.set(ahora / 110, 0, ahora / 90 + i));
      copiasPiedra.poner(i, m4.compose(sitio, q, tam.setScalar(1.25)));
    }
    copiasPiedra.listo();
  };

  const pintarPolvo = (ahora: number) => {
    const bolas: Bola[] = [];
    // El de la marcha de llegada.
    const llegan = (ahora - d.inicio) / d.entraMs;
    if (llegan < 1.1)
      figuras.forEach((f, n) => {
        const lado = RUMBO[f.bando];
        const u = tramo(0, 1, llegan);
        const v = (llegan * 5 + azar(n, 1)) % 1;
        bolas.push({
          x: f.x - lado * (175 * (1 - frena(u)) + 10 + 12 * v),
          y: 2 + 3 * v,
          z: f.z + 4,
          radio: 5 * (1 - u * 0.7),
          gasto: v,
          tono: 0.92,
          semilla: azar(n, 4),
        });
      });
    polvaredas.forEach((p, k) => {
      const t = (ahora - p.sale) / p.ms;
      if (t <= 0 || t >= 1) return;
      for (let i = 0; i < p.n; i++) {
        const v = tramo(0, 0.65 + 0.35 * azar(i, k), t);
        const a = (i / p.n) * Math.PI * 2 + azar(i, k + 1);
        const r = p.r * mezcla(0.25, 1.25, frena(v)) * (0.7 + 0.5 * azar(i, k + 2));
        bolas.push({
          x: p.x + Math.cos(a) * r,
          y: 2 + p.r * 0.9 * frena(v) * azar(i, k + 3),
          z: p.z + Math.sin(a) * r * 0.7,
          radio: p.r * mezcla(0.28, 0.5, frena(v)),
          gasto: tramo(0.3, 1, v),
          tono: 0.92,
          semilla: azar(i, k + 5),
        });
      }
    });
    nube.pintar(bolas.slice(-POLVO));
  };

  let marco = 0;
  let previo = 0;
  let [cuadros, suma] = [0, 0];
  const cuadro = () => {
    marco = requestAnimationFrame(cuadro);
    const ahora = performance.now();
    const pasado = ahora - previo;
    previo = ahora;
    // Los primeros preparan el 3D; una pausa larga es la pestaña oculta.
    if (++cuadros > 4 && pasado < 900) suma += pasado;
    medir();
    for (const g of grupos) {
      g.suyas.forEach((f, i) => {
        const m = postura(f, ahora);
        g.copias.poner(i, m ?? CERO);
        if (!g.brazo) return;
        const { copias, piedra, eje, cuchara } = g.brazo;
        if (!m) {
          copias.poner(i, CERO);
          return piedra.poner(i, CERO);
        }
        const { angulo, cargada } = brazoDe(f, ahora);
        brazo4.makeRotationZ(angulo).setPosition(eje).premultiply(m);
        copias.poner(i, brazo4);
        if (cargada) brazo4.multiply(new Matrix4().setPosition(cuchara));
        piedra.poner(i, cargada ? brazo4 : CERO);
      });
      for (const c of [g.copias, g.brazo?.copias, g.brazo?.piedra]) c?.listo();
    }
    pintarTiros(ahora);
    pintarPolvo(ahora);
    // Cada piedra que cae sacude un poco la vista.
    const golpe = piedras.reduce((n, t) => {
      const s = ahora - t.sale - t.ms;
      return s > 0 && s < 260 ? Math.max(n, 1 - s / 260) : n;
    }, 0);
    const llega = suave(tramo(0, 1, (ahora - d.inicio) / d.entraMs));
    colocarCamara(mezcla(1.12, 1, llega), golpe * 1.7, ahora);
    lienzo.render(escena, camara);
  };
  medir();
  cuadro();

  return {
    paso(p) {
      if (p.i === ahoraEs.i && p.golpe === ahoraEs.golpe) return;
      const en = performance.now();
      ahoraEs = { ...p, en };
      if (p.golpe) golpear(p.i, en);
    },
    destruir() {
      cancelAnimationFrame(marco);
      if (cuadros > 30 && suma / (cuadros - 4) > LENTO_MS) equipoLento = true;
      el.remove();
      nube.liberar();
      for (const x of basura) x.dispose();
      sol.shadow.dispose();
      lienzo.renderLists.dispose();
    },
  };
}

/** Prepara los programas de la gráfica antes de la primera batalla, sin que se vea. */
export function calentar(): void {
  if (pintor) return;
  const lejos = document.createElement("div");
  Object.assign(lejos.style, { position: "fixed", left: "-999px", width: "64px", height: "32px" });
  document.body.appendChild(lejos);
  const tropa: Tropa = { lacayo: 1, arquero: 1, caballeria: 1, asedio: 1 };
  const campo = crearCampo(
    lejos,
    {
      tropas: { atacante: tropa, defensor: tropa },
      colores: { atacante: "#888888", defensor: "#888888" },
      ...{ castillo: true, monumento: "", tiradas: [], inicio: performance.now(), entraMs: 1 },
      golpeMs: () => 1,
    },
    () => undefined,
  );
  campo?.destruir();
  lejos.remove();
}
