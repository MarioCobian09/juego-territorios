// Escena 3D de la batalla (three.js): dados de los colores de cada bando que caen sobre su
// territorio y, al asentarse, se comparan de dos en dos. El resultado lo decide el motor: aquí solo
// se anima hasta que cada dado muestra el valor que ya salió. Se carga bajo demanda (import()).
import {
  AmbientLight,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PointLight,
  Quaternion,
  Scene,
  CanvasTexture,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export interface Punto2D {
  x: number;
  y: number;
}

export interface OpcionesBatalla {
  contenedor: HTMLElement;
  ancho: number;
  alto: number;
  /** Dónde cae cada bando (px de la vista). */
  origen: Punto2D;
  destino: Punto2D;
  dadosAtacante: readonly number[];
  dadosDefensor: readonly number[];
  colorAtacante: string;
  colorDefensor: string;
  /** Sin caída ni giros: los dados aparecen ya asentados. */
  sinMovimiento: boolean;
  /** Se llama una vez, al acabar o al saltar. */
  alTerminar(): void;
}

export interface BatallaEnCurso {
  /** Salta a lo que queda al final y termina. */
  saltar(): void;
  destruir(): void;
}

/** Valor de la cara que mira a +x, -x, +y, -y, +z, -z (las opuestas suman 7). */
const VALOR_CARAS = [2, 5, 1, 6, 3, 4] as const;
const NORMALES = [
  new Vector3(1, 0, 0),
  new Vector3(-1, 0, 0),
  new Vector3(0, 1, 0),
  new Vector3(0, -1, 0),
  new Vector3(0, 0, 1),
  new Vector3(0, 0, -1),
];
const FOV = 38;
const CAIDA_MS = 1050;
const ESCALONADO_MS = 140;
const COMPARAR_EN_MS = 1750;
const FIN_MS = 3300;

/** Puntos de cada valor en una cara de 0..1. */
const PUNTOS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [
    [0.28, 0.28],
    [0.72, 0.72],
  ],
  3: [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
  4: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  5: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.5, 0.5],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  6: [
    [0.28, 0.25],
    [0.72, 0.25],
    [0.28, 0.5],
    [0.72, 0.5],
    [0.28, 0.75],
    [0.72, 0.75],
  ],
};

