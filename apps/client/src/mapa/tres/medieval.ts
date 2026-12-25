// Los modelos del modo Reinos (ADR-0047): quince ciudades con su propio monumento, la muralla de los
// castillos, las miniaturas de la tropa, la nave y la serpiente. Propios y con formas sencillas (ADR-0010).
//
// Miniaturas y naves miran hacia +x; el sur (+z) es el lado que se ve de frente en el mapa.
import {
  BoxGeometry,
  Group,
  PlaneGeometry,
  Shape,
  ExtrudeGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Object3D,
} from "three";
import { cubierta, levantar } from "./modelos";
import { caja, claro, tubo, type Taller } from "./taller";

const PIEDRA = "#d8ccb1";
const SILLAR = "#b8a98a";
const CAL = "#f4ecd8";
const LADRILLO = "#c07a56";
const MADERA = "#a06d3c";
const OSCURA = "#5a3a20";
const TEJA = "#b9573a";
const PIZARRA = "#667584";
const ORO = "#efbd3c";
const PUERTA = "#3f2a18";
const ACERO = "#c3ccd2";
const PIEL = "#efc79c";
const CUERO = "#6b4a2d";

type Trio = readonly [number, number, number];

const bola = (r: number, w = 12, h = 9) => new SphereGeometry(r, w, h);

/** Tejado a dos aguas con la cumbrera a lo largo de x, apoyado en y = 0. */
function dosAguas(largo: number, alto: number, fondo: number): BufferGeometry {
  const s = new Shape();
  s.moveTo(-fondo / 2, 0);
  s.lineTo(fondo / 2, 0);
  s.lineTo(0, alto);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: largo, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-largo / 2, 0, 0);
  return g;
}

/** Una pieza de base cuadrada que acaba en punta. */
const punta = (lado: number, alto: number) => {
  const g = tubo(0.15, lado * 0.72, alto, 4);
  g.rotateY(Math.PI / 4);
  return g;
};

/** Casa: muros y tejado, con la cumbrera hacia el este (o hacia el sur con `giro`). */
function casa(
  t: Taller,
  en: Object3D,
  [x, z]: readonly [number, number],
  [w, h, d]: Trio,
  teja: string,
  o: { muro?: string; giro?: number; sube?: number } = {},
): void {
  const g = new Group();
  g.position.set(x, 0, z);
  g.rotation.y = o.giro ?? 0;
  en.add(g);
  t.pieza(g, caja(w, h, d), o.muro ?? CAL, [0, h / 2, 0]);
  t.pieza(g, dosAguas(w + 1.2, o.sube ?? d * 0.55, d + 1.2), teja, [0, h, 0]);
}

/** Torre redonda o cuadrada con su tejado en punta. */
function torre(
  t: Taller,
  en: Object3D,
  [x, z]: readonly [number, number],
  [r, h, tejado]: Trio,
  teja: string,
  o: { muro?: string; cuadrada?: boolean; abajo?: number } = {},
): void {
  const y0 = o.abajo ?? 0;
  const muro = o.muro ?? PIEDRA;
  if (o.cuadrada) {
    t.pieza(en, caja(r * 2, h, r * 2), muro, [x, y0 + h / 2, z]);
    if (tejado > 0) t.pieza(en, punta(r * 2.2, tejado), teja, [x, y0 + h + tejado / 2, z]);
  } else {
    t.pieza(en, tubo(r, r * 1.08, h, 10), muro, [x, y0 + h / 2, z]);
    if (tejado > 0)
      t.pieza(en, tubo(0.15, r * 1.28, tejado, 10), teja, [x, y0 + h + tejado / 2, z]);
  }
}

/** Hilera de almenas a lo largo de x. */
function almenas(
  t: Taller,
  en: Object3D,
  [x, y, z]: Trio,
  largo: number,
  muro: string,
  aLoAncho = false,
): void {
  const n = Math.max(2, Math.round(largo / 4.2));
  for (let i = 0; i < n; i++) {
    const d = ((i + 0.5) / n - 0.5) * largo;
    t.pieza(en, caja(2, 1.8, 2), muro, aLoAncho ? [x, y, z + d] : [x + d, y, z], {
      contorno: false,
    });
  }
}

/** Mástil con la bandera de quien manda; sin dueño, no hay bandera. */
function bandera(t: Taller, en: Object3D, [x, y, z]: Trio, dueno: string, k = 1): void {
  if (dueno === "") return;
  t.pieza(en, tubo(0.4 * k, 0.4 * k, 9 * k, 6), PUERTA, [x, y + 4.5 * k, z], { contorno: false });
  t.pieza(en, caja(7 * k, 4 * k, 0.5), claro(dueno), [x + 3.6 * k, y + 7 * k, z]);
}

const hueco = (t: Taller, en: Object3D, [x, y, z]: Trio, w = 2, h = 3) =>
  t.pieza(en, caja(w, h, 0.5), PUERTA, [x, y, z], { contorno: false });

