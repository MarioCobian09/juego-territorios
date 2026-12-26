// Lo construido se dibuja una sola vez por pareja de colores y se guarda como imagen con su sombra:
// en el mapa no hay 3D en marcha mientras no pasa nada.
import {
  Group,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from "three";
import { marcoDe, type Estampa, type Miniatura } from "../base3d";
import { aeropuerto, arsenal, capital, fabrica, fortaleza, placa, puerto, radar } from "./modelos";
import { colorReal, crearLuces, crearTaller, mirarMapa, type Taller } from "./taller";

/** Cuánto está girado todo lo construido sobre el mapa: de esquina, se ven dos paredes. */
export const GIRO_BASE = 0.42;
type Modelo = (t: Taller, en: Group, dueno: string) => void;
/** Los que ocupan más, algo más pequeños: caben en el mismo marco con su sombra. */
const reducido =
  (modelo: Modelo, k: number): Modelo =>
  (t, en, dueno) => {
    const g = new Group();
    modelo(t, g, dueno);
    g.scale.setScalar(k);
    en.add(g);
  };
/** Los lugares especiales (ADR-0049), por lo que se pide dibujar. */
const LUGARES: Partial<Record<Estampa, Modelo>> = {
  arsenal,
  "arsenal-vacio": (t, en, dueno) => arsenal(t, en, dueno, false),
  puerto,
  fortaleza: reducido(fortaleza, 0.86),
  fabrica: reducido(fabrica, 0.86),
  aeropuerto: reducido(aeropuerto, 0.88),
  radar: reducido(radar, 0.94),
};
/** Las figuras miran al sureste: se les ve la cara. */
const GIRO_FIGURA = -0.62;
const MINIATURAS: readonly string[] = ["lacayo", "arquero", "caballeria", "asedio"];
/** Lo que espera el pintor, sin trabajo, antes de soltar la memoria de la gráfica (ms). */
const DESCANSO = 4000;

let pintor: WebGLRenderer | null = null;
let descanso = 0;

/** El mismo pintor para todas: crear uno por imagen es lento y el navegador permite pocos a la vez. */
function tomarPintor(): WebGLRenderer {
  window.clearTimeout(descanso);
  descanso = window.setTimeout(() => {
    pintor?.dispose();
    pintor?.forceContextLoss();
    pintor = null;
  }, DESCANSO);
  if (!pintor) {
    pintor = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    pintor.setClearColor(0x000000, 0);
    pintor.shadowMap.enabled = true;
  }
  return pintor;
}

/** Pone el modelo en `base`, ya girado. Devuelve si va en el agua. */
async function modelar(
  tipo: Estampa,
  taller: Taller,
  base: Group,
  fundador: string,
  dueno: string,
): Promise<boolean> {
  if (tipo === "placa") {
    placa(taller, base);
    return false;
  }
  base.rotation.y = GIRO_BASE;
  const lugar = LUGARES[tipo];
  if (tipo === "capital") capital(taller, base, fundador, dueno);
  else if (lugar) lugar(taller, base, dueno);
  else {
    const m = await import("./medieval");
    const [, clase, nombre = ""] = /^(ciudad|castillo)-(.*)$/.exec(tipo) ?? [];
    if (clase) {
      m.ciudad(taller, base, m.esMonumento(nombre) ? nombre : null, dueno, clase === "castillo");
      base.rotation.y = m.GIRO_CIUDAD;
    } else if (/^(abetos|robles|palmeras)-/.test(tipo)) {
      const [especie = "", cual = "0"] = tipo.split("-");
      m.bosque(taller, base, especie, Number(cual));
      base.rotation.y = 0;
    } else if (MINIATURAS.includes(tipo)) {
      const figura = m.miniatura(taller, tipo as Miniatura, dueno);
      figura.rotation.y = GIRO_FIGURA;
      base.rotation.y = 0;
      base.scale.z = m.APLASTADA;
      base.add(figura);
    } else {
      base.add(tipo === "nao" ? m.nao(taller, dueno) : m.serpiente(taller));
      base.rotation.y = -0.2;
      return true;
    }
  }
  return false;
}

export async function estampar(
  tipo: Estampa,
  fundadorCss: string,
  duenoCss: string,
): Promise<string> {
  const { lado, suelo: centro, puntos } = marcoDe(tipo);
  const escena = new Scene();
  const taller = crearTaller();
  const base = new Group();
  escena.add(base);
  const real = (css: string) => (css === "" ? "" : colorReal(css));
  const mar = await modelar(tipo, taller, base, real(fundadorCss), real(duenoCss));

  // El suelo solo recoge la sombra: debajo se ve el terreno del mapa.
  const forma = taller.guardar(new PlaneGeometry(200, 200));
  forma.rotateX(-Math.PI / 2);
  const suelo = new Mesh(forma, taller.guardar(new ShadowMaterial({ opacity: mar ? 0.26 : 0.42 })));
  suelo.receiveShadow = true;
  escena.add(suelo);
  if (mar) {
    // El agua tapa lo que queda por debajo.
    const agua = new Mesh(forma, taller.guardar(new MeshBasicMaterial({ colorWrite: false })));
    agua.position.y = -0.05;
    agua.renderOrder = -1;
    escena.add(agua);
  }
  const luces = crearLuces(lado * 0.62, 2048);
  escena.add(luces.cielo, luces.sol, luces.sol.target);

  const camara = new OrthographicCamera();
  const { x, y } = centro;
  mirarMapa(camara, { x0: -x, x1: lado - x, y0: -y, y1: lado - y });
  escena.traverse((o) => (o.frustumCulled = false));
  const p = tomarPintor();
  p.setSize(puntos, puntos, false);
  p.render(escena, camara);
  const imagen = await new Promise<Blob | null>((r) => p.domElement.toBlob(r, "image/png"));
  taller.liberar();
  luces.sol.shadow.dispose();
  if (!imagen) throw new Error("sin imagen");
  return comoDatos(imagen);
}

/** La política de seguridad de la página solo admite imágenes propias y `data:`, no `blob:`. */
const comoDatos = (imagen: Blob): Promise<string> =>
  new Promise((bien, mal) => {
    const lector = new FileReader();
    lector.onload = () => bien(String(lector.result));
    lector.onerror = () => mal(lector.error ?? new Error("sin leer"));
    lector.readAsDataURL(imagen);
  });
