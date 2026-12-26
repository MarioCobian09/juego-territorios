// Lo que pasa en 3D sobre el mapa (ADR-0046): el misil y su explosión, la bomba que se recibe, el
// barco del puerto y la placa que cae o se rompe. Cada acto sabe pintarse en un instante dado; el
// teatro (teatro.ts) les pone la cámara, la luz y el reloj.
import {
  BufferAttribute,
  BufferGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Quaternion,
  ConeGeometry,
  ShapeGeometry,
  Vector3,
  CubicBezierCurve3,
  type Object3D,
} from "three";
import {
  barco as modeloBarco,
  cubierta,
  misil as modeloMisil,
  pedazosPlaca,
  placa,
} from "./modelos";
import { crearNube, type Bola, type Nube } from "./nube";
import { GOLPE_PLACA } from "../base3d";
import { ALZADO, SOL, colorReal, crearTaller } from "./taller";

type Punto = readonly [number, number];

/** Trozo de mapa (en el papel: con lo alto ya desplazado hacia el norte). */
export interface Zona {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface Acto {
  objeto: Object3D;
  nubes: readonly Nube[];
  /** Pinta el instante `ms` desde que empezó; `false`: ya terminó. */
  paso(ms: number): boolean;
  /** Qué trozo de mapa hay que ver ahora. */
  zona(): Zona;
  /** Dónde da el sol: punto y medio lado de lo que hace sombra. */
  foco(): { x: number; alto: number; z: number; lado: number; /** 0 a 1. */ sombra?: number };
  /** Casi quieto: basta con pintarlo a pocos cuadros por segundo. */
  calma?(): boolean;
  liberar(): void;
}

const tramo = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const suave = (t: number) => t * t * (3 - 2 * t);
const frena = (t: number) => 1 - (1 - t) ** 3;
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;
/** Azar repetible: el mismo número para el mismo índice. */
const azar = (i: number, j = 0) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const alrededor = (x: number, z: number, r: number, alto: number): Zona => ({
  x0: x - r,
  x1: x + r,
  y0: z - r - alto * ALZADO,
  y1: z + r,
});
export const unir = (a: Zona, b: Zona): Zona => ({
  x0: Math.min(a.x0, b.x0),
  y0: Math.min(a.y0, b.y0),
  x1: Math.max(a.x1, b.x1),
  y1: Math.max(a.y1, b.y1),
});
/** Algo de radio `r` en el aire y la sombra que echa en el suelo. */
/** Si el viaje cruza el borde del mapa (de ancho `vuelta`), sale por un lado y entra por el otro. */
export const alBorde =
  (vuelta: number) =>
  (x: number): number =>
    vuelta > 0 ? ((x % vuelta) + vuelta) % vuelta : x;
/** Lo que hay que ver de ese viaje: el mapa de lado a lado. */
export const deLadoALado = (z: Zona, vuelta: number): Zona =>
  vuelta > 0 ? { ...z, x0: 0, x1: vuelta } : z;

export const conSombra = (x: number, alto: number, z: number, r: number): Zona =>
  unir(
    { x0: x - r, x1: x + r, y0: z - alto * ALZADO - r, y1: z - alto * ALZADO + r },
    alrededor(x - (alto * SOL.x) / SOL.y, z - (alto * SOL.z) / SOL.y, r, 0),
  );
const ARRIBA = new Vector3(0, 1, 0);

/** La llama del motor, bajo la cola del misil. */
function llama(): { objeto: Group; avivar(ms: number, fuerza: number): void; liberar(): void } {
  const objeto = new Group();
  const conos = (
    [
      ["#ff8a1e", 3.3, 17],
      ["#ffe28a", 1.9, 10],
    ] as const
  ).map(([color, r, alto]) => {
    const forma = new ConeGeometry(r, alto, 10);
    forma.rotateX(Math.PI);
    forma.translate(0, -alto / 2, 0);
    const c = new Mesh(forma, new MeshBasicMaterial({ color }));
    objeto.add(c);
    return c;
  });
  return {
    objeto,
    avivar(ms, fuerza) {
      conos.forEach((c, i) => {
        const f = fuerza * (0.85 + 0.25 * Math.sin(ms / 17 + i * 2) + 0.12 * Math.sin(ms / 7));
        c.visible = f > 0.02;
        c.scale.set(0.8 + 0.2 * f, Math.max(0.01, f), 0.8 + 0.2 * f);
      });
    },
    liberar() {
      for (const c of conos) {
        c.geometry.dispose();
        c.material.dispose();
      }
    },
  };
}

/** Bola de fuego que se vuelve humo, polvo a ras de suelo y cascotes que saltan. `t` de 0 a 1. */
function crearExplosion(k: number) {
  const objeto = new Group();
  const CASCOTES = 16;
  const forma = new DodecahedronGeometry(1, 0);
  const material = new MeshLambertMaterial({ color: "#4a3a32", flatShading: true });
  const trozos = new InstancedMesh(forma, material, CASCOTES);
  trozos.castShadow = true;
  trozos.frustumCulled = false;
  objeto.add(trozos);
  const m4 = new Matrix4();
  const giro = new Quaternion();
  const eje = new Vector3();
  const tam = new Vector3();
  const lugar = new Vector3();
  return {
    objeto,
    /** Añade a `bolas` lo que se ve en `t` alrededor de (0, 0, 0). */
    paso(t: number, bolas: Bola[], polvo: Bola[]) {
      // Destello: una bola blanca que se abre y desaparece.
      if (t < 0.09)
        bolas.push({ x: 0, y: 6 * k, z: 0, radio: k * mezcla(12, 34, t / 0.09), calor: 1.6 });
      // La llamarada: sale en todas direcciones, sube y se enfría.
      for (let i = 0; i < 18; i++) {
        const nace = 0.012 * (i % 5);
        const v = tramo(nace, 0.62 + 0.2 * azar(i, 1), t);
        if (v <= 0 || v >= 1) continue;
        const a = (i / 18) * Math.PI * 2 * 2.4 + azar(i, 2);
        const abierto = (i < 6 ? 10 : 25) * (0.75 + 0.5 * azar(i, 3));
        const sale = frena(tramo(0, 0.45, v));
        bolas.push({
          x: k * Math.cos(a) * abierto * sale,
          y: k * ((i < 6 ? 16 : 7) * sale + 46 * v ** 1.4 * (0.6 + 0.6 * azar(i, 4))),
          z: k * Math.sin(a) * abierto * sale * 0.9,
          radio:
            k *
            (i < 6 ? 19 : 13) *
            (0.8 + 0.4 * azar(i, 5)) *
            (0.25 + 0.75 * sale) *
            (1 - 0.35 * v),
          calor: Math.max(0, 1.1 - 2.3 * v - 0.1 * azar(i, 6)),
          gasto: tramo(0.5, 1, v),
          tono: 0.12 + 0.3 * azar(i, 7),
          semilla: azar(i, 8),
        });
      }
      // El penacho que sube después.
      for (let i = 0; i < 9; i++) {
        const v = tramo(0.1 + i * 0.03, 0.75 + i * 0.028, t);
        if (v <= 0 || v >= 1) continue;
        bolas.push({
          x: k * (14 * (azar(i, 11) - 0.5) + 22 * v * v),
          y: k * (10 + 88 * frena(v) * (0.55 + 0.5 * azar(i, 12))),
          z: k * 14 * (azar(i, 13) - 0.5),
          radio: k * (8 + 9 * v) * (0.8 + 0.4 * azar(i, 14)),
          calor: Math.max(0, 0.5 - 2 * v),
          gasto: tramo(0.45, 1, v),
          tono: 0.25 + 0.3 * azar(i, 15),
          semilla: azar(i, 16),
        });
      }
      // El polvo que corre por el suelo.
      for (let i = 0; i < 46; i++) {
        const v = tramo(0.02, 0.42 + 0.2 * azar(i, 21), t);
        if (v <= 0 || v >= 1) continue;
        const a = (i / 46) * Math.PI * 2 + 0.2 * azar(i, 22);
        const r = mezcla(14, 44 + 26 * azar(i, 23), frena(v));
        polvo.push({
          x: k * Math.cos(a) * r,
          y: k * 2.5,
          z: k * Math.sin(a) * r,
          radio: k * (4 + 6 * frena(v)) * (0.6 + 0.6 * azar(i, 24)),
          gasto: tramo(0.2, 1, v),
          tono: 0.85,
          semilla: azar(i, 25),
        });
      }
      // Los cascotes: suben, caen, se quedan un momento y se hunden.
      const s = t * 1.9;
      for (let i = 0; i < CASCOTES; i++) {
        const a = (i / CASCOTES) * Math.PI * 2 + azar(i, 31);
        const vy = 105 + 80 * azar(i, 32);
        const g = 330;
        const cae = (2 * vy) / g;
        const u = Math.min(s, cae);
        const lejos = (46 + 50 * azar(i, 33)) * (u / cae);
        lugar.set(
          k * Math.cos(a) * lejos,
          k * Math.max(1.2, vy * u - (g * u * u) / 2),
          k * Math.sin(a) * lejos,
        );
        eje.set(azar(i, 34) - 0.5, azar(i, 35) - 0.5, azar(i, 36) - 0.5).normalize();
        giro.setFromAxisAngle(eje, u * (9 + 8 * azar(i, 37)));
        const r = k * (2 + 2.4 * azar(i, 38)) * (1 - tramo(0.82, 1, t));
        trozos.setMatrixAt(i, m4.compose(lugar, giro, tam.setScalar(t <= 0 ? 0 : r)));
      }
      trozos.instanceMatrix.needsUpdate = true;
    },
    liberar() {
      forma.dispose();
      material.dispose();
      trozos.dispose();
    },
  };
}

export interface DatosMisil {
  /** De dónde sale (la plataforma) y a qué escala está allí. */
  a: Punto;
  ka: number;
  b: Punto;
  /** Escala de los efectos. */
  k: number;
  color: string;
  vueloMs: number;
  explosionMs: number;
  /** Ancho del mapa si el vuelo cruza su borde (`a` va entonces fuera de él); si no, 0. */
  vuelta: number;
}

/** Despega en vertical, sube hacia quien mira, da la vuelta y cae en picado. */
export function actoMisil(d: DatosMisil): Acto {
  const { k, vueloMs, explosionMs } = d;
  const taller = crearTaller();
  const objeto = new Group();
  const cohete = new Group();
  const cuerpo = modeloMisil(taller, colorReal(d.color));
  const fuego = llama();
  cohete.add(cuerpo, fuego.objeto);
  objeto.add(cohete);
  const nube = crearNube(190, 0.9 * k);
  const polvo = crearNube(46, 0);
  const explosion = crearExplosion(k);
  explosion.objeto.position.set(d.b[0], 0, d.b[1]);
  polvo.objeto.position.copy(explosion.objeto.position);
  objeto.add(nube.objeto, polvo.objeto, explosion.objeto);

  const largo = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]);
  const cima = Math.min(210 * k, Math.max(80 * k, largo * 0.42));
  const inicio = new Vector3(d.a[0], 3 * d.ka, d.a[1]);
  const fin = new Vector3(d.b[0], 0, d.b[1]);
  const vuelo = new CubicBezierCurve3(
    inicio,
    inicio.clone().setY(cima * 1.33),
    fin.clone().setY(cima * 1.33),
    fin,
  );
  /** Sale despacio y cae acelerando. */
  const avance = (t: number) => 0.35 * t * t + 0.65 * t ** 1.7;
  const p = new Vector3();
  const rumbo = new Vector3();
  const vuelta = new Quaternion();
  const HUMOS = 84;
  let cayo = false;

  const total = vueloMs + explosionMs;
  const dentro = alBorde(d.vuelta);
  const camino = unir(
    unir(alrededor(...d.a, 40 * k, 0), alrededor(...d.b, 95 * k, 120 * k)),
    unir(
      alrededor((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2, largo / 2 + 25 * k, cima + 25 * k),
      conSombra((d.a[0] + d.b[0]) / 2, cima, (d.a[1] + d.b[1]) / 2, 40 * k),
    ),
  );
  const caja = deLadoALado(camino, d.vuelta);
  return {
    objeto,
    nubes: [nube],
    zona: () => caja,
    foco: () =>
      cayo
        ? { x: d.b[0], alto: 0, z: d.b[1], lado: 115 * k }
        : { x: dentro(p.x), alto: p.y, z: p.z, lado: 34 * k, sombra: 1 - (0.45 * p.y) / cima },
    paso(ms) {
      const bolas: Bola[] = [];
      const t = ms / vueloMs;
      cayo = t >= 1;
      cohete.visible = !cayo;
      if (!cayo) {
        const u = avance(t);
        vuelo.getPoint(u, p);
        vuelo.getTangent(Math.min(0.995, Math.max(0.005, u)), rumbo);
        cohete.position.set(dentro(p.x), p.y, p.z);
        cohete.quaternion.setFromUnitVectors(ARRIBA, rumbo);
        cohete.quaternion.multiply(vuelta.setFromAxisAngle(ARRIBA, ms / 260));
        // Más alto, más cerca de quien mira.
        const crece = suave(tramo(0, 0.35, t));
        cohete.scale.setScalar(mezcla(d.ka, k * 1.1, crece) * (1 + (0.45 * p.y) / cima));
        fuego.avivar(ms, suave(tramo(0, 0.12, t)));
      }
      // La estela: cada bocanada se queda donde salió, crece y se deshace.
      for (let i = 0; i < HUMOS; i++) {
        const nace = ((i + 0.5) / HUMOS) ** 0.75;
        const v = tramo(nace, nace + 0.34 + 0.16 * azar(i, 6), t);
        if (t < nace || v >= 1) continue;
        vuelo.getPoint(avance(nace), lugarHumo);
        bolas.push({
          x: dentro(lugarHumo.x + k * (azar(i, 1) - 0.5) * 5 * v),
          y: Math.max(k * 2, lugarHumo.y),
          z: lugarHumo.z + k * (azar(i, 2) - 0.5) * 5 * v,
          radio: k * mezcla(2.6, 7, frena(v)) * (0.65 + 0.6 * azar(i, 3)),
          calor: Math.max(0, 0.6 - 7 * v),
          gasto: tramo(0.25, 1, v),
          tono: 0.95,
          semilla: azar(i, 4),
        });
      }
      // El humo del despegue corre por la plataforma.
      for (let i = 0; i < 24; i++) {
        const v = tramo(0.02 + 0.005 * i, 0.45 + 0.012 * i, t);
        if (v <= 0 || v >= 1) continue;
        const a = i * 2.4;
        const r = d.ka * mezcla(6, 18 + 14 * azar(i, 7), frena(v));
        bolas.push({
          x: dentro(d.a[0] + Math.cos(a) * r),
          y: 3 * d.ka,
          z: d.a[1] + Math.sin(a) * r,
          radio: d.ka * mezcla(4, 9, frena(v)) * (0.7 + 0.5 * azar(i, 8)),
          calor: Math.max(0, 0.4 - 4 * v),
          gasto: tramo(0.3, 1, v),
          tono: 0.9,
          semilla: azar(i, 5),
        });
      }
      const golpe = bolas.length;
      const levantado: Bola[] = [];
      if (cayo) explosion.paso((ms - vueloMs) / explosionMs, bolas, levantado);
      explosion.objeto.visible = cayo;
      polvo.pintar(levantado);
      for (let i = golpe; i < bolas.length; i++) {
        const b = bolas[i] as Bola;
        b.x += d.b[0];
        b.z += d.b[1];
      }
      nube.pintar(bolas);
      return ms < total;
    },
    liberar() {
      taller.liberar();
      fuego.liberar();
      nube.liberar();
      polvo.liberar();
      explosion.liberar();
    },
  };
}
const lugarHumo = new Vector3();