/** Cúpula: media bola, o de bulbo (más alta y en punta). */
function cupula(
  t: Taller,
  en: Object3D,
  [x, y, z]: Trio,
  r: number,
  color: string,
  bulbo = false,
): void {
  const g = bola(r, 14, 10);
  if (bulbo) {
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) / r; // −1 abajo, 1 arriba
      const f = u > 0.1 ? 1 - 0.42 * ((u - 0.1) / 0.9) ** 0.8 : 1 - 0.18 * (0.1 - u);
      p.setXYZ(i, p.getX(i) * f, p.getY(i) + (u > 0.3 ? (u - 0.3) * r * 0.9 : 0), p.getZ(i) * f);
    }
    g.computeVertexNormals();
  }
  t.pieza(en, g, color, [x, y, z]);
}

/** Lo que distingue a cada ciudad, y las casas a su alrededor. */
const MONUMENTOS = {
  /** La torre blanca: un torreón con cuatro torrecillas. */
  londres(t, g, teja, dueno) {
    t.pieza(g, caja(15, 14, 13), CAL, [-2, 7, -5]);
    for (const [x, z] of [
      [-9.5, -11.5],
      [5.5, -11.5],
      [-9.5, 1.5],
      [5.5, 1.5],
    ] as const)
      torre(t, g, [x, z], [2.1, 17, 5], PIZARRA, { muro: CAL });
    almenas(t, g, [-2, 14.8, 1], 10, CAL);
    for (const x of [-6, -2, 2]) hueco(t, g, [x, 8, 1.7], 1.6, 3.4);
    casa(t, g, [12, 2], [8, 5, 7], teja);
    casa(t, g, [-14, 9], [8, 5, 7], teja, { giro: 0.3 });
    casa(t, g, [4, 11], [9, 5, 7], teja);
    bandera(t, g, [-2, 14, -5], dueno);
  },
  /** Catedral de dos torres con su rosetón y la aguja. */
  paris(t, g, teja, dueno) {
    casa(t, g, [-1, -7], [17, 11, 9], PIZARRA, { muro: PIEDRA, giro: Math.PI / 2, sube: 6 });
    for (const x of [-5.6, 3.6]) {
      t.pieza(g, caja(6, 19, 6), PIEDRA, [x, 9.5, 2]);
      hueco(t, g, [x, 14.5, 5.2], 2, 4.6);
      hueco(t, g, [x, 3, 5.2], 2.6, 5);
    }
    t.pieza(g, tubo(2.3, 2.3, 0.6, 14), "#4a6fa0", [-1, 10.4, 5], { giro: [Math.PI / 2, 0, 0] });
    t.pieza(g, punta(3, 11), PIZARRA, [-1, 21, -9]);
    casa(t, g, [13, -4], [8, 6, 7], teja, { giro: 0.2 });
    casa(t, g, [12, 7], [9, 5, 7], teja);
    casa(t, g, [-14, 6], [8, 5, 7], teja, { giro: -0.3 });
    bandera(t, g, [-5.6, 19, 2], dueno);
  },
  /** Alcázar: palacio largo entre torres con chapitel. */
  madrid(t, g, teja, dueno) {
    casa(t, g, [0, -5], [26, 10, 9], PIZARRA, { muro: LADRILLO, sube: 5 });
    for (const x of [-13, 13]) torre(t, g, [x, -3], [3.4, 14, 9], PIZARRA, { cuadrada: true });
    for (const x of [-6, 0, 6]) hueco(t, g, [x, 6, -0.3], 2.2, 3.2);
    t.pieza(g, caja(6, 8, 2), PIEDRA, [0, 4, 0.2]);
    hueco(t, g, [0, 3, 1.4], 3, 5);
    casa(t, g, [-10, 9], [9, 5, 7], teja, { giro: 0.15 });
    casa(t, g, [9, 10], [9, 5, 7], teja, { giro: -0.15 });
    bandera(t, g, [0, 14, -5], dueno);
  },
  /** El anfiteatro, con un lado más alto, y la cúpula detrás. */
  roma(t, g, teja, dueno) {
    const [cx, cz] = [-4, 3];
    for (const [r, h, y] of [
      [13, 6.4, 0],
      [12.4, 5.6, 6.4],
    ] as const) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        if (y > 0 && Math.sin(a) > 0.25) continue; // el piso alto, roto por delante
        const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r * 0.78];
        const giro: Trio = [0, Math.PI / 2 - a, 0];
        t.pieza(g, caja(6, h, 2.6), PIEDRA, [x, y + h / 2, z], { giro });
        t.pieza(g, caja(2.4, h * 0.62, 3), PUERTA, [x, y + h * 0.36, z], {
          ...{ giro, contorno: false },
        });
      }
    }
    t.pieza(g, tubo(10, 10, 0.8, 18), "#cdb27c", [cx, 0.4, cz], { contorno: false });
    t.pieza(g, caja(10, 9, 9), CAL, [13, 4.5, -7]);
    t.pieza(g, tubo(4.4, 4.8, 3, 12), CAL, [13, 10.5, -7]);
    cupula(t, g, [13, 12, -7], 4.6, PIZARRA);
    casa(t, g, [15, 7], [7, 5, 7], teja, { giro: 0.2 });
    bandera(t, g, [13, 15.6, -7], dueno);
  },
  /** Puerta de ladrillo entre dos torres gruesas. */
  berlin(t, g, teja, dueno) {
    for (const x of [-7.5, 7.5]) {
      torre(t, g, [x, 1], [4.6, 15, 10], PIZARRA, { muro: LADRILLO });
      hueco(t, g, [x, 10, 5.6], 1.6, 3.4);
    }
    casa(t, g, [0, 0], [11, 12, 6], teja, { muro: LADRILLO, sube: 5 });
    hueco(t, g, [0, 4, 3.3], 5, 8);
    casa(t, g, [-14, -8], [9, 6, 7], teja);
    casa(t, g, [13, -9], [10, 6, 7], teja);
    casa(t, g, [-1, -12], [10, 6, 7], teja);
    casa(t, g, [15, 8], [7, 5, 6], teja, { giro: 0.3 });
    bandera(t, g, [0, 16, 0], dueno);
  },
  /** Iglesia de madera de tejados encaramados. */
  estocolmo(t, g, teja, dueno) {
    const NEGRA = "#6e4a2c";
    for (const [w, h, y, sube] of [
      [17, 6, 0, 6],
      [11, 6, 8, 6],
      [6.4, 5, 16, 6],
    ] as const) {
      t.pieza(g, caja(w, h, w * 0.8), MADERA, [-2, y + h / 2, -4]);
      t.pieza(g, punta(w * 0.98, sube), NEGRA, [-2, y + h + sube / 2, -4]);
    }
    hueco(t, g, [-2, 2.6, 3], 3, 5);
    casa(t, g, [13, -4], [9, 5, 7], teja, { muro: "#c9854f" });
    casa(t, g, [-14, 6], [9, 5, 7], teja, { muro: "#c9854f", giro: 0.25 });
    casa(t, g, [7, 9], [10, 5, 7], teja, { muro: "#c9854f" });
    bandera(t, g, [-2, 26, -4], dueno, 0.9);
  },
  /** La gran cúpula sobre medias cúpulas. */
  constantinopla(t, g, teja, dueno) {
    t.pieza(g, caja(24, 8, 17), LADRILLO, [-1, 4, -4]);
    for (const x of [-10, 8]) cupula(t, g, [x, 8, -4], 6, ORO);
    t.pieza(g, tubo(8, 8.6, 5, 16), CAL, [-1, 10.4, -4]);
    cupula(t, g, [-1, 12.6, -4], 8.2, ORO);
    t.pieza(g, tubo(0.4, 0.4, 5, 6), ORO, [-1, 22.4, -4], { contorno: false });
    for (const x of [-9, -5, 3, 7]) hueco(t, g, [x, 4.4, 4.7], 1.8, 3.6);
    hueco(t, g, [-1, 3, 4.7], 3, 6);
    casa(t, g, [15, 6], [7, 5, 7], teja, { giro: 0.2 });
    casa(t, g, [-13, 10], [9, 5, 6], teja, { giro: -0.1 });
    bandera(t, g, [12, 8, -9], dueno);
  },
  /** Templo blanco de cúpulas doradas en bulbo. */
  kiev(t, g, teja, dueno) {
    t.pieza(g, caja(18, 11, 13), CAL, [-2, 5.5, -4]);
    for (const x of [-7, -2, 3]) hueco(t, g, [x, 5.6, 2.7], 1.8, 5);
    for (const [x, z, r, h] of [
      [-8.4, -8, 2.7, 4],
      [4.4, -8, 2.7, 4],
      [-8.4, 0, 2.7, 3],
      [4.4, 0, 2.7, 3],
      [-2, -4, 4.2, 6],
    ] as const) {
      t.pieza(g, tubo(r * 0.8, r * 0.8, h, 10), CAL, [x, 11 + h / 2, z]);
      cupula(t, g, [x, 11 + h + r * 0.7, z], r, ORO, true);
    }
    casa(t, g, [13, 1], [8, 5, 7], teja, { muro: MADERA });
    casa(t, g, [-14, 9], [8, 5, 6], teja, { muro: MADERA, giro: 0.2 });
    casa(t, g, [6, 10], [9, 5, 6], teja, { muro: MADERA });
    bandera(t, g, [14, 8, -9], dueno);
  },
  /** Una torre redonda, sola y muy alta. */
  dublin(t, g, teja, dueno) {
    torre(t, g, [-7, -5], [3.4, 23, 7], SILLAR, { muro: SILLAR });
    hueco(t, g, [-7, 18, -1.6], 1.4, 2.6);
    casa(t, g, [5, -3], [14, 7, 8], PIZARRA, { muro: SILLAR, sube: 6 });
    hueco(t, g, [5, 3, 1.3], 2.4, 5);
    casa(t, g, [-12, 9], [9, 5, 6], teja);
    casa(t, g, [8, 10], [9, 5, 6], teja, { giro: 0.15 });
    bandera(t, g, [12, 11, -3], dueno);
  },
  /** Iglesia de torres gemelas a la orilla del lago. */
  zurich(t, g, teja, dueno) {
    casa(t, g, [0, -7], [15, 9, 9], teja, { muro: SILLAR, giro: Math.PI / 2, sube: 6 });
    for (const x of [-4.8, 4.8]) {
      t.pieza(g, caja(5.4, 17, 5.4), SILLAR, [x, 8.5, 1]);
      hueco(t, g, [x, 12.6, 4], 1.8, 4);
      t.pieza(g, tubo(1.2, 3.4, 3, 8), PIZARRA, [x, 18.5, 1]);
      t.pieza(g, tubo(0.1, 1.3, 4, 8), PIZARRA, [x, 21.8, 1]);
    }
    hueco(t, g, [0, 3, 1.4], 3, 6);
    casa(t, g, [-14, 4], [8, 6, 7], teja, { giro: 0.2 });
    casa(t, g, [14, 5], [8, 6, 7], teja, { giro: -0.2 });
    bandera(t, g, [0, 14, -9], dueno);
  },
  /** El castillo real sobre su colina. */
  buda(t, g, teja, dueno) {
    const VERDE = "#8fa15f";
    t.pieza(g, tubo(12, 18, 6, 12), VERDE, [-2, 3, -3]);
    t.pieza(g, caja(18, 8, 8), CAL, [-2, 10, -4]);
    for (const x of [-7, -2, 3]) hueco(t, g, [x, 10.4, 0.2], 1.8, 3.4);
    t.pieza(g, dosAguas(19, 4, 9), "#5f8f7a", [-2, 14, -4]);
    t.pieza(g, tubo(4, 4.4, 4, 12), CAL, [-2, 18, -4]);
    cupula(t, g, [-2, 20, -4], 4.2, "#5f8f7a");
    casa(t, g, [14, 7], [8, 5, 7], teja, { giro: 0.2 });
    casa(t, g, [-12, 13], [9, 4.6, 5], teja);
    bandera(t, g, [-2, 23.4, -4], dueno);
  },
  /** La barbacana redonda de ladrillo, con sus torrecillas. */
  varsovia(t, g, teja, dueno) {
    t.pieza(g, tubo(11, 11.4, 10, 18), LADRILLO, [-1, 5, 1]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      torre(t, g, [-1 + Math.cos(a) * 10.4, 1 + Math.sin(a) * 9.6], [2.1, 13, 6], PIZARRA, {
        muro: LADRILLO,
      });
    }
    hueco(t, g, [-1, 3.6, 12.4], 4, 7);
    casa(t, g, [15, -8], [9, 6, 7], teja);
    casa(t, g, [-15, -8], [8, 6, 7], teja);
    casa(t, g, [15, 9], [7, 5, 6], teja, { giro: 0.2 });
    bandera(t, g, [-1, 10, 1], dueno, 1.2);
  },
  /** El templo de columnas sobre la roca. */
  atenas(t, g, teja, dueno) {
    const ROCA = "#b7a37c";
    t.pieza(g, tubo(15, 18, 5, 9), ROCA, [-1, 2.5, -3]);
    t.pieza(g, caja(22, 1.4, 12), CAL, [-1, 5.7, -3]);
    t.pieza(g, caja(16, 8, 6), PIEDRA, [-1, 10, -4], { contorno: false });
    for (const x of [-9.6, -5.4, -1.2, 3, 7.2])
      t.pieza(g, tubo(1, 1.15, 8.4, 8), CAL, [x + 0.2, 10.4, 1.8]);
    t.pieza(g, caja(22, 1.8, 12), CAL, [-1, 15.4, -3]);
    t.pieza(g, dosAguas(22, 4, 12), CAL, [-1, 16.3, -3]);
    casa(t, g, [14, 8], [8, 5, 6], teja, { giro: 0.2 });
    casa(t, g, [-12, 12], [8, 4.6, 5], teja, { giro: -0.1 });
    bandera(t, g, [13, 4, -8], dueno, 1.2);
  },
  /** Iglesia blanca de cascos de plata, tras su empalizada. */
  novgorod(t, g, teja, dueno) {
    t.pieza(g, caja(14, 13, 12), CAL, [-1, 6.5, -4]);
    for (const x of [-4.5, 2.5]) hueco(t, g, [x, 7, 2.2], 1.6, 6);
    for (const [x, z, r, h] of [
      [-5.6, -7.6, 2.4, 3.4],
      [3.6, -7.6, 2.4, 3.4],
      [-5.6, -0.4, 2.4, 2.4],
      [3.6, -0.4, 2.4, 2.4],
      [-1, -4, 3.6, 6],
    ] as const) {
      t.pieza(g, tubo(r * 0.8, r * 0.8, h, 10), CAL, [x, 13 + h / 2, z]);
      cupula(t, g, [x, 13 + h + r * 0.6, z], r, "#aebac2", true);
    }
    for (let i = 0; i < 9; i++)
      t.pieza(g, tubo(0.4, 1.5, 6, 6), MADERA, [-17 + i * 4.2, 3, 12 - Math.abs(i - 4) * 0.7]);
    casa(t, g, [13, 1], [8, 5, 7], teja, { muro: MADERA });
    casa(t, g, [-13, 1], [7, 5, 7], teja, { muro: MADERA });
    bandera(t, g, [13, 8, -9], dueno);
  },
  /** Alminar cuadrado y casas de azotea. */
  bugia(t, g, teja, dueno) {
    t.pieza(g, caja(5.6, 19, 5.6), "#e2bf8a", [-9, 9.5, -4]);
    t.pieza(g, caja(3.2, 5, 3.2), "#e2bf8a", [-9, 21.4, -4]);
    cupula(t, g, [-9, 24.4, -4], 2, "#4f9a8a");
    hueco(t, g, [-9, 14.4, -0.9], 1.8, 4);
    t.pieza(g, caja(17, 8, 11), CAL, [4, 4, -5]);
    cupula(t, g, [4, 8, -5], 5.2, "#4f9a8a");
    for (const x of [-1, 4, 9]) hueco(t, g, [x, 3.4, 0.8], 2.2, 5);
    for (const [x, z, w, h] of [
      [-13, 8, 8, 5],
      [-3, 10, 8, 6],
      [8, 10, 9, 5],
    ] as const) {
      t.pieza(g, caja(w, h, 6.4), CAL, [x, h / 2, z]);
      t.pieza(g, caja(w - 1.6, 0.6, 4.8), teja, [x, h + 0.2, z], { contorno: false });
    }
    bandera(t, g, [12, 8, -7], dueno);
  },
} satisfies Record<string, (t: Taller, g: Object3D, teja: string, dueno: string) => void>;

