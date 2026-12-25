// Fuego, humo, polvo y espuma: bolas abultadas de dibujo, con volumen, luz del sol y contorno negro.
// Pasan de blanco ardiente a humo según su `calor` y desaparecen encogiéndose, no transparentándose:
// así no hay que ordenarlas y todo se pinta de una vez.
import {
  BackSide,
  Color,
  DynamicDrawUsage,
  Group,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  ShaderMaterial,
  Vector3,
} from "three";
import { ALZADO, SOL } from "./taller";

export interface Bola {
  x: number;
  /** Altura sobre el suelo. */
  y: number;
  z: number;
  radio: number;
  /** 1 recién ardiendo, 0 solo humo. */
  calor?: number;
  /** 0 entera, 1 encogida hasta desaparecer. */
  gasto?: number;
  /** Claridad del humo: 0 hollín, 1 vapor blanco. */
  tono?: number;
  semilla?: number;
  /** Aplastada contra el suelo (espuma, polvo). */
  chata?: number;
}

const VERTICE = /* glsl */ `
  attribute vec3 aDatos; // calor, semilla, tono
  uniform float uBorde;
  uniform float uEmpuje;
  varying vec3 vD;
  varying vec3 vN;
  varying vec3 vP;
  void main() {
    vD = aDatos;
    float s = aDatos.y;
    vec3 p = position;
    float b = sin(p.x * 3.7 + s * 7.0) * sin(p.y * 4.1 + s * 3.0) * sin(p.z * 3.9 + s * 5.0);
    float c = sin(p.x * 8.0 + s) * sin(p.y * 7.0 + s * 2.0) * sin(p.z * 8.5 - s);
    vP = p;
    p *= 1.0 + 0.15 * b + 0.05 * c;
    vec3 escala = vec3(length(instanceMatrix[0]), length(instanceMatrix[1]), length(instanceMatrix[2]));
    p += normal * uBorde / max(escala, vec3(0.001));
    vN = normalize(normal * (1.0 + 0.25 * b) / max(escala, vec3(0.001)));
    gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
    // El contorno queda detrás de las bolas vecinas (nunca bajo el suelo): solo se ve el de la nube.
    if (uBorde > 0.0) {
      vec4 suelo = projectionMatrix * viewMatrix * vec4(0.0, 0.2, 0.0, 1.0);
      float tope = uEmpuje > 1.0 ? 1e6 : suelo.z;
      gl_Position.z = max(gl_Position.z, min(gl_Position.z + uEmpuje * escala.x, tope));
    }
  }`;

const FRAGMENTO = /* glsl */ `
  uniform vec3 uSol;
  uniform vec3 uVista;
  uniform float uBorde;
  uniform float uFirme;
  uniform vec3 uTinte;
  varying vec3 vD;
  varying vec3 vN;
  varying vec3 vP;
  void main() {
    float s = vD.y * 9.0;
    float grano = 0.5 + 0.3 * sin(vP.x * 4.6 + s) * sin(vP.y * 5.2 + s * 1.7) * sin(vP.z * 4.9 - s)
                + 0.2 * sin(vP.x * 11.0 - s) * sin(vP.y * 9.0 + s) * sin(vP.z * 10.0 + s * 0.6);
    if (uBorde > 0.0) { gl_FragColor = vec4(0.082, 0.098, 0.11, 1.0); return; }
    vec3 n = normalize(vN);
    float luz = dot(n, uSol);
    float sol = 0.5 * smoothstep(-0.45, 0.25, luz) + 0.5 * smoothstep(0.1, 0.8, luz);
    vec3 oscuro = mix(vec3(0.13, 0.12, 0.13), vec3(0.66, 0.73, 0.78), vD.z);
    vec3 claro = mix(vec3(0.40, 0.39, 0.41), vec3(1.0, 1.0, 1.0), vD.z);
    vec3 humo = mix(oscuro, claro, sol) * uTinte;
    // Arde más por el centro de lo que se ve y menos por los bordes.
    float t = vD.x * 1.25 + 0.62 * (dot(n, uVista) - 0.8) + 0.25 * (grano - 0.5);
    vec3 fuego = vec3(0.72, 0.16, 0.08);
    fuego = mix(fuego, vec3(0.93, 0.30, 0.09), smoothstep(0.22, 0.30, t));
    fuego = mix(fuego, vec3(1.0, 0.56, 0.12), smoothstep(0.44, 0.52, t));
    fuego = mix(fuego, vec3(1.0, 0.82, 0.32), smoothstep(0.66, 0.74, t));
    fuego = mix(fuego, vec3(1.0, 0.97, 0.84), smoothstep(0.90, 0.98, t));
    vec3 color = mix(humo, fuego, smoothstep(0.04, 0.12, vD.x));
    gl_FragColor = vec4(color, uFirme);
  }`;