/** La bomba recién recibida: el misil asoma del arsenal entre vapor, gira y vuelve a su sitio. */
export function actoArmar(a: Punto, ka: number, k: number, color: string, ms: number): Acto {
  const taller = crearTaller();
  const objeto = new Group();
  const cohete = modeloMisil(taller, colorReal(color));
  const VAPOR = 48;
  const nube = crearNube(VAPOR, 0.8 * k);
  objeto.add(cohete, nube.objeto);
  cohete.position.set(a[0], 0, a[1]);
  const caja = alrededor(...a, 48 * k, 85 * k);
  return {
    objeto,
    nubes: [nube],
    zona: () => caja,
    foco: () => ({ x: a[0], alto: cohete.position.y, z: a[1], lado: 40 * k }),
    paso(ahora) {
      const t = ahora / ms;
      const fuera = suave(tramo(0, 0.34, t)) * (1 - suave(tramo(0.72, 1, t)));
      cohete.position.y = 3 * ka + fuera * 26 * k + Math.sin(ahora / 210) * 1.5 * k * fuera;
      cohete.rotation.y = suave(t) * Math.PI * 2;
      cohete.scale.setScalar(mezcla(ka * Math.max(0.001, tramo(0, 0.1, t)), k * 1.5, fuera));
      nube.pintar(
        Array.from({ length: VAPOR }, (_, i): Bola => {
          const nace = 0.6 * (i / VAPOR);
          const v = tramo(nace, nace + 0.38, t);
          const g = i * 2.4;
          const r = mezcla(4 * ka, (17 + 11 * azar(i, 42)) * k, frena(v));
          return {
            x: a[0] + Math.cos(g) * r,
            y: 3 * k,
            z: a[1] + Math.sin(g) * r,
            radio: v <= 0 ? 0 : k * mezcla(2.5, 7, frena(v)) * (0.7 + 0.5 * azar(i, 43)),
            gasto: tramo(0.3, 1, v),
            tono: 1,
            semilla: azar(i, 41),
          };
        }),
      );
      return t < 1;
    },
    liberar() {
      taller.liberar();
      nube.liberar();
    },
  };
}