export type Monumento = keyof typeof MONUMENTOS;
export const esMonumento = (x: string): x is Monumento => Object.hasOwn(MONUMENTOS, x);

/** Lo que rodea la muralla: medio ancho, y hasta dónde llega por el norte y por el sur. */
const MURO = { x: 19, norte: -14, sur: 15, alto: 7 };

/** Un lado de la muralla ya levantado hasta `sube` (0 a 1): así se ve crecer cuando se construye. */
export function muralla(t: Taller, g: Object3D, dueno: string): Object3D[] {
  const { x, norte, sur, alto } = MURO;
  const teja = dueno === "" ? PIZARRA : claro(dueno);
  const trozos: Object3D[] = [];
  const trozo = () => {
    const o = new Group();
    g.add(o);
    trozos.push(o);
    return o;
  };
  const fondo = trozo();
  t.pieza(fondo, caja(x * 2, alto, 2.6), PIEDRA, [0, alto / 2, norte]);
  almenas(t, fondo, [0, alto + 0.8, norte], x * 2 - 6, PIEDRA);
  for (const lado of [-1, 1]) {
    const o = trozo();
    t.pieza(o, caja(2.6, alto, sur - norte), PIEDRA, [x * lado, alto / 2, (sur + norte) / 2]);
    almenas(t, o, [x * lado, alto + 0.8, (sur + norte) / 2], sur - norte - 6, PIEDRA, true);
  }
  const frente = trozo();
  for (const lado of [-1, 1]) {
    t.pieza(frente, caja(x - 4, alto, 2.6), PIEDRA, [((x + 4) / 2) * lado, alto / 2, sur]);
    almenas(t, frente, [((x + 4) / 2) * lado, alto + 0.8, sur], x - 9, PIEDRA);
  }
  // La puerta, con su rastrillo.
  t.pieza(frente, caja(11, 10.5, 4), PIEDRA, [0, 5.25, sur]);
  almenas(t, frente, [0, 11.3, sur + 0.6], 10, PIEDRA);
  t.pieza(frente, caja(5.4, 7, 0.6), PUERTA, [0, 3.5, sur + 2.1], { contorno: false });
  for (const [lx, z] of [
    [-1, norte],
    [1, norte],
    [-1, sur],
    [1, sur],
  ] as const)
    torre(t, trozo(), [x * lx, z], [3.6, 12.5, 7.5], teja);
  return trozos;
}