const REDONDA = 0.78;
/** El color del polvo que levantan los pies, las ruedas y las piedras. */
export const TIERRA = "#f2d6a2";

export interface Nube {
  objeto: Group;
  /** Las bolas de este cuadro (las que sobran de `max` no se pintan). */
  pintar(bolas: readonly Bola[]): void;
  /** Hacia dónde está quien mira: cambia si el tablero gira. */
  mirar(giro: number): void;
  liberar(): void;
}

/**
 * `borde`: grosor del contorno; sin él es polvo, y se transparenta un poco. `perspectiva`: para una
 * cámara que no es la del mapa. `tinte`: el humo es gris; el polvo del camino, `TIERRA`.
 */
export function crearNube(
  max: number,
  borde = 1,
  { perspectiva = false, tinte = "#ffffff" }: { perspectiva?: boolean; tinte?: string } = {},
): Nube {
  const forma = new IcosahedronGeometry(1, 4);
  const datos = new InstancedBufferAttribute(new Float32Array(max * 3), 3);
  datos.setUsage(DynamicDrawUsage);
  forma.setAttribute("aDatos", datos);
  const vista = new Vector3(0, 1, ALZADO).normalize();
  const material = (grosor: number) =>
    new ShaderMaterial({
      vertexShader: VERTICE,
      fragmentShader: FRAGMENTO,
      uniforms: {
        uSol: { value: SOL },
        uVista: { value: vista },
        uBorde: { value: grosor },
        uTinte: { value: new Color(tinte).convertLinearToSRGB() },
        uEmpuje: { value: perspectiva ? 2.4 : 0.0045 },
        uFirme: { value: borde > 0 ? 1 : 0.62 },
      },
      transparent: borde <= 0,
      ...(grosor > 0 ? { side: BackSide } : {}),
    });
  const cuerpo = new InstancedMesh(forma, material(0), max);
  cuerpo.castShadow = true;
  const mallas = [cuerpo];
  if (borde > 0) {
    const contorno = new InstancedMesh(forma, material(borde), max);
    contorno.instanceMatrix = cuerpo.instanceMatrix;
    mallas.push(contorno);
  }
  cuerpo.instanceMatrix.setUsage(DynamicDrawUsage);
  const objeto = new Group();
  for (const m of mallas) {
    m.frustumCulled = false;
    m.count = 0;
    objeto.add(m);
  }
  const m4 = new Matrix4();
  // Lo alto se suma al ancho en la pantalla: aplastadas así, las bolas se ven redondas.
  const forma3 = new Vector3(1, REDONDA, REDONDA);
  return {
    objeto,
    pintar(bolas) {
      let n = 0;
      for (const b of bolas) {
        if (n >= max || b.radio <= 0.05 || (b.gasto ?? 0) >= 1) continue;
        const radio = b.radio * (1 - (b.gasto ?? 0)) ** 0.7;
        const alto = b.chata ?? forma3.y;
        const ancho = b.chata ? 1 : forma3.x;
        m4.makeScale(radio * ancho, radio * alto, radio * (b.chata ? 1 : forma3.z));
        m4.setPosition(b.x, b.y, b.z);
        cuerpo.setMatrixAt(n, m4);
        datos.setXYZ(n, b.calor ?? 0, b.semilla ?? 0, b.tono ?? 0.6);
        n++;
      }
      for (const m of mallas) m.count = n;
      cuerpo.instanceMatrix.needsUpdate = true;
      datos.needsUpdate = true;
    },
    mirar(giro) {
      const g = (giro * Math.PI) / 180;
      vista.set(-Math.sin(g) * ALZADO, 1, Math.cos(g) * ALZADO).normalize();
      const menos = 1 - REDONDA;
      forma3.set(1 - menos * Math.abs(Math.sin(g)), REDONDA, 1 - menos * Math.abs(Math.cos(g)));
    },
    liberar() {
      forma.dispose();
      for (const m of mallas) {
        (m.material as ShaderMaterial).dispose();
        m.dispose();
      }
    },
  };
}
