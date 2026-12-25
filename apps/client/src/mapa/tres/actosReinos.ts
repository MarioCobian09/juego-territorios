// Lo que pasa en 3D sobre el mapa de Reinos (ADR-0047): la tropa que marcha a saltos, como las piezas de
// un tablero, y embarca si hay mar; la catapulta que apedrea un territorio; y la muralla que se levanta.
import {
  DodecahedronGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
  type Object3D,
} from "three";
import { LADO_MINI, type Miniatura } from "../base3d";
import type { Acto, Zona } from "./actos";
import {
  APLASTADA,
  BRAZO_ARRIBA,
  BRAZO_ATRAS,
  GIRO_CIUDAD,
  catapulta,
  ciudad,
  esMonumento,
  miniatura,
  nao,
} from "./medieval";
import { TIERRA, crearNube, type Bola } from "./nube";
import { ALZADO, colorReal, crearTaller } from "./taller";

type Punto = readonly [number, number];

const tramo = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const suave = (t: number) => t * t * (3 - 2 * t);
const frena = (t: number) => 1 - (1 - t) ** 3;
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;
const azar = (i: number, j = 0) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const cajaDe = (puntos: readonly Punto[], r: number, alto: number): Zona => ({
  x0: Math.min(...puntos.map((p) => p[0])) - r,
  x1: Math.max(...puntos.map((p) => p[0])) + r,
  y0: Math.min(...puntos.map((p) => p[1])) - r - alto * ALZADO,
  y1: Math.max(...puntos.map((p) => p[1])) + r,
});

/** Un trozo del viaje: por tierra (a saltos) o por el agua (en una nave). */
export interface Tramo {
  mar: boolean;
  camino: readonly Punto[];
}

/** Recorre una línea de puntos: dónde está con la parte `u` hecha y hacia dónde va. */
export function recorrido(camino: readonly Punto[]) {
  const largos = camino.slice(1).map((p, i) => {
    const a = camino[i] as Punto;
    return Math.hypot(p[0] - a[0], p[1] - a[1]);
  });
  const total = largos.reduce((n, l) => n + l, 0);
  const lugar = (u: number): Punto => {
    let queda = Math.min(1, Math.max(0, u)) * total;
    for (let i = 0; i < largos.length; i++) {
      const l = largos[i] as number;
      if (queda <= l || i === largos.length - 1) {
        const [a, b] = [camino[i] as Punto, camino[i + 1] as Punto];
        const r = l === 0 ? 0 : queda / l;
        return [mezcla(a[0], b[0], r), mezcla(a[1], b[1], r)];
      }
      queda -= l;
    }
    return camino[0] as Punto;
  };
  /** Rumbo en el suelo, suavizado en las esquinas. */
  const rumbo = (u: number): number => {
    const m = 0.06;
    const [a, b] = [lugar(u - m), lugar(u + m)];
    return Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  };
  return { total, lugar, rumbo };
}

/** Navegar luce más que andar: se lleva algo más de tiempo. */
const PESO_MAR = 1.15;

/** Qué parte del viaje (0 a 1) ocupa cada tramo. */
export function reparto(tramos: readonly { mar: boolean; largo: number }[]): [number, number][] {
  const pesos = tramos.map((t) => Math.max(24, t.largo * (t.mar ? PESO_MAR : 1)));
  const total = pesos.reduce((n, p) => n + p, 0);
  let lleva = 0;
  return pesos.map((p) => {
    const de = lleva / total;
    lleva += p;
    return [de, lleva / total];
  });
}

export interface DatosMarcha {
  tropa: readonly Miniatura[];
  color: string;
  tramos: readonly Tramo[];
  ms: number;
  /** Unidades del mapa por px de insignia: las figuras miden lo mismo que las que hay en el mapa. */
  k(): number;
}

/** Lado de una miniatura en px de insignia: el de `figuras()`, apenas mayor. */
const PX_MINI = 58;
/** La nave, algo mayor que en su medida: lleva a toda la tropa. */
const NAVE = 1.45;
const SEPARACION = 17;