/** Una fortaleza en campo abierto: el torreón que va dentro de la muralla. */
function torreon(t: Taller, g: Object3D, dueno: string): void {
  const teja = dueno === "" ? TEJA : claro(dueno);
  t.pieza(g, caja(13, 17, 12), PIEDRA, [0, 8.5, -3]);
  almenas(t, g, [0, 17.9, 2.6], 12, PIEDRA);
  almenas(t, g, [0, 17.9, -8.6], 12, PIEDRA);
  hueco(t, g, [-3, 11, 3.2], 1.6, 3.4);
  hueco(t, g, [3, 11, 3.2], 1.6, 3.4);
  casa(t, g, [-11.5, 5], [7, 5, 6], teja);
  casa(t, g, [11.5, 5], [7, 5, 6], teja);
  bandera(t, g, [0, 17, -3], dueno, 1.25);
}

/** Lo que está girada una ciudad sobre el mapa. */
export const GIRO_CIUDAD = 0.24;

/**
 * Una ciudad (`null`: solo la fortaleza), con su muralla si es un castillo. Devuelve lo de dentro y los
 * trozos de la muralla, para poder levantarla poco a poco.
 */
export function ciudad(
  t: Taller,
  en: Object3D,
  monumento: Monumento | null,
  dueno: string,
  amurallada: boolean,
): { dentro: Group; trozos: Object3D[] } {
  const dentro = new Group();
  en.add(dentro);
  if (monumento) MONUMENTOS[monumento](t, dentro, dueno === "" ? TEJA : claro(dueno), dueno);
  else torreon(t, dentro, dueno);
  if (!amurallada) return { dentro, trozos: [] };
  dentro.scale.setScalar(0.84);
  dentro.position.z = -0.5;
  return { dentro, trozos: muralla(t, en, dueno) };
}