export interface DatosBarco {
  /** Puntos por donde pasa, a la misma distancia entre sí. */
  camino: readonly Punto[];
  largo: number;
  color: string;
  viajeMs: number;
  /** Escala de ahora: cambia con el zoom. */
  k(): number;
  /** Ancho del mapa si el viaje cruza su borde: sale por un lado y entra por el otro. */
  vuelta: number;
}

/** Tramos de la estela del barco. */
const ESTELA = 26;

/** Dos cintas de espuma que salen de la popa. */
function crearEstela() {
  const forma = new BufferGeometry();
  const puntos = new BufferAttribute(new Float32Array(ESTELA * 4 * 3), 3);
  const colores = new BufferAttribute(new Float32Array(ESTELA * 4 * 4).fill(1), 4);
  forma.setAttribute("position", puntos);
  forma.setAttribute("color", colores);
  forma.setIndex(
    Array.from({ length: ESTELA - 1 }, (_, i) => i * 4).flatMap((i) => [
      ...[i, i + 1, i + 4, i + 1, i + 5, i + 4],
      ...[i + 2, i + 3, i + 6, i + 3, i + 7, i + 6],
    ]),
  );
  const material = new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    side: DoubleSide,
    depthWrite: false,
  });
  const objeto = new Mesh(forma, material);
  objeto.frustumCulled = false;
  return {
    objeto,
    /** `en(i)`: por dónde pasó, hacia dónde iba, cuánto se ha abierto y cuánto se ve. */
    trazar(
      en: (i: number) => { x: number; z: number; rumbo: number; abre: number; fuerza: number },
      k: number,
    ) {
      for (let i = 0; i < ESTELA; i++) {
        const e = en(i);
        const [sx, sz] = [Math.sin(e.rumbo), Math.cos(e.rumbo)];
        [-1, -1, 1, 1].forEach((lado, j) => {
          const gordo = (j % 2 ? 1 : -1) * k * 1.5;
          const d = lado * (e.abre + gordo);
          puntos.setXYZ(i * 4 + j, e.x + sx * d, 0.25, e.z + sz * d);
          colores.setW(i * 4 + j, e.fuerza * 0.85);
        });
      }
      puntos.needsUpdate = true;
      colores.needsUpdate = true;
    },
    liberar() {
      forma.dispose();
      material.dispose();
    },
  };
}