export function actoMarcha(d: DatosMarcha): Acto {
  const taller = crearTaller();
  const objeto = new Group();
  const color = colorReal(d.color);
  const figuras = d.tropa.map((u, i) => {
    const aplastada = new Group();
    aplastada.scale.z = APLASTADA;
    const figura = miniatura(taller, u, color);
    aplastada.add(figura);
    const g = new Group();
    g.add(aplastada);
    objeto.add(g);
    return { g, figura, u, i };
  });
  const nave = d.tramos.some((t) => t.mar) ? nao(taller, color) : null;
  if (nave) objeto.add(nave);
  const POLVO = 44;
  const polvo = crearNube(POLVO, 0);
  objeto.add(polvo.objeto);

  const tramos = d.tramos.map((t) => ({ ...t, ...recorrido(t.camino) }));
  const partes = reparto(tramos.map((t) => ({ mar: t.mar, largo: t.total })));
  const caja = d.tramos.flatMap((t) => [...t.camino]);
  let k = d.k();
  let centro: Punto = caja[0] ?? [0, 0];

  /** En qué tramo se está y cuánto lleva de él. */
  const donde = (t: number) => {
    const n = partes.findIndex(([, a]) => t < a);
    const i = n < 0 ? partes.length - 1 : n;
    const [de, a] = partes[i] as [number, number];
    return { i, u: tramo(de, a, t) };
  };
  return {
    objeto,
    nubes: [polvo],
    zona: () => cajaDe(caja, 70 * k, 46 * k),
    foco: () => ({ x: centro[0], alto: 0, z: centro[1], lado: 95 * k }),
    paso(ms) {
      k = d.k();
      const t = ms / d.ms;
      const { i, u } = donde(Math.min(0.999, t));
      const aqui = tramos[i];
      if (!aqui) return false;
      const bolas: Bola[] = [];
      const asoma = suave(tramo(0, 0.07, t)) * (1 - suave(tramo(0.95, 1, t)));
      const s = (PX_MINI / LADO_MINI) * k;
      if (nave) {
        nave.visible = aqui.mar;
        if (aqui.mar) {
          const v = suave(u);
          const [x, z] = aqui.lugar(v);
          centro = [x, z];
          const sale = suave(tramo(0, 0.12, u)) * (1 - suave(tramo(0.9, 1, u)));
          nave.position.set(x, 0.6 * k * Math.sin(ms / 260), z);
          nave.rotation.set(0.07 * Math.sin(ms / 330), aqui.rumbo(v), 0.05 * Math.sin(ms / 270));
          nave.scale.setScalar(Math.max(0.001, k * NAVE * sale));
          // La espuma que deja a popa.
          for (let e = 0; e < 26; e++) {
            const atras = v - 0.012 - (e / 26) * 0.3;
            if (atras <= 0) continue;
            const [ex, ez] = aqui.lugar(atras);
            const g = aqui.rumbo(atras);
            const abre = (e % 2 ? 1 : -1) * k * NAVE * mezcla(4, 13, e / 26);
            bolas.push({
              x: ex + Math.sin(g) * abre,
              y: 0.3,
              z: ez + Math.cos(g) * abre,
              radio: k * NAVE * mezcla(3.4, 2, e / 26) * sale,
              gasto: e / 27,
              tono: 1,
              chata: 0.16,
              semilla: azar(e, 3),
            });
          }
        }
      }
      for (const { g, figura, u: unidad, i: n } of figuras) {
        g.visible = !aqui.mar;
        if (aqui.mar) continue;
        // En columna: cada una sale un poco después que la de delante, y todas llegan.
        const cola = figuras.length > 1 ? n / (figuras.length - 1) : 0;
        const v = suave(tramo(0.16 * cola, 0.84 + 0.16 * cola, u));
        const [x, z] = aqui.lugar(v);
        const g0 = aqui.rumbo(v);
        const fila = ((n % 2) - 0.5) * SEPARACION * 0.55 * k * (figuras.length > 1 ? 1 : 0);
        const px = x + Math.sin(g0) * fila;
        const pz = z + Math.cos(g0) * fila;
        if (n === 0) centro = [px, pz];
        const rueda = unidad === "asedio";
        const largo = (unidad === "caballeria" ? 34 : 24) * k;
        const saltos = Math.max(2, Math.round(aqui.total / largo));
        const fase = (v * saltos) % 1;
        const anda = v > 0 && v < 1;
        const alto = rueda || !anda ? 0 : Math.sin(Math.PI * fase);
        const bote = unidad === "caballeria" ? 11 : 7.5;
        g.position.set(
          px,
          k * (alto * bote + (rueda && anda ? 0.7 * Math.abs(Math.sin(ms / 45)) : 0)),
          pz,
        );
        g.scale.setScalar(Math.max(0.001, s * asoma));
        figura.rotation.y = g0;
        figura.rotation.z = anda && !rueda ? 0.2 * Math.cos(Math.PI * fase) : 0;
        // Polvo en cada pisada.
        for (let p = 0; p < 4; p++) {
          const pisada = Math.floor(v * saltos) - p;
          if (pisada <= 0 || !anda) continue;
          const [qx, qz] = aqui.lugar(pisada / saltos);
          const edad = (v * saltos - pisada) / 3.2;
          if (edad >= 1) continue;
          bolas.push({
            x: qx + Math.sin(g0) * fila + k * (azar(pisada, n) - 0.5) * 7,
            y: k * 1.4,
            z: qz + Math.cos(g0) * fila + k * (azar(n, pisada) - 0.5) * 4,
            radio: k * mezcla(2.4, 6.4, frena(edad)),
            gasto: tramo(0.2, 1, edad),
            tono: 0.8,
            semilla: azar(pisada, 7),
          });
        }
      }
      polvo.pintar(bolas);
      return t < 1;
    },
    liberar() {
      taller.liberar();
      polvo.liberar();
    },
  };
}