// --- La tropa, como figuras de tablero ---

/**
 * Las figuras se aplastan de norte a sur: en un mapa visto desde arriba solo se les vería el casco. Va en
 * un grupo por fuera del que las gira.
 */
export const APLASTADA = 0.56;

/** La peana de la figura, del color de quien la manda. */
function peana(t: Taller, g: Object3D, color: string, r = 8.6): void {
  t.pieza(g, tubo(r, r + 0.5, 2.2, 20), claro(color), [0, 1.1, 0]);
}

/** Piernas, cuerpo y cabeza de quien va a pie. */
function cuerpo(t: Taller, g: Object3D, color: string): void {
  for (const z of [-2.1, 2.1]) t.pieza(g, caja(2.8, 6, 2.8), CUERO, [0, 5, z]);
  t.pieza(g, tubo(3.1, 4.9, 9, 10), claro(color), [0, 11.4, 0]);
  t.pieza(g, tubo(4.3, 4.3, 1.4, 10), OSCURA, [0, 10, 0], { contorno: false });
  t.pieza(g, bola(3.5), PIEL, [0.3, 18.8, 0]);
}

function lacayo(t: Taller, g: Object3D, color: string): void {
  peana(t, g, color);
  cuerpo(t, g, color);
  // Casco de ala.
  t.pieza(g, tubo(4.7, 4.9, 0.8, 14), ACERO, [0, 20.8, 0]);
  t.pieza(g, tubo(1.6, 3.7, 3.4, 12), ACERO, [0, 22.8, 0]);
  // Escudo redondo en un brazo y lanza en el otro.
  t.pieza(g, tubo(4.6, 4.6, 1, 14), CAL, [3.6, 11.4, 4.4], { giro: [1.15, 0, -0.5] });
  t.pieza(g, tubo(1.9, 1.9, 1.3, 10), claro(color), [3.8, 11.4, 4.7], {
    ...{ giro: [1.15, 0, -0.5] as Trio, contorno: false },
  });
  t.pieza(g, caja(4.6, 2.2, 2.2), claro(color), [2.4, 13.4, -4.4]);
  t.pieza(g, tubo(0.6, 0.6, 28, 7), MADERA, [4.8, 15.4, -5]);
  t.pieza(g, tubo(0.05, 1.5, 4.6, 6), ACERO, [4.8, 31.4, -5]);
}