function texturaCara(valor: number, color: string): CanvasTexture {
  const t = 128;
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = t;
  const c = lienzo.getContext("2d");
  if (c) {
    const base = new Color(color);
    const claro = base.clone().lerp(new Color("#ffffff"), 0.22);
    const g = c.createLinearGradient(0, 0, t, t);
    g.addColorStop(0, `#${claro.getHexString()}`);
    g.addColorStop(1, `#${base.getHexString()}`);
    c.fillStyle = g;
    c.fillRect(0, 0, t, t);
    c.strokeStyle = "rgba(0,0,0,0.35)";
    c.lineWidth = 6;
    c.strokeRect(3, 3, t - 6, t - 6);
    for (const [x, y] of PUNTOS[valor] ?? []) {
      c.beginPath();
      c.arc(x * t, y * t, t * 0.085, 0, Math.PI * 2);
      c.fillStyle = "#fff6d6";
      c.fill();
      c.strokeStyle = "rgba(0,0,0,0.45)";
      c.lineWidth = 3;
      c.stroke();
    }
  }
  const tex = new CanvasTexture(lienzo);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

const facil = (p: number) => 1 - Math.pow(1 - p, 3);
const acotar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface Dado {
  grupo: Group;
  cuerpo: Mesh;
  sombra: Mesh;
  /** Posición final en el mundo y retraso de caída. */
  fin: Vector3;
  inicio: Vector3;
  retraso: number;
  objetivo: Quaternion;
  eje: Vector3;
  vueltas: number;
  lado: "a" | "d";
  valor: number;
  resultado: "gana" | "pierde" | "sin-par";
}

/** Reproduce la batalla en un canvas que se añade a `contenedor`. */
export function reproducirBatalla(op: OpcionesBatalla): BatallaEnCurso {
  const { ancho, alto } = op;
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(ancho, alto);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = "batalla-lienzo";
  op.contenedor.prepend(renderer.domElement);

  const escena = new Scene();
  // 1 unidad del mundo = 1 px en el plano z = 0.
  const zCamara = alto / 2 / Math.tan((FOV * Math.PI) / 360);
  const camara = new PerspectiveCamera(FOV, ancho / alto, 10, zCamara * 3);
  camara.position.set(ancho / 2, alto / 2, zCamara);
  camara.lookAt(ancho / 2, alto / 2, 0);
  escena.add(new AmbientLight(0xffffff, 1.5));
  const sol = new DirectionalLight(0xffffff, 2.4);
  sol.position.set(ancho * 0.3, alto * 0.9, zCamara * 0.8);
  escena.add(sol);
  const foco = new PointLight(0xffe2b0, 1.2, zCamara * 3);
  foco.position.set(ancho / 2, alto / 2, zCamara * 0.6);
  escena.add(foco);

  const lado = acotar(Math.min(ancho, alto) * 0.12, 34, 76);
  const geometria = new RoundedBoxGeometry(lado, lado, lado, 4, lado * 0.14);
  const geometriaSombra = new CircleGeometry(lado * 0.62, 24);
  const texturas: CanvasTexture[] = [];
  const materiales: MeshStandardMaterial[] = [];

  const ordenados = (v: readonly number[]) => [...v].sort((a, b) => b - a);
  const a = ordenados(op.dadosAtacante);
  const d = ordenados(op.dadosDefensor);
  const pares = Math.min(a.length, d.length);

  const dados: Dado[] = [];
  const crear = (valores: number[], ancla: Punto2D, color: string, bando: "a" | "d") => {
    valores.forEach((valor, i) => {
      const caras = VALOR_CARAS.map((v) => {
        const tex = texturaCara(v, color);
        texturas.push(tex);
        const m = new MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.15 });
        materiales.push(m);
        return m;
      });
      const cuerpo = new Mesh(geometria, caras);
      const sombra = new Mesh(
        geometriaSombra,
        new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35 }),
      );
      const grupo = new Group();
      grupo.add(sombra, cuerpo);
      escena.add(grupo);

      const separacion = lado * 1.3;
      const x = ancla.x + (i - (valores.length - 1) / 2) * separacion + (Math.random() - 0.5) * 8;
      const y = ancla.y + (Math.random() - 0.5) * lado * 0.5;
      const fin = new Vector3(x, alto - y, lado / 2);
      const inicio = new Vector3(
        x + (Math.random() - 0.5) * lado * 3,
        alto - y + alto * 0.28,
        zCamara * 0.45,
      );
      const cara = VALOR_CARAS.indexOf(valor as 1);
      const q0 = new Quaternion().setFromUnitVectors(
        NORMALES[cara >= 0 ? cara : 4] as Vector3,
        new Vector3(0, 0, 1),
      );
      const giro = new Quaternion().setFromAxisAngle(
        new Vector3(0, 0, 1),
        (Math.random() - 0.5) * 0.7,
      );
      const par = valores.length > 0 ? i : 0;
      dados.push({
        grupo,
        cuerpo,
        sombra,
        fin,
        inicio,
        retraso: (bando === "a" ? 0 : 70) + par * ESCALONADO_MS,
        objetivo: giro.multiply(q0),
        eje: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        vueltas: 2 + Math.random() * 1.5,
        lado: bando,
        valor,
        resultado:
          i < pares
            ? (bando === "a" ? a[i]! > d[i]! : d[i]! >= a[i]!)
              ? "gana"
              : "pierde"
            : "sin-par",
      });
    });
  };
  // Cada bando se coloca en el orden de sus dados (de mayor a menor) para que los pares se lean.
  crear(a, op.origen, op.colorAtacante, "a");
  crear(d, op.destino, op.colorDefensor, "d");

  let terminada = false;
  let fotograma = 0;
  const inicioReloj = performance.now();
  const temp = new Quaternion();

  const pintar = (t: number) => {
    for (const x of dados) {
      const p = op.sinMovimiento ? 1 : acotar((t - x.retraso) / CAIDA_MS, 0, 1);
      const e = facil(p);
      x.grupo.visible = op.sinMovimiento || t >= x.retraso;
      const rebote = Math.abs(Math.sin(p * Math.PI * 2.5)) * lado * 0.7 * Math.pow(1 - p, 2);
      x.grupo.position.set(
        x.inicio.x + (x.fin.x - x.inicio.x) * e,
        x.inicio.y + (x.fin.y - x.inicio.y) * e,
        x.fin.z + (x.inicio.z - x.fin.z) * Math.pow(1 - e, 2) + rebote,
      );
      temp.setFromAxisAngle(x.eje, (1 - e) * x.vueltas * Math.PI * 2);
      x.cuerpo.quaternion.copy(x.objetivo).multiply(temp);
      // La sombra queda en el suelo, bajo el dado.
      x.sombra.position.set(0, 0, -(x.grupo.position.z - 1));
      const alto01 = acotar((x.grupo.position.z - lado / 2) / (lado * 3), 0, 1);
      x.sombra.scale.setScalar(1 - alto01 * 0.4);

      // Comparación: el ganador crece y brilla; el perdedor se apaga.
      const c = op.sinMovimiento ? 1 : acotar((t - COMPARAR_EN_MS) / 420, 0, 1);
      const escala =
        x.resultado === "gana" ? 1 + 0.22 * c : x.resultado === "pierde" ? 1 - 0.18 * c : 1;
      x.cuerpo.scale.setScalar(escala);
      for (const m of x.cuerpo.material as MeshStandardMaterial[]) {
        m.emissive.set(x.resultado === "gana" ? 0xffd25a : 0x000000);
        m.emissiveIntensity = x.resultado === "gana" ? 0.45 * c : 0;
        m.color.setScalar(x.resultado === "pierde" ? 1 - 0.55 * c : 1);
      }
    }
    renderer.render(escena, camara);
  };

  const terminar = () => {
    if (terminada) return;
    terminada = true;
    cancelAnimationFrame(fotograma);
    op.alTerminar();
  };

  const bucle = () => {
    const t = performance.now() - inicioReloj;
    pintar(t);
    if (t >= (op.sinMovimiento ? 1100 : FIN_MS)) terminar();
    else fotograma = requestAnimationFrame(bucle);
  };
  bucle();

  return {
    saltar() {
      if (terminada) return;
      pintar(FIN_MS);
      terminar();
    },
    destruir() {
      terminada = true;
      cancelAnimationFrame(fotograma);
      for (const t of texturas) t.dispose();
      for (const m of materiales) m.dispose();
      geometria.dispose();
      geometriaSombra.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