/** Navega hasta la costa atacada y se queda allí, mecido por las olas, hasta que lo retiran. */
export function actoBarco(d: DatosBarco): Acto & { irse(): void } {
  const taller = crearTaller();
  const objeto = new Group();
  const nave = modeloBarco(taller, colorReal(d.color));
  const espuma = new Mesh(
    taller.guardar(new ShapeGeometry(cubierta(1.17), 10)),
    taller.guardar(new MeshBasicMaterial({ color: "#eefaff", transparent: true, opacity: 0.8 })),
  );
  espuma.rotation.x = -Math.PI / 2;
  espuma.position.y = 0.3;
  const conjunto = new Group();
  conjunto.add(nave, espuma);
  const estela = crearEstela();
  const humo = crearNube(14, 0.7);
  objeto.add(conjunto, estela.objeto, humo.objeto);

  let k = d.k();
  let x = 0;
  let z = 0;
  let quieto = false;
  let adios = -1;
  let ultimo = 0;
  let nuevo = -1;

  const dentro = alBorde(d.vuelta);
  /** Dónde está con la parte `u` del camino hecha. */
  const lugar = (u: number): Punto => {
    const i = Math.min(1, Math.max(0, u)) * (d.camino.length - 1);
    const a = d.camino[Math.floor(i)] as Punto;
    const b = d.camino[Math.min(d.camino.length - 1, Math.floor(i) + 1)] as Punto;
    const r = i - Math.floor(i);
    return [mezcla(a[0], b[0], r), mezcla(a[1], b[1], r)];
  };
  const rumbo = (u: number) => {
    const m = Math.min(0.08, (16 * k) / d.largo);
    const [a, b] = [lugar(u - m), lugar(u + m)];
    return Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  };
  /** Arranca y frena con calma. */
  const avance = (t: number) => suave(Math.min(1, Math.max(0, t)));
  return {
    objeto,
    nubes: [humo],
    calma: () => quieto,
    zona: () => alrededor(x, z, 66 * k, 26 * k),
    foco: () => ({ x, alto: 0, z, lado: 46 * k }),
    irse() {
      if (adios < 0) adios = ultimo;
    },
    paso(ms) {
      ultimo = ms;
      if (nuevo < 0) nuevo = ms;
      k = d.k();
      // Se para antes de meterse en tierra.
      const tope = Math.max(0.5, 1 - (32 * k) / d.largo);
      const t = ms / d.viajeMs;
      quieto = t >= 1.25;
      const u = avance(t) * tope;
      const [px, pz] = lugar(u);
      x = dentro(px);
      z = pz;
      const vel = Math.min(1, Math.abs(avance(t + 0.02) - avance(t - 0.02)) * 22);
      const sale = frena(tramo(0, 260, ms - nuevo));
      const queda = adios < 0 ? 1 : 1 - suave(tramo(0, 260, ms - adios));
      conjunto.position.set(x, 0, z);
      conjunto.rotation.y = rumbo(u);
      conjunto.scale.setScalar(Math.max(0.001, k * 1.12 * sale * queda));
      nave.position.y = 0.5 * Math.sin(ms / 430);
      nave.rotation.set(0.07 * Math.sin(ms / 520), 0, 0.045 * Math.sin(ms / 390) + 0.05 * vel);
      espuma.scale.setScalar(1 + 0.035 * Math.sin(ms / 330));
      // La estela que deja en el agua: se abre y se borra.
      estela.trazar((i) => {
        const v = i / (ESTELA - 1);
        const antes = t - 0.012 - v * 0.3;
        const parte = avance(Math.max(0, antes)) * tope;
        const [ex, ez] = lugar(parte);
        const fuerza = antes <= 0 ? 0 : (1 - v) ** 1.3 * queda;
        // La misma copia del mapa en la que está el barco.
        return { x: ex + x - px, z: ez, rumbo: rumbo(parte), abre: k * (4.5 + 15 * v), fuerza };
      }, k);
      // Humo de la chimenea.
      humo.pintar(
        Array.from({ length: 11 }, (_, i): Bola => {
          const v = (ms / 1900 + i / 11) % 1;
          const a = conjunto.rotation.y;
          return {
            x: x - k * (12 * Math.cos(a) + 12 * v + 3 * azar(i, 52) * v),
            y: k * (22 + 20 * v),
            z: z + k * 12 * Math.sin(a),
            radio: k * mezcla(1.6, 5.2, v) * (0.8 + 0.4 * azar(i, 53)) * sale * queda,
            gasto: tramo(0.45, 1, v),
            tono: 0.85,
            semilla: azar(i, 51),
          };
        }),
      );
      return queda > 0;
    },
    liberar() {
      taller.liberar();
      estela.liberar();
      humo.liberar();
    },
  };
}