function arquero(t: Taller, g: Object3D, color: string): void {
  peana(t, g, color);
  cuerpo(t, g, color);
  // Capucha en punta.
  t.pieza(g, tubo(0.3, 3.9, 7, 10), claro(color), [-1.2, 22.8, 0], { giro: [0, 0, 0.26] });
  t.pieza(g, tubo(3.3, 4.7, 2.4, 10), claro(color), [-0.3, 15.8, 0], { contorno: false });
  // Arco tensado, la flecha y el carcaj a la espalda.
  t.pieza(g, new TorusGeometry(9, 0.75, 6, 14, Math.PI), MADERA, [4.2, 14, 3.4], {
    giro: [0, 0, -Math.PI / 2],
  });
  t.pieza(g, tubo(0.28, 0.28, 18, 5), CAL, [4.2, 14, 3.4], { contorno: false });
  t.pieza(g, tubo(0.42, 0.42, 15, 6), OSCURA, [6.6, 14, 3.4], { giro: [0, 0, Math.PI / 2] });
  t.pieza(g, tubo(0.05, 1.2, 3, 6), ACERO, [15, 14, 3.4], { giro: [0, 0, -Math.PI / 2] });
  t.pieza(g, caja(9, 2.1, 2.1), claro(color), [6, 13.8, 2.6]);
  t.pieza(g, tubo(1.8, 1.4, 9, 8), CUERO, [-4.8, 14.4, -1.4], { giro: [0, 0, 0.35] });
}

function caballeria(t: Taller, g: Object3D, color: string): void {
  peana(t, g, color, 11);
  const PELO = "#a9744a";
  for (const [x, z] of [
    [-5.8, -2.4],
    [-5, 2.6],
    [5.6, -2.4],
    [6.6, 2.6],
  ] as const)
    t.pieza(g, caja(2.2, 8.6, 2.2), PELO, [x, 6, z]);
  t.pieza(g, tubo(3.8, 4.2, 15, 10), PELO, [0, 13, 0], { giro: [0, 0, Math.PI / 2] });
  // Gualdrapa del color de su casa, con cenefa clara.
  t.pieza(g, caja(10.6, 7.4, 9), claro(color), [-1.4, 13, 0]);
  t.pieza(g, caja(11, 1.4, 9.4), CAL, [-1.4, 9.8, 0], { contorno: false });
  t.pieza(g, tubo(2.1, 3.4, 9.4, 9), PELO, [8.4, 18, 0], { giro: [0, 0, -0.55] });
  t.pieza(g, caja(7, 3.6, 3.4), PELO, [13, 21.4, 0], { giro: [0, 0, -0.5] });
  t.pieza(g, tubo(0.2, 0.9, 2.6, 5), PELO, [10.6, 24.4, 0]);
  t.pieza(g, caja(1.8, 9, 1.2), OSCURA, [6.6, 20, 0], { giro: [0, 0, -0.55], contorno: false });
  t.pieza(g, tubo(0.5, 1.6, 9, 7), OSCURA, [-9, 12.6, 0], { giro: [0, 0, -0.45] });
  // El caballero, con yelmo, penacho y la lanza en alto con su pendón.
  t.pieza(g, tubo(2.9, 3.6, 8, 9), ACERO, [-1.6, 20.4, 0]);
  t.pieza(g, tubo(2.9, 3, 5, 10), ACERO, [-1.4, 27, 0]);
  t.pieza(g, caja(0.6, 1, 3.8), PUERTA, [1.5, 27.4, 0], { contorno: false });
  t.pieza(g, tubo(0.2, 1.6, 4.6, 7), claro(color), [-2, 31.4, 0], { giro: [0, 0, 0.3] });
  t.pieza(g, tubo(0.65, 0.75, 26, 7), MADERA, [5.6, 26, -4.2], { giro: [0, 0, -0.42] });
  t.pieza(g, tubo(0.05, 1.4, 4.4, 6), ACERO, [11.8, 39.8, -4.2], { giro: [0, 0, -0.42] });
  t.pieza(g, caja(6.4, 3.6, 0.5), claro(color), [6.4, 35.4, -4.4], { giro: [0, 0, -0.42] });
  // El escudo cuelga a su lado, con el color de su casa.
  t.pieza(g, tubo(3.3, 3.3, 1, 12), CAL, [-2.4, 17.6, 4.8], { giro: [1.35, 0, -0.2] });
  t.pieza(g, tubo(2, 2, 1.3, 12), claro(color), [-2.4, 17.7, 4.9], {
    ...{ giro: [1.35, 0, -0.2] as Trio, contorno: false },
  });
}

