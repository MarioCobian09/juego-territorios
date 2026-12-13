// Escena 3D de la batalla (three.js): dados de los colores de cada bando que caen sobre su
// territorio y, al asentarse, se comparan de dos en dos. El resultado lo decide el motor: aquí solo
// se anima hasta que cada dado muestra el valor que ya salió. Coreografía: caen rebotando sobre su
// territorio, se alinean por parejas (los que no cuentan se retiran), y en cada pareja el ganador
// embiste al perdedor, que estalla. Se carga bajo demanda (import()).
import {
  AmbientLight,
  BoxGeometry,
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
  Shape,
  ShapeGeometry,
  Vector3,
  WebGLRenderer,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { ritmo } from "../../../estado/velocidad";

export interface Punto2D {
  x: number;
  y: number;
}

export interface OpcionesBatalla {
  contenedor: HTMLElement;
  ancho: number;
  alto: number;
  /** Dónde cae cada bando (px de la vista, ya con el mapa inclinado). */
  origen: Punto2D;
  destino: Punto2D;
  dadosAtacante: readonly number[];
  dadosDefensor: readonly number[];
  colorAtacante: string;
  colorDefensor: string;
  /** Dónde están ahora los dos territorios (la vista puede moverse mientras ruedan los dados). */
  seguir?(): { origen: Punto2D; destino: Punto2D } | null;
  /** Sin caída ni giros: los dados aparecen ya asentados. */
  sinMovimiento: boolean;
  /** Un dado toca la mesa (`bote`: 1 el primero, más fuerte). */
  alBote?(bote: number): void;
  /** Se rompe un dado: baja del atacante («a») o del defensor («d»). */
  alBaja?(bando: "a" | "d"): void;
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
/** Inclinación de la cámara (grados): los dados se ven sobre el tablero, como el mapa inclinado. */
const INCLINACION = 28;
const ESCALONADO_MS = 140;
/** Caída y rebotes (ms): bajada y tres botes cada vez más cortos. */
const TRAMOS = [520, 300, 170, 90] as const;
/** Instante de cada golpe contra la mesa. */
const GOLPES = TRAMOS.map((_, i) => TRAMOS.slice(0, i + 1).reduce((a, b) => a + b, 0));
const CAIDA_MS = TRAMOS.reduce((a, b) => a + b, 0);
const ALINEAR_EN_MS = 1600;
const ALINEAR_MS = 600;
const DUELO_EN_MS = 2350;
const DUELO_PASO_MS = 520;
const EMBESTIDA_MS = 420;
const ESTALLIDO_MS = 800;
const FRAGMENTOS = 10;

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
  // Puntos oscuros sobre caras claras y claros sobre caras oscuras: siempre se lee el número.
  const lum = (() => {
    const k = new Color(color);
    return k.r * 0.2126 + k.g * 0.7152 + k.b * 0.0722;
  })();
  const claraLaCara = lum > 0.3;
  const t = 128;
  const lienzo = document.createElement("canvas");
  lienzo.width = lienzo.height = t;
  const c = lienzo.getContext("2d");
  if (c) {
    const base = new Color(color);
    const claro = base.clone().lerp(new Color("#ffffff"), 0.1);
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
      c.arc(x * t, y * t, t * 0.1, 0, Math.PI * 2);
      c.fillStyle = claraLaCara ? "#111a26" : "#fff6d6";
      c.fill();
      c.strokeStyle = claraLaCara ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.55)";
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
  /** Golpes contra la mesa ya dados. */
  botes: number;
  grupo: Group;
  cuerpo: Mesh;
  sombra: Mesh;
  /** Posición final en el mundo y retraso de caída. */
  fin: Vector3;
  inicio: Vector3;
  retraso: number;
  objetivo: Quaternion;
  /** Orientación sin giro, para cuando se alinean. */
  recto: Quaternion;
  /** Dónde queda al alinearse (los que no cuentan, retirados). */
  alineado: Vector3;
  fila: number;
  materiales: MeshStandardMaterial[];
  eje: Vector3;
  vueltas: number;
  lado: "a" | "d";
  valor: number;
  resultado: "gana" | "pierde" | "sin-par";
}

/**
 * El renderer (contexto WebGL) se reutiliza entre tiradas de un mismo ataque: crear uno por tirada
 * era lento en el móvil (parpadeo entre tiradas) y gasta contextos, que el navegador limita. Se
 * libera si pasa un rato sin batallas.
 */
let reserva: WebGLRenderer | null = null;
let liberar = 0;
const ESPERA_LIBERAR_MS = 30_000;

function tomarRenderer(): WebGLRenderer {
  window.clearTimeout(liberar);
  const r = reserva ?? new WebGLRenderer({ alpha: true, antialias: true });
  reserva = null;
  return r;
}

function devolverRenderer(r: WebGLRenderer): void {
  r.domElement.remove();
  reserva?.dispose();
  reserva = r;
  window.clearTimeout(liberar);
  liberar = window.setTimeout(() => {
    reserva?.dispose();
    reserva = null;
  }, ESPERA_LIBERAR_MS);
}

/** Reproduce la batalla en un canvas que se añade a `contenedor`. */
export function reproducirBatalla(op: OpcionesBatalla): BatallaEnCurso {
  const { ancho, alto } = op;
  const renderer = tomarRenderer();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(ancho, alto);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.className = "batalla-lienzo";
  op.contenedor.prepend(renderer.domElement);

  const escena = new Scene();
  // 1 unidad del mundo = 1 px en el plano z = 0.
  const zCamara = alto / 2 / Math.tan((FOV * Math.PI) / 360);
  const camara = new PerspectiveCamera(FOV, ancho / alto, 10, zCamara * 3);
  const rad = (INCLINACION * Math.PI) / 180;
  camara.position.set(ancho / 2, alto / 2 - zCamara * Math.sin(rad), zCamara * Math.cos(rad));
  camara.lookAt(ancho / 2, alto / 2, 0);
  camara.updateMatrixWorld();
  // Punto de la vista (px) → punto del plano z = 0 que se ve ahí, en las mismas coordenadas «de
  // pantalla» que usa el resto (x, y hacia abajo): así cada bando cae sobre su territorio.
  const alPlano = (p: Punto2D): Punto2D => {
    const v = new Vector3((p.x / ancho) * 2 - 1, -((p.y / alto) * 2 - 1), 0.5).unproject(camara);
    const dir = v.sub(camara.position);
    const t = -camara.position.z / dir.z;
    return { x: camara.position.x + dir.x * t, y: alto - (camara.position.y + dir.y * t) };
  };
  const lado = acotar(Math.min(ancho, alto) * 0.12, 34, 76);
  const origen = alPlano(op.origen);
  const destino = alPlano(op.destino);
  // Los dados nunca caen fuera de lo que se ve (un territorio en el borde los sacaba de pantalla).
  const dentro = (p: Punto2D) => {
    p.x = acotar(p.x, lado * 1.1, ancho - lado * 1.1);
    p.y = acotar(p.y, lado * 1.6, alto - lado * 1.6);
  };
  dentro(origen);
  dentro(destino);
  const mitad0 = { x: (op.origen.x + op.destino.x) / 2, y: (op.origen.y + op.destino.y) / 2 };
  const camaraX0 = camara.position.x;
  const camaraY0 = camara.position.y;
  const zBase = camara.position.z;
  const mira0 = new Vector3(ancho / 2, alto / 2, 0);
  const planoMitad0 = alPlano(mitad0);
  const acompanar = () => {
    const g = op.seguir?.();
    if (!g) return;
    // La cámara de base mide dónde está ahora el centro del par (la desplazada daría otra cuenta).
    camara.position.set(camaraX0, camaraY0, zBase);
    camara.lookAt(mira0.x, mira0.y, 0);
    camara.updateMatrixWorld();
    const nueva = alPlano({ x: (g.origen.x + g.destino.x) / 2, y: (g.origen.y + g.destino.y) / 2 });
    const dx = nueva.x - planoMitad0.x;
    const dy = nueva.y - planoMitad0.y; // hacia abajo en pantalla
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
    // Mover el contenido (dx, dy) en pantalla = mover la cámara al revés.
    camara.position.set(camaraX0 - dx, camaraY0 + dy, zBase);
    camara.lookAt(mira0.x - dx, mira0.y + dy, 0);
    camara.updateMatrixWorld();
  };
  // Distancia mínima entre los bandos (territorios pegados): se separan a lo largo de su recta.
  {
    const dx = destino.x - origen.x;
    const dy = destino.y - origen.y;
    const dist = Math.hypot(dx, dy) || 1;
    const minimo = acotar(Math.min(ancho, alto) * 0.12, 34, 76) * 3.4;
    if (dist < minimo) {
      const falta = (minimo - dist) / 2;
      const ux = dist > 1 ? dx / dist : 1;
      const uy = dist > 1 ? dy / dist : 0;
      origen.x -= ux * falta;
      origen.y -= uy * falta;
      destino.x += ux * falta;
      destino.y += uy * falta;
    }
  }
  escena.add(new AmbientLight(0xffffff, 0.95));
  const sol = new DirectionalLight(0xffffff, 1.5);
  sol.position.set(ancho * 0.3, alto * 0.9, zCamara * 0.8);
  escena.add(sol);
  const foco = new PointLight(0xffe2b0, 0.35, zCamara * 3);
  foco.position.set(ancho / 2, alto / 2, zCamara * 0.6);
  escena.add(foco);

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
      const propios: MeshStandardMaterial[] = [];
      const caras = VALOR_CARAS.map((v) => {
        const tex = texturaCara(v, color);
        texturas.push(tex);
        const m = new MeshStandardMaterial({
          map: tex,
          roughness: 0.38,
          metalness: 0.15,
          transparent: true,
        });
        materiales.push(m);
        propios.push(m);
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

      // En columna sobre su territorio (los bandos quedan a izquierda y derecha): así los de un bando
      // no caen encima de los del otro.
      const separacion = lado * 1.35;
      const x = ancla.x + (Math.random() - 0.5) * lado * 0.3;
      const y = ancla.y + (i - (valores.length - 1) / 2) * separacion + (Math.random() - 0.5) * 6;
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
        objetivo: giro.multiply(q0.clone()),
        recto: q0,
        alineado: fin.clone(),
        fila: i,
        botes: 0,
        materiales: propios,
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
  crear(a, origen, op.colorAtacante, "a");
  crear(d, destino, op.colorDefensor, "d");

  // Al alinearse: cada pareja en una fila entre los dos territorios, frente a frente.
  const sentido = destino.x >= origen.x ? 1 : -1;
  const medioX = (origen.x + destino.x) / 2;
  const medioY = (origen.y + destino.y) / 2;
  const mitad = Math.max(lado * 1.4, Math.abs(destino.x - origen.x) * 0.3);
  for (const x of dados) {
    const signo = x.lado === "a" ? -sentido : sentido;
    if (x.resultado === "sin-par") {
      // Se retira hacia atrás, a su lado.
      x.alineado.set(x.fin.x + signo * lado * 1.6, x.fin.y, lado / 2);
    } else {
      const fy = medioY + (x.fila - (pares - 1) / 2) * lado * 1.45;
      x.alineado.set(medioX + signo * mitad, alto - fy, lado / 2);
    }
  }

  // Flecha del ganador y fragmentos del perdedor, por pareja.
  const forma = new Shape();
  forma.moveTo(0, -0.09);
  forma.lineTo(0.68, -0.09);
  forma.lineTo(0.68, -0.26);
  forma.lineTo(1, 0);
  forma.lineTo(0.68, 0.26);
  forma.lineTo(0.68, 0.09);
  forma.lineTo(0, 0.09);
  forma.closePath();
  const geometriaFlecha = new ShapeGeometry(forma);
  const geometriaFragmento = new BoxGeometry(lado * 0.26, lado * 0.26, lado * 0.26);
  interface Duelo {
    ganador: Dado;
    perdedor: Dado;
    flecha: Mesh;
    materialFlecha: MeshBasicMaterial;
    fragmentos: { malla: Mesh; v: Vector3; giro: Vector3 }[];
    /** Ya sacudió la vista en su impacto. */
    sacudio: boolean;
    materialFragmento: MeshStandardMaterial;
  }
  const duelos: Duelo[] = [];
  for (let i = 0; i < pares; i++) {
    const da = dados.find((x) => x.lado === "a" && x.fila === i)!;
    const dd = dados.find((x) => x.lado === "d" && x.fila === i)!;
    const ganador = da.resultado === "gana" ? da : dd;
    const perdedor = ganador === da ? dd : da;
    const materialFlecha = new MeshBasicMaterial({
      color: new Color(ganador.lado === "a" ? op.colorAtacante : op.colorDefensor).lerp(
        new Color("#ffffff"),
        0.35,
      ),
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const flecha = new Mesh(geometriaFlecha, materialFlecha);
    escena.add(flecha);
    const materialFragmento = new MeshStandardMaterial({
      color: new Color(perdedor.lado === "a" ? op.colorAtacante : op.colorDefensor),
      roughness: 0.5,
      transparent: true,
    });
    const fragmentos = Array.from({ length: FRAGMENTOS }, () => {
      const malla = new Mesh(geometriaFragmento, materialFragmento);
      malla.visible = false;
      escena.add(malla);
      const ang = Math.random() * Math.PI * 2;
      const vel = lado * (3 + Math.random() * 4);
      return {
        malla,
        v: new Vector3(Math.cos(ang) * vel, Math.sin(ang) * vel, lado * (4 + Math.random() * 4)),
        giro: new Vector3(Math.random() * 12, Math.random() * 12, Math.random() * 12),
      };
    });
    duelos.push({
      ganador,
      perdedor,
      flecha,
      materialFlecha,
      fragmentos,
      materialFragmento,
      sacudio: false,
    });
  }
  const FIN_MS = DUELO_EN_MS + Math.max(0, pares - 1) * DUELO_PASO_MS + EMBESTIDA_MS + ESTALLIDO_MS;

  let terminada = false;
  /** Al saltar no suena todo junto. */
  let callado = false;
  let fotograma = 0;
  const inicioReloj = performance.now();
  const temp = new Quaternion();
  const temp2 = new Quaternion();
  const altura0 = (x: Dado) => x.inicio.z - lado / 2;

  /** Altura sobre la mesa a los `ms` de soltarlo: caída y botes cada vez más bajos. */
  const altura = (x: Dado, ms: number): number => {
    if (ms <= 0) return altura0(x);
    let t = ms;
    const [bajada, ...botes] = TRAMOS;
    if (t < bajada) return altura0(x) * (1 - (t / bajada) ** 2);
    t -= bajada;
    let h = lado * 0.9;
    for (const d of botes) {
      if (t < d) {
        const k = t / d;
        return h * 4 * k * (1 - k);
      }
      t -= d;
      h *= 0.38;
    }
    return 0;
  };

  const pintar = (t: number) => {
    acompanar();
    const quieto = op.sinMovimiento;
    const al = quieto ? 1 : facil(acotar((t - ALINEAR_EN_MS) / ALINEAR_MS, 0, 1));
    for (const x of dados) {
      const ms = quieto ? CAIDA_MS : t - x.retraso;
      x.grupo.visible = quieto || ms >= 0;
      const e = facil(acotar(ms / CAIDA_MS, 0, 1));
      const z = lado / 2 + altura(x, ms);
      while (!quieto && !callado && x.botes < 3 && ms >= (GOLPES[x.botes] ?? Infinity)) {
        x.botes++;
        op.alBote?.(x.botes);
      }
      const cx = x.inicio.x + (x.fin.x - x.inicio.x) * e;
      const cy = x.inicio.y + (x.fin.y - x.inicio.y) * e;
      x.grupo.position.set(cx + (x.alineado.x - cx) * al, cy + (x.alineado.y - cy) * al, z);
      // Rueda mientras cae y se va frenando; al alinearse, se endereza.
      const g = 1 - facil(acotar(ms / (CAIDA_MS * 0.9), 0, 1));
      temp.setFromAxisAngle(x.eje, g * x.vueltas * Math.PI * 2);
      temp2.copy(x.objetivo).slerp(x.recto, al);
      x.cuerpo.quaternion.copy(temp2).multiply(temp);
      x.cuerpo.scale.setScalar(1);
      const opacidad = x.resultado === "sin-par" ? 1 - 0.65 * al : 1;
      for (const m of x.materiales) {
        m.opacity = opacidad;
        m.emissive.set(0x000000);
        m.emissiveIntensity = 0;
      }
      x.sombra.position.set(0, 0, -(x.grupo.position.z - 1));
      const alto01 = acotar((x.grupo.position.z - lado / 2) / (lado * 3), 0, 1);
      x.sombra.scale.setScalar(1 - alto01 * 0.4);
      (x.sombra.material as MeshBasicMaterial).opacity = 0.35 * opacidad;
    }

    duelos.forEach((d, i) => {
      const t0 = DUELO_EN_MS + i * DUELO_PASO_MS;
      const q = quieto ? 1 : acotar((t - t0) / EMBESTIDA_MS, 0, 1);
      const pg = d.ganador.grupo.position;
      const pp = d.perdedor.alineado;
      const dx = pp.x - pg.x;
      const dy = pp.y - pg.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ux = dx / dist;
      const uy = dy / dist;
      // Embestida: el ganador avanza hacia el perdedor y vuelve.
      const avance = Math.sin(q * Math.PI) * Math.max(0, dist - lado * 1.1) * 0.75;
      pg.x += ux * avance;
      pg.y += uy * avance;
      if (q > 0) {
        for (const m of d.ganador.materiales) {
          m.emissive.set(0xffd25a);
          m.emissiveIntensity = 0.12 * Math.min(1, q * 2);
        }
      }
      // Flecha del ganador al perdedor: aparece con la embestida y se desvanece.
      const largo = Math.max(lado * 0.8, dist - lado * 1.2);
      d.flecha.position.set(
        d.ganador.alineado.x + ux * lado * 0.6,
        d.ganador.alineado.y + uy * lado * 0.6,
        lado * 1.25,
      );
      d.flecha.rotation.z = Math.atan2(uy, ux);
      d.flecha.scale.set(largo, lado * 1.1, 1);
      const tras = quieto ? 0 : acotar((t - t0 - EMBESTIDA_MS) / ESTALLIDO_MS, 0, 1);
      d.materialFlecha.opacity = quieto ? 0.85 : Math.min(1, q * 2.5) * (1 - tras) * 0.85;
      // El perdedor estalla en el impacto (mitad de la embestida).
      const roto = quieto || q >= 0.5;
      d.perdedor.grupo.visible = d.perdedor.grupo.visible && !roto;
      if (roto && !quieto && !d.sacudio) {
        d.sacudio = true;
        sacudir();
        if (!callado) op.alBaja?.(d.perdedor.lado);
      }
      const s = quieto ? 1 : acotar((t - t0 - EMBESTIDA_MS / 2) / ESTALLIDO_MS, 0, 1);
      const seg = (s * ESTALLIDO_MS) / 1000;
      d.materialFragmento.opacity = 1 - s;
      for (const f of d.fragmentos) {
        f.malla.visible = roto && !quieto && s < 1;
        const zf = Math.max(lado * 0.13, lado / 2 + f.v.z * seg - lado * 18 * seg * seg);
        f.malla.position.set(pp.x + f.v.x * seg, pp.y + f.v.y * seg, zf);
        f.malla.rotation.set(f.giro.x * seg, f.giro.y * seg, f.giro.z * seg);
      }
    });
    renderer.render(escena, camara);
  };

  // Sacudida corta del lienzo en cada impacto (solo transform: barata, en el compositor).
  const sacudir = () => {
    renderer.domElement.animate?.(
      [
        { transform: "translate(0, 0)" },
        { transform: "translate(-5px, 3px)" },
        { transform: "translate(4px, -3px)" },
        { transform: "translate(-2px, 1px)" },
        { transform: "translate(0, 0)" },
      ],
      { duration: 220, easing: "ease-out" },
    );
  };

  const terminar = () => {
    if (terminada) return;
    terminada = true;
    cancelAnimationFrame(fotograma);
    op.alTerminar();
  };

  const bucle = () => {
    const t = (performance.now() - inicioReloj) * ritmo();
    pintar(t);
    if (t >= (op.sinMovimiento ? 1100 : FIN_MS)) terminar();
    else fotograma = requestAnimationFrame(bucle);
  };
  bucle();

  return {
    saltar() {
      if (terminada) return;
      callado = true;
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
      geometriaFlecha.dispose();
      geometriaFragmento.dispose();
      for (const d of duelos) {
        d.materialFlecha.dispose();
        d.materialFragmento.dispose();
      }
      devolverRenderer(renderer);
    },
  };
}