/** Una plancha de acero cae dando vueltas, golpea el suelo, rebota y encaja. */
export function actoPlaca(p: Punto, k: number, ms: number): Acto {
  const taller = crearTaller();
  const objeto = new Group();
  const plancha = new Group();
  placa(taller, plancha);
  const POLVO = 34;
  const nube = crearNube(POLVO, 0);
  objeto.add(plancha, nube.objeto);
  const GOLPE = GOLPE_PLACA;
  const DESDE = 150;
  return {
    objeto,
    nubes: [nube],
    zona: () => unir(alrededor(...p, 72 * k, 0), conSombra(p[0], plancha.position.y, p[1], 60 * k)),
    foco: () => ({
      ...{ x: p[0], alto: plancha.position.y, z: p[1], lado: 72 * k },
      sombra: 1 - (0.7 * plancha.position.y) / (DESDE * k),
    }),
    paso(ahora) {
      const t = ahora / ms;
      const c = Math.min(1, t / GOLPE);
      const r = tramo(GOLPE, 0.9, t);
      const bote = 13 * 4 * r * (1 - r);
      plancha.position.set(p[0], k * (DESDE * (1 - c * c) + bote), p[1]);
      plancha.rotation.x = (1 - c) * Math.PI * 2.5;
      plancha.rotation.z = (1 - c) * 0.9 + 0.12 * Math.sin(r * Math.PI);
      plancha.scale.setScalar(k * (1 + 0.45 * (1 - c)));
      nube.pintar(
        Array.from({ length: POLVO }, (_, i): Bola => {
          const v = tramo(GOLPE, 0.86 + 0.14 * azar(i, 64), t);
          const a = (i / POLVO) * Math.PI * 2 + 0.2 * azar(i, 61);
          const l = k * mezcla(26, 44 + 16 * azar(i, 62), frena(v));
          return {
            x: p[0] + Math.cos(a) * l,
            y: k * 1.5,
            z: p[1] + Math.sin(a) * l * 1.05,
            radio: v <= 0 ? 0 : k * mezcla(3, 8, frena(v)) * (0.7 + 0.5 * azar(i, 65)),
            gasto: tramo(0.3, 1, v),
            tono: 0.9,
            semilla: azar(i, 63),
          };
        }),
      );
      return t < 1;
    },
    liberar() {
      taller.liberar();
      nube.liberar();
    },
  };
}
/** El territorio cayó: la placa salta en pedazos. */
export function actoRotura(p: Punto, k: number, ms: number): Acto {
  const taller = crearTaller();
  const objeto = new Group();
  const pedazos = pedazosPlaca(taller);
  for (const { pieza } of pedazos) objeto.add(pieza);
  const caja = alrededor(...p, 120 * k, 110 * k);
  return {
    objeto,
    nubes: [],
    zona: () => caja,
    foco: () => ({ x: p[0], alto: 0, z: p[1], lado: 115 * k }),
    paso(ahora) {
      const t = ahora / ms;
      const s = t * 1.25;
      pedazos.forEach(({ pieza, x, z }, i) => {
        const vy = 120 + 70 * azar(i, 71);
        const g = 360;
        const cae = (2 * vy) / g;
        const u = Math.min(s, cae);
        const lejos = 1 + 2.1 * (u / cae);
        const y = Math.max(0, vy * u - (g * u * u) / 2);
        pieza.position.set(p[0] + k * x * lejos, k * y, p[1] + k * z * lejos);
        const vueltas = u / cae;
        pieza.rotation.set(
          Math.PI * 2 * vueltas * (azar(i, 72) > 0.5 ? 1 : -1),
          azar(i, 73) * 2 * vueltas,
          Math.PI * vueltas * 2 * (azar(i, 74) > 0.5 ? 1 : -1),
        );
        pieza.scale.setScalar(Math.max(0.001, k * (1 - suave(tramo(0.8, 1, t)))));
      });
      return t < 1;
    },
    liberar: () => taller.liberar(),
  };
}