export interface Catapulta {
  /** El brazo gira en su eje: en reposo, `BRAZO_ATRAS`; al soltar, `BRAZO_ARRIBA`. */
  brazo: Group;
  /** La piedra de la cuchara. */
  piedra: Object3D;
}
export const BRAZO_ATRAS = 0.28;
export const BRAZO_ARRIBA = -1.35;

export function catapulta(t: Taller, g: Object3D, color: string, conPeana = true): Catapulta {
  if (conPeana) peana(t, g, color, 12);
  const y = conPeana ? 2 : 0;
  for (const z of [-5, 5]) {
    t.pieza(g, caja(22, 2.4, 2), MADERA, [0, y + 4, z]);
    t.pieza(g, caja(2, 12, 1.8), MADERA, [1.4, y + 9, z], { giro: [0, 0, 0.35] });
    t.pieza(g, caja(2, 12, 1.8), MADERA, [5.4, y + 9, z], { giro: [0, 0, -0.35] });
    for (const x of [-7.6, 7.6]) {
      const giro: Trio = [Math.PI / 2, 0, 0];
      const fuera = z > 0 ? z + 1.9 : z - 1.9;
      t.pieza(g, tubo(3.5, 3.5, 1.6, 12), "#c79a60", [x, y + 3.4, fuera], { giro });
      t.pieza(g, tubo(1.1, 1.1, 1.9, 8), OSCURA, [x, y + 3.4, fuera], { giro, contorno: false });
    }
  }
  for (const x of [-9, 9]) t.pieza(g, caja(2, 2, 10), MADERA, [x, y + 4.2, 0]);
  t.pieza(g, tubo(1.1, 1.1, 12.4, 8), OSCURA, [3.4, y + 13.6, 0], { giro: [Math.PI / 2, 0, 0] });
  // El brazo, con contrapeso delante y cuchara detrás.
  const brazo = new Group();
  brazo.position.set(3.4, y + 13.6, 0);
  brazo.rotation.z = BRAZO_ATRAS;
  g.add(brazo);
  t.pieza(brazo, caja(23, 1.8, 1.8), MADERA, [-6.4, 0, 0]);
  t.pieza(brazo, caja(4.6, 5, 5.4), claro(color), [5.2, -1.4, 0]);
  t.pieza(brazo, tubo(3.1, 1.9, 2, 10), OSCURA, [-17, 1.4, 0]);
  const piedra = t.pieza(brazo, bola(2.5, 8, 6), SILLAR, [-17, 3.6, 0]);
  return { brazo, piedra };
}

export type Miniatura = "lacayo" | "arquero" | "caballeria" | "asedio";

export function miniatura(t: Taller, que: Miniatura, color: string): Group {
  const g = new Group();
  if (que === "lacayo") lacayo(t, g, color);
  else if (que === "arquero") arquero(t, g, color);
  else if (que === "caballeria") caballeria(t, g, color);
  else catapulta(t, g, color);
  return g;
}

/** Una nave de vela con los colores de quien embarca; la proa hacia +x y el agua en y = 0. */
export function nao(t: Taller, color: string): Group {
  const g = new Group();
  t.pieza(g, levantar(cubierta(0.86), 7, 0.6), MADERA, [0, -1, 0]);
  t.pieza(g, levantar(cubierta(0.78), 0.6), "#c79a60", [0.6, 5.8, 0], { contorno: false });
  t.pieza(g, caja(9, 5, 9.4), MADERA, [-14, 8, 0]);
  t.pieza(g, caja(9.4, 1, 9.8), OSCURA, [-14, 10.8, 0], { contorno: false });
  t.pieza(g, caja(6, 3.4, 6.6), MADERA, [13.4, 7.6, 0]);
  // Los escudos de la borda.
  for (let i = 0; i < 5; i++)
    for (const z of [-6.4, 6.4])
      t.pieza(g, tubo(1.7, 1.7, 0.8, 10), i % 2 ? CAL : claro(color), [-6.4 + i * 3.7, 5.4, z], {
        giro: [Math.PI / 2, 0, 0],
      });
  t.pieza(g, tubo(0.7, 0.9, 33, 8), OSCURA, [1, 21, 0]);
  // La vela, hinchada, a franjas y braceada para que se vea también de costado.
  const aparejo = new Group();
  aparejo.position.set(1, 0, 0);
  aparejo.rotation.y = -0.85;
  g.add(aparejo);
  t.pieza(aparejo, tubo(0.6, 0.6, 24, 7), OSCURA, [0.6, 33, 0], { giro: [Math.PI / 2, 0, 0] });
  const FRANJAS = 5;
  for (let i = 0; i < FRANJAS; i++) {
    const ancho = 23 / FRANJAS;
    const v = new BoxGeometry(0.7, 20, ancho, 1, 8, 3);
    const p = v.getAttribute("position");
    for (let j = 0; j < p.count; j++) {
      const z = p.getZ(j) + (i - (FRANJAS - 1) / 2) * ancho;
      const u = (p.getY(j) + 10) / 20;
      const panza = 7 * Math.sin(Math.PI * Math.min(1, u * 1.04 + 0.02)) * (1 - (z / 15) ** 2);
      p.setXYZ(j, p.getX(j) + panza, p.getY(j), z);
    }
    v.computeVertexNormals();
    t.pieza(aparejo, v, i % 2 ? claro(color) : CAL, [1, 22.4, 0]);
  }
  t.pieza(g, caja(7, 2.6, 0.5), claro(color), [-2.8, 37, 0]);
  return g;
}