/** Parte del asalto (0 a 1) en que caen las piedras: el tablero cambia ahí (`CAMBIA_EN`). */
export const CAEN_PIEDRAS = 0.5;

/** Polvo y cascotes donde pega una piedra. `t` de 0 a 1 desde el golpe. */
function crearGolpe(k: number, cascotes: number, semilla: number) {
  const forma = new DodecahedronGeometry(1, 0);
  const material = new MeshLambertMaterial({ color: "#b8a98a", flatShading: true });
  const trozos = new InstancedMesh(forma, material, Math.max(1, cascotes));
  trozos.castShadow = true;
  trozos.frustumCulled = false;
  const [m4, giro, eje, tam, sitio] = [
    new Matrix4(),
    new Quaternion(),
    new Vector3(),
    new Vector3(),
    new Vector3(),
  ];
  return {
    objeto: trozos as Object3D,
    paso(t: number, x: number, z: number, bolas: Bola[]) {
      trozos.visible = t > 0 && t < 1;
      if (t <= 0 || t >= 1) return;
      const n = 6 + cascotes;
      for (let i = 0; i < n; i++) {
        const v = tramo(0, 0.6 + 0.4 * azar(i, semilla), t);
        const a = (i / n) * Math.PI * 2 + azar(i, semilla + 1);
        const r = k * mezcla(3, 13 + 9 * azar(i, semilla + 2), frena(v));
        bolas.push({
          x: x + Math.cos(a) * r,
          y: k * (3 + 15 * frena(v) * azar(i, semilla + 3)),
          z: z + Math.sin(a) * r,
          radio: k * mezcla(4, 8, frena(v)) * (0.6 + 0.5 * azar(i, semilla + 4)),
          gasto: tramo(0.3, 1, v),
          tono: 0.72,
          semilla: azar(i, semilla + 5),
        });
      }
      const s = t * 1.3;
      for (let i = 0; i < cascotes; i++) {
        const a = (i / cascotes) * Math.PI * 2 + azar(i, semilla + 6);
        const [vy, g] = [75 + 65 * azar(i, semilla + 7), 330];
        const cae = (2 * vy) / g;
        const u = Math.min(s, cae);
        const lejos = (20 + 26 * azar(i, semilla + 8)) * (u / cae);
        sitio.set(
          x + k * Math.cos(a) * lejos,
          k * Math.max(1, vy * u - (g * u * u) / 2),
          z + k * Math.sin(a) * lejos,
        );
        eje.set(azar(i, 1) - 0.5, azar(i, 2) - 0.5, azar(i, 3) - 0.5).normalize();
        giro.setFromAxisAngle(eje, u * 11);
        const r = k * (1.3 + 1.5 * azar(i, semilla + 9)) * (1 - tramo(0.75, 1, t));
        trozos.setMatrixAt(i, m4.compose(sitio, giro, tam.setScalar(r)));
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

/** Tamaño de la catapulta y de sus piedras: son las protagonistas. */
const MAQUINA = 1.3;

export interface DatosAsedio {
  a: Punto;
  b: Punto;
  color: string;
  /** Una piedra por dado: `true`, la que hizo blanco. */
  piedras: readonly boolean[];
  ms: number;
  k: number;
}

/** La catapulta avanza, tensa el brazo y suelta; las piedras vuelan en arco y levantan polvo al caer. */
export function actoAsedio(d: DatosAsedio): Acto {
  const { k } = d;
  const taller = crearTaller();
  const objeto = new Group();
  const color = colorReal(d.color);
  const [dx, dz] = [d.b[0] - d.a[0], d.b[1] - d.a[1]];
  const largo = Math.hypot(dx, dz) || 1;
  const rumbo = Math.atan2(-dz, dx);
  const maquina = new Group();
  const cuerpo = new Group();
  const { brazo, piedra } = catapulta(taller, cuerpo, color, false);
  cuerpo.rotation.y = rumbo;
  maquina.add(cuerpo);
  objeto.add(maquina);
  const forma = taller.guardar(new DodecahedronGeometry(3.4, 0));
  const PIEDRAS = Math.min(6, Math.max(1, d.piedras.length));
  const vuelan = Array.from({ length: PIEDRAS }, () => {
    const g = new Group();
    taller.pieza(g, forma.clone(), "#a89a80", [0, 0, 0]);
    objeto.add(g);
    return g;
  });
  const golpes = vuelan.map((_, i) => crearGolpe(k, d.piedras[i] ? 9 : 2, 20 + i * 10));
  for (const g of golpes) objeto.add(g.objeto);
  const nube = crearNube(PIEDRAS * 15 + 14, 0.7 * k, { tinte: TIERRA });
  objeto.add(nube.objeto);

  // Se adelanta un poco para no tapar a su tropa.
  const pasoAdelante = Math.min(46 * k, largo * 0.34);
  const base: Punto = [d.a[0] + (dx / largo) * pasoAdelante, d.a[1] + (dz / largo) * pasoAdelante];
  const SUELTA = 0.27;
  const cima = Math.min(120 * k, Math.max(48 * k, largo * 0.42));
  const cae = (i: number): Punto => {
    if (d.piedras[i] && PIEDRAS === 1) return d.b;
    const a = i * 2.4;
    const r = k * (d.piedras[i] ? 9 : 24);
    return [d.b[0] + Math.cos(a) * r, d.b[1] + Math.sin(a) * r * 0.7];
  };
  const caja = cajaDe([d.a, d.b], 62 * k, cima * 0.8);
  let miraA = false;
  return {
    objeto,
    nubes: [nube],
    zona: () => caja,
    foco: () => {
      const [x, z] = miraA ? d.b : base;
      return { x, alto: 0, z, lado: Math.max(62 * k, miraA ? 0 : 50 * k) };
    },
    paso(ahora) {
      const t = ahora / d.ms;
      miraA = t > 0.4;
      const bolas: Bola[] = [];
      const llega = suave(tramo(0, 0.14, t));
      const seVa = 1 - suave(tramo(0.9, 1, t));
      const suelta = frena(tramo(SUELTA, SUELTA + 0.035, t));
      const vuelve = suave(tramo(0.55, 0.8, t));
      const tensa = 0.16 * suave(tramo(0.15, SUELTA, t));
      brazo.rotation.z = mezcla(BRAZO_ATRAS + tensa, BRAZO_ARRIBA, suelta * (1 - vuelve));
      piedra.visible = t < SUELTA + 0.02;
      const culatazo = Math.sin(Math.PI * tramo(SUELTA, SUELTA + 0.12, t)) * 5 * k;
      maquina.position.set(
        mezcla(d.a[0], base[0], llega) - (dx / largo) * culatazo,
        0,
        mezcla(d.a[1], base[1], llega) - (dz / largo) * culatazo,
      );
      maquina.scale.setScalar(Math.max(0.001, k * MAQUINA * suave(tramo(0, 0.08, t)) * seVa));
      // El polvo de las ruedas y del disparo.
      for (let i = 0; i < 12; i++) {
        const v = tramo(SUELTA + 0.004 * i, SUELTA + 0.2 + 0.01 * i, t);
        if (v <= 0 || v >= 1) continue;
        const a = i * 2.4;
        const r = k * mezcla(9, 24, frena(v));
        bolas.push({
          x: base[0] + Math.cos(a) * r,
          y: 1.5 * k,
          z: base[1] + Math.sin(a) * r * 0.8,
          radio: k * mezcla(2.5, 5.5, frena(v)),
          gasto: tramo(0.25, 1, v),
          tono: 0.8,
          semilla: azar(i, 44),
        });
      }
      vuelan.forEach((p, i) => {
        const sale = SUELTA + 0.02 + 0.012 * i;
        const cayo = CAEN_PIEDRAS + 0.022 * i;
        const v = tramo(sale, cayo, t);
        const fin = cae(i);
        p.visible = v > 0 && v < 1;
        if (p.visible) {
          p.position.set(
            mezcla(base[0], fin[0], v),
            mezcla(24 * MAQUINA * k, 2 * k, v) + cima * 4 * v * (1 - v),
            mezcla(base[1], fin[1], v),
          );
          p.rotation.set(ahora / 90, ahora / 130 + i, 0);
          p.scale.setScalar(k * MAQUINA * (1 + 0.5 * 4 * v * (1 - v)));
        }
        golpes[i]?.paso(tramo(cayo, cayo + (d.piedras[i] ? 0.4 : 0.26), t), fin[0], fin[1], bolas);
      });
      nube.pintar(bolas);
      return t < 1;
    },
    liberar() {
      taller.liberar();
      nube.liberar();
      for (const g of golpes) g.liberar();
    },
  };
}

export interface DatosObra {
  p: Punto;
  k: number;
  /** El monumento de la ciudad, o vacío si es una fortaleza en el campo. */
  monumento: string;
  color: string;
  ms: number;
}

/** La muralla sale del suelo trozo a trozo, con polvo; al acabar, queda la imagen de siempre. */
export function actoObra(d: DatosObra): Acto {
  const { k, p } = d;
  const taller = crearTaller();
  const objeto = new Group();
  const base = new Group();
  base.position.set(p[0], 0, p[1]);
  base.scale.setScalar(k);
  base.rotation.y = GIRO_CIUDAD;
  objeto.add(base);
  const color = colorReal(d.color);
  const nombre = esMonumento(d.monumento) ? d.monumento : null;
  const { dentro, trozos } = ciudad(taller, base, nombre, color, true);
  const POLVO = 60;
  const polvo = crearNube(POLVO, 0, { tinte: TIERRA });
  objeto.add(polvo.objeto);
  const ALTO = 24;
  const caja = cajaDe([p], 62 * k, 46 * k);
  return {
    objeto,
    nubes: [polvo],
    zona: () => caja,
    foco: () => ({ x: p[0], alto: 0, z: p[1], lado: 62 * k }),
    paso(ahora) {
      const t = ahora / d.ms;
      // La ciudad se encoge para caber dentro; una fortaleza nueva crece con sus muros.
      const cabe = suave(tramo(0, 0.12, t));
      const crece = nombre ? mezcla(1, 0.84, cabe) : 0.84 * frena(tramo(0.3, 0.75, t));
      dentro.scale.setScalar(Math.max(0.001, crece));
      const bolas: Bola[] = [];
      trozos.forEach((o, i) => {
        const v = tramo(0.08 + 0.055 * i, 0.4 + 0.055 * i, t);
        // Sube, se pasa un poco y asienta.
        const alto = v >= 1 ? 1 : frena(v) * (1 + 0.16 * Math.sin(Math.PI * v));
        o.visible = v > 0;
        o.position.y = -ALTO * (1 - Math.min(1, alto)) + (alto > 1 ? (alto - 1) * 14 : 0);
      });
      for (let i = 0; i < POLVO; i++) {
        const nace = 0.06 + 0.5 * (i / POLVO);
        const v = tramo(nace, nace + 0.32, t);
        if (v <= 0 || v >= 1) continue;
        const a = i * 2.4;
        const r = k * mezcla(20, 29 + 9 * azar(i, 82), frena(v));
        bolas.push({
          x: p[0] + Math.cos(a) * r,
          y: 1.6 * k,
          z: p[1] + Math.sin(a) * r * 0.92,
          radio: k * mezcla(2.5, 7, frena(v)) * (0.6 + 0.6 * azar(i, 83)),
          gasto: tramo(0.3, 1, v),
          tono: 0.82,
          semilla: azar(i, 81),
        });
      }
      polvo.pintar(bolas);
      return t < 1;
    },
    liberar() {
      taller.liberar();
      polvo.liberar();
    },
  };
}
