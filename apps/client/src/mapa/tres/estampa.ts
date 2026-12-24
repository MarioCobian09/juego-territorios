// Lo construido se dibuja una sola vez por pareja de colores y se guarda como imagen con su sombra:
// en el mapa no hay 3D en marcha mientras no pasa nada.
import {
  Group,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  WebGLRenderer,
} from "three";
import { LADO_BASE, SUELO_BASE, SUELO_PLACA, type Estampa } from "../base3d";
import { arsenal, capital, placa, puerto } from "./modelos";
import { colorReal, crearLuces, crearTaller, mirarMapa } from "./taller";

const PIXELES = 448;

export function estampar(tipo: Estampa, fundadorCss: string, duenoCss: string): string {
  const [fundador, dueno] = [colorReal(fundadorCss), colorReal(duenoCss)];
  const pintor = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  pintor.setSize(PIXELES, PIXELES, false);
  pintor.shadowMap.enabled = true;

  const escena = new Scene();
  const taller = crearTaller();
  const base = new Group();
  escena.add(base);
  if (tipo === "placa") placa(taller, base);
  else {
    base.rotation.y = GIRO_BASE; // de esquina: se ven dos paredes de cada edificio
    if (tipo === "capital") capital(taller, base, fundador, dueno);
    else if (tipo === "arsenal") arsenal(taller, base, dueno);
    else puerto(taller, base, dueno);
  }

  // El suelo solo recoge la sombra: debajo se ve el terreno del mapa.
  const forma = taller.guardar(new PlaneGeometry(200, 200));
  forma.rotateX(-Math.PI / 2);
  const suelo = new Mesh(forma, taller.guardar(new ShadowMaterial({ opacity: 0.42 })));
  suelo.receiveShadow = true;
  escena.add(suelo);
  const luces = crearLuces(40, 2048);
  escena.add(luces.cielo, luces.sol, luces.sol.target);

  const camara = new OrthographicCamera();
  const { x, y } = tipo === "placa" ? SUELO_PLACA : SUELO_BASE;
  mirarMapa(camara, { x0: -x, x1: LADO_BASE - x, y0: -y, y1: LADO_BASE - y });
  escena.traverse((o) => (o.frustumCulled = false));
  pintor.render(escena, camara);
  const url = pintor.domElement.toDataURL("image/png");
  taller.liberar();
  luces.sol.shadow.dispose();
  pintor.dispose();
  pintor.forceContextLoss();
  return url;
}

/** Cuánto está girado todo lo construido sobre el mapa. */
export const GIRO_BASE = 0.42;