/** Una serpiente marina: tres lomos que asoman y la cabeza. */
export function serpiente(t: Taller): Group {
  const g = new Group();
  const VERDE = "#7f9a5a";
  for (const [x, r, gordo] of [
    [-20, 5, 1.9],
    [-6, 7.4, 2.8],
    [9, 7, 3],
  ] as const)
    t.pieza(g, new TorusGeometry(r, gordo, 8, 14, Math.PI), VERDE, [x, -0.6, 0]);
  t.pieza(g, tubo(2.2, 3.2, 15, 9), VERDE, [21, 6, 0], { giro: [0, 0, -0.16] });
  t.pieza(g, caja(9, 5, 5), VERDE, [25, 14.4, 0], { giro: [0, 0, -0.14] });
  t.pieza(g, tubo(0.2, 1, 4, 6), ORO, [21, 18, 1.4], { giro: [0, 0, 0.5] });
  t.pieza(g, bola(1, 8, 6), PUERTA, [26, 16, 2.6], { contorno: false });
  for (const x of [-6, 9]) t.pieza(g, punta(3, 4), ORO, [x, 9.4, 0]);
  return g;
}

/** Dónde está cada árbol de un grupo (x, z) y cuánto mide. */
const CORROS: readonly (readonly Trio[])[] = [
  [
    [-9, -4, 0.95],
    [1, -7, 1.15],
    [10, -3, 0.9],
    [-3, 4, 1.05],
    [7, 6, 0.8],
  ],
  [
    [-6, -5, 1.1],
    [5, -4, 0.95],
    [-1, 5, 0.85],
  ],
  [
    [-10, 2, 0.85],
    [-2, -6, 1],
    [8, -5, 1.15],
    [3, 4, 0.9],
  ],
];

/** Un grupo de árboles, en verdes de acuarela. */
export function bosque(t: Taller, en: Object3D, especie: string, cual: number): void {
  (CORROS[cual] ?? CORROS[0] ?? []).forEach(([x, z, k], i) => {
    const a = new Group();
    a.position.set(x, 0, z);
    a.scale.setScalar(k);
    a.rotation.y = i * 1.3;
    en.add(a);
    if (especie === "abetos") {
      const verde = ["#76905c", "#6b8757", "#829a62"][i % 3] ?? "#76905c";
      t.pieza(a, tubo(0.9, 1.1, 4, 6), OSCURA, [0, 2, 0]);
      t.pieza(a, tubo(1.4, 5.4, 7, 8), verde, [0, 6, 0]);
      t.pieza(a, tubo(1, 4.3, 6.4, 8), verde, [0, 10.6, 0]);
      t.pieza(a, tubo(0.1, 3.1, 6, 8), verde, [0, 15, 0]);
    } else if (especie === "robles") {
      const verde = ["#98a45c", "#8a9a56", "#a5ab66"][i % 3] ?? "#98a45c";
      t.pieza(a, tubo(1, 1.4, 6, 6), OSCURA, [0, 3, 0]);
      t.pieza(a, new SphereGeometry(5.2, 7, 5), verde, [0, 9.4, 0]);
      t.pieza(a, new SphereGeometry(3.6, 7, 5), verde, [2.6, 7.4, 2.4]);
      t.pieza(a, new SphereGeometry(3.4, 7, 5), verde, [-3, 7.8, 1.4]);
    } else {
      t.pieza(a, tubo(0.8, 1.3, 13, 6), MADERA, [0.6, 6.5, 0], { giro: [0, 0, -0.09] });
      for (let h = 0; h < 6; h++) {
        const g = (h / 6) * Math.PI * 2;
        const hoja = caja(7, 0.7, 2);
        hoja.translate(3.4, 0, 0);
        t.pieza(a, hoja, h % 2 ? "#8b9b4e" : "#7b8f49", [1.2, 13, 0], { giro: [0, g, -0.42] });
      }
    }
  });
}

/** Un trozo de mar que tapa lo que queda bajo el agua en las estampas. */
export const lamina = (lado: number) => {
  const g = new PlaneGeometry(lado, lado);
  g.rotateX(-Math.PI / 2);
  return g;
};
