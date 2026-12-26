// Tropas que se mueven por el mapa (ADR-0049), en 3D: en avión desde un aeropuerto o, por tierra, en un
// convoy de camiones que se hace a la mar si el camino la cruza.
import { Group } from "three";
import { alBorde, alrededor, conSombra, deLadoALado, unir, type Acto } from "./actos";
import { recorrido, reparto, type Tramo } from "./actosReinos";
import { avion as modeloAvion, barco as modeloBarco, camion } from "./modelos";
import { crearNube, type Bola } from "./nube";
import { colorReal, crearTaller } from "./taller";

type Punto = readonly [number, number];

const tramo = (a: number, b: number, t: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));
const suave = (t: number) => t * t * (3 - 2 * t);
const mezcla = (a: number, b: number, t: number) => a + (b - a) * t;
const azar = (i: number, j = 0) => {
  const x = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export interface DatosAvion {
  a: Punto;
  b: Punto;
  k: number;
  color: string;
  ms: number;
  /** Ancho del mapa si el vuelo cruza su borde (`a` va entonces fuera de él); si no, 0. */
  vuelta: number;
}

/** Despega, cruza el mapa con su sombra por el suelo y se pierde de vista al tomar tierra. */
export function actoAvion({ a, b, k, color, ms, vuelta }: DatosAvion): Acto {
  const dentro = alBorde(vuelta);
  const taller = crearTaller();
  const objeto = new Group();
  const nave = modeloAvion(taller, colorReal(color));
  const ESTELAS = 26;
  const nube = crearNube(ESTELAS * 2, 0);
  objeto.add(nave, nube.objeto);
  const largo = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const cima = Math.min(95 * k, Math.max(34 * k, largo * 0.3));
  const rumbo = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
  /** Coge velocidad en la pista y frena al llegar. */
  const avance = (t: number) => mezcla(t, suave(t), 0.7);
  const altura = (u: number) => cima * suave(tramo(0.06, 0.42, u)) * (1 - suave(tramo(0.6, 1, u)));
  const lugar = (t: number) => {
    const u = avance(Math.min(1, Math.max(0, t)));
    return { x: mezcla(a[0], b[0], u), y: altura(u), z: mezcla(a[1], b[1], u) };
  };
  const zona = deLadoALado(
    unir(
      unir(alrededor(...a, 34 * k, cima), alrededor(...b, 34 * k, cima)),
      conSombra((a[0] + b[0]) / 2, cima, (a[1] + b[1]) / 2, largo / 2 + 30 * k),
    ),
    vuelta,
  );
  let en = lugar(0);
  return {
    objeto,
    nubes: [nube],
    zona: () => zona,
    foco: () => ({
      x: dentro(en.x),
      alto: en.y,
      z: en.z,
      lado: 40 * k,
      sombra: 1 - (0.4 * en.y) / cima,
    }),
    paso(ahora) {
      const t = ahora / ms;
      en = lugar(t);
      const [antes, luego] = [lugar(t - 0.02), lugar(t + 0.02)];
      const llano = Math.hypot(luego.x - antes.x, luego.z - antes.z) || 1;
      nave.position.set(dentro(en.x), en.y, en.z);
      nave.rotation.set(0, rumbo, 0.75 * Math.atan2(luego.y - antes.y, llano));
      nave.scale.setScalar(
        Math.max(0.001, k * 1.1 * (1 + (0.45 * en.y) / cima) * (1 - tramo(0.95, 1, t))),
      );
      // Dos hilos de vapor, uno por motor, que se ensanchan y se borran.
      nube.pintar(
        Array.from({ length: ESTELAS * 2 }, (_, i): Bola => {
          const nace = 0.22 + (0.56 * Math.floor(i / 2)) / ESTELAS;
          const v = tramo(nace, nace + 0.3, t);
          const p = lugar(nace - 0.03);
          const lado = (i % 2 ? 1 : -1) * 8 * k;
          return {
            x: dentro(p.x + Math.sin(rumbo) * lado),
            y: p.y + 2 * k,
            z: p.z + Math.cos(rumbo) * lado,
            radio: v <= 0 ? 0 : k * mezcla(1.1, 2.6, v),
            gasto: v,
            tono: 1,
            semilla: azar(i, 81),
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

export interface DatosConvoy {
  tramos: readonly Tramo[];
  k: number;
  color: string;
  ms: number;
}

const CAMIONES = 3;

/** Tres camiones en fila siguen el camino, levantando polvo; el agua la cruzan en un barco. */
export function actoConvoy({ tramos: dados, k, color, ms }: DatosConvoy): Acto {
  const taller = crearTaller();
  const objeto = new Group();
  const pintura = colorReal(color);
  const camiones = Array.from({ length: CAMIONES }, () => camion(taller, pintura));
  objeto.add(...camiones);
  const nave = dados.some((t) => t.mar) ? modeloBarco(taller, pintura) : null;
  if (nave) objeto.add(nave);
  const POLVO = 30;
  const polvo = crearNube(POLVO, 0);
  objeto.add(polvo.objeto);
  const tramos = dados.map((t) => ({ mar: t.mar, ...recorrido(t.camino) }));
  const partes = reparto(tramos.map((t) => ({ mar: t.mar, largo: t.total })));
  const puntos = dados.flatMap((t) => [...t.camino]);
  const zona = puntos.map((p) => alrededor(...p, 46 * k, 26 * k)).reduce(unir);
  let centro: Punto = puntos[0] ?? [0, 0];
  return {
    objeto,
    nubes: [polvo],
    zona: () => zona,
    foco: () => ({ x: centro[0], alto: 0, z: centro[1], lado: 70 * k }),
    paso(ahora) {
      const t = Math.min(0.999, ahora / ms);
      const hallado = partes.findIndex(([, a]) => t < a);
      const i = hallado < 0 ? partes.length - 1 : hallado;
      const [aqui, parte] = [tramos[i], partes[i]];
      if (!aqui || !parte) return false;
      const u = tramo(parte[0], parte[1], t);
      const asoma = suave(tramo(0, 0.08, t)) * (1 - suave(tramo(0.94, 1, t)));
      const bolas: Bola[] = [];
      if (nave) {
        nave.visible = aqui.mar;
        if (aqui.mar) {
          centro = aqui.lugar(u);
          const sale = suave(tramo(0, 0.14, u)) * (1 - suave(tramo(0.88, 1, u)));
          nave.position.set(centro[0], 0.6 * k * Math.sin(ahora / 240), centro[1]);
          nave.rotation.set(0.05 * Math.sin(ahora / 300), aqui.rumbo(u), 0);
          nave.scale.setScalar(Math.max(0.001, k * 0.95 * sale));
        }
      }
      camiones.forEach((c, n) => {
        c.visible = !aqui.mar;
        if (aqui.mar) return;
        const cola = n / (CAMIONES - 1);
        const v = suave(tramo(0.22 * cola, 0.78 + 0.22 * cola, u));
        const [x, z] = aqui.lugar(v);
        if (n === 0) centro = [x, z];
        c.position.set(x, k * 0.5 * Math.abs(Math.sin(ahora / 55 + n)), z);
        c.rotation.y = aqui.rumbo(v);
        c.scale.setScalar(Math.max(0.001, k * 0.95 * asoma));
        for (let p = 0; p < POLVO / CAMIONES; p++) {
          const edad = (p + 1) / (POLVO / CAMIONES);
          const antes = v - (edad * 22 * k) / Math.max(1, aqui.total);
          if (antes <= 0 || v >= 1) continue;
          const [px, pz] = aqui.lugar(antes);
          bolas.push({
            x: px + k * (azar(p, n) - 0.5) * 9,
            y: k * 1.2,
            z: pz + k * (azar(n, p) - 0.5) * 6,
            radio: k * mezcla(1.6, 4.6, edad) * asoma,
            gasto: edad,
            tono: 0.8,
            semilla: azar(p, 7 + n),
          });
        }
      });
      polvo.pintar(bolas);
      return ahora < ms;
    },
    liberar() {
      taller.liberar();
      polvo.liberar();
    },
  };
}
