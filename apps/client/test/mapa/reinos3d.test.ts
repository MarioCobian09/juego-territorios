// El mapa de Reinos en 3D (ADR-0047): sin pintarlo, dónde está cada cosa en cada momento.
import { Group, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import { cabe as cabeBosque, type Arbolado } from "../../src/mapa/arboles";
import { sitioBase } from "../../src/mapa/bases";
import type { Zona } from "../../src/mapa/tres/actos";
import {
  CAEN_PIEDRAS,
  actoAsedio,
  actoMarcha,
  actoObra,
  recorrido,
  reparto,
} from "../../src/mapa/tres/actosReinos";
import {
  bosque,
  ciudad,
  esMonumento,
  miniatura,
  nao,
  serpiente,
} from "../../src/mapa/tres/medieval";
import { ALZADO, crearTaller } from "../../src/mapa/tres/taller";
import { CIUDADES } from "../../src/sesion/comun/reinos";
import { ARBOLEDA } from "../../src/ui/reinos/arboleda";
import { monumentoDe } from "../../src/ui/reinos/marcas";

type Punto = readonly [number, number];
const cabe = (z: Zona, x: number, alto: number, y: number) =>
  x >= z.x0 && x <= z.x1 && y - alto * ALZADO >= z.y0 && y - alto * ALZADO <= z.y1;
const hijo = (o: Object3D, i: number) => o.children[i] as Object3D;

describe("la marcha", () => {
  it("recorre su camino a paso constante y mira hacia donde va", () => {
    const { total, lugar, rumbo } = recorrido([
      [0, 0],
      [100, 0],
      [100, 300],
    ]);
    expect(total).toBe(400);
    expect(lugar(0)).toEqual([0, 0]);
    expect(lugar(0.25)).toEqual([100, 0]);
    expect(lugar(0.625)).toEqual([100, 150]);
    expect(lugar(2)).toEqual([100, 300]);
    expect(rumbo(0.1)).toBeCloseTo(0);
    expect(rumbo(0.8)).toBeCloseTo(-Math.PI / 2); // hacia el sur
  });

  it("reparte el tiempo por lo que mide cada tramo, y ninguno es un parpadeo", () => {
    const partes = reparto([
      { mar: false, largo: 2 },
      { mar: true, largo: 300 },
      { mar: false, largo: 60 },
    ]);
    expect(partes[0]?.[0]).toBe(0);
    expect(partes.at(-1)?.[1]).toBe(1);
    partes.slice(1).forEach(([de], i) => expect(de).toBe(partes[i]?.[1]));
    const dura = partes.map(([de, a]) => a - de);
    expect(dura[0]).toBeGreaterThan(0.04);
    expect(dura[1]).toBeGreaterThan(dura[2] ?? 1);
  });

  it("va a saltos por tierra, embarca en el mar y llega a su destino sin salirse del lienzo", () => {
    const camino = [
      {
        mar: false,
        camino: [
          [0, 0],
          [60, 0],
        ] as Punto[],
      },
      {
        mar: true,
        camino: [
          [60, 0],
          [200, 40],
        ] as Punto[],
      },
      {
        mar: false,
        camino: [
          [200, 40],
          [260, 40],
        ] as Punto[],
      },
    ];
    const acto = actoMarcha({
      ...{ tropa: ["caballeria", "lacayo"], color: "#cc3333", tramos: camino, ms: 1000 },
      k: () => 1,
    });
    const [jinete, nave] = [hijo(acto.objeto, 0), hijo(acto.objeto, 2)];
    let salta = 0;
    let navega = 0;
    for (let ms = 0; ms < 1000; ms += 10) {
      expect(acto.paso(ms)).toBe(true);
      expect(jinete.visible).toBe(!nave.visible);
      const v = nave.visible ? nave : jinete;
      if (nave.visible) navega++;
      else salta = Math.max(salta, jinete.position.y);
      expect(cabe(acto.zona(), v.position.x, v.position.y, v.position.z)).toBe(true);
    }
    expect(salta).toBeGreaterThan(5);
    expect(navega).toBeGreaterThan(30);
    acto.paso(998);
    expect(Math.hypot(jinete.position.x - 260, jinete.position.z - 40)).toBeLessThan(12);
    expect(acto.paso(1001)).toBe(false);
    acto.liberar();
  });
});

describe("el asalto y las obras", () => {
  it("las piedras vuelan en arco y caen en el objetivo cuando cambia el tablero", () => {
    const acto = actoAsedio({
      ...{ a: [100, 100] as Punto, b: [300, 160] as Punto, color: "#cc3333" },
      ...{ piedras: [true], ms: 1000, k: 1 },
    });
    const piedra = hijo(acto.objeto, 1);
    acto.paso(100);
    expect(piedra.visible).toBe(false); // aún está en la cuchara
    acto.paso(400);
    expect(piedra.visible).toBe(true);
    expect(piedra.position.y).toBeGreaterThan(40);
    acto.paso(1000 * CAEN_PIEDRAS - 1);
    expect(Math.hypot(piedra.position.x - 300, piedra.position.z - 160)).toBeLessThan(5);
    acto.paso(1000 * CAEN_PIEDRAS + 1);
    expect(piedra.visible).toBe(false);
    expect(acto.foco()).toMatchObject({ x: 300, z: 160 });
    expect(acto.paso(1001)).toBe(false);
    acto.liberar();
  });

  it.each(["", "paris"])("la muralla sube del suelo y acaba en su sitio («%s»)", (monumento) => {
    const obra = { p: [50, 50] as Punto, k: 1, monumento, color: "#cc3333", ms: 1000 };
    const acto = actoObra(obra);
    const alto = () => {
      acto.objeto.updateMatrixWorld(true);
      let y = 0;
      hijo(acto.objeto, 0).traverse((o) => (y += o.matrixWorld.elements[13] ?? 0));
      return y;
    };
    acto.paso(150);
    const antes = alto();
    acto.paso(999);
    expect(alto()).toBeGreaterThan(antes);
    expect(acto.paso(1001)).toBe(false);
    acto.liberar();
  });
});

describe("modelos", () => {
  it("todas las ciudades del modo tienen su monumento, y cada modelo se puede construir", () => {
    const taller = crearTaller();
    for (const { territorio } of CIUDADES) {
      const m = monumentoDe(territorio);
      expect(esMonumento(m), territorio).toBe(true);
      const g = new Group();
      const sola = ciudad(taller, g, esMonumento(m) ? m : null, "#cc3333", false);
      expect(sola.dentro.children.length, m).toBeGreaterThan(2);
      expect(sola.trozos).toEqual([]);
    }
    expect(ciudad(taller, new Group(), null, "#cc3333", true).trozos.length).toBeGreaterThan(6);
    for (const u of ["lacayo", "arquero", "caballeria", "asedio"] as const)
      expect(miniatura(taller, u, "#cc3333").children.length).toBeGreaterThan(0);
    expect(nao(taller, "#cc3333").children.length).toBeGreaterThan(4);
    expect(serpiente(taller).children.length).toBeGreaterThan(4);
    for (const especie of ["robles", "abetos", "palmeras"])
      for (const cual of [0, 1, 2]) {
        const g = new Group();
        bosque(taller, g, especie, cual);
        expect(g.children.length, especie).toBeGreaterThan(1);
      }
    taller.liberar();
  });
});

describe("dónde va cada cosa", () => {
  it("la ciudad se construye cerca de la de verdad si cabe, y nunca en el mar", () => {
    const tierra = (x: number) => x < 560;
    const lejos = ([x, y]: Punto, [a, b]: Punto) => Math.hypot(x - a, y - b);
    const real: Punto = [540, 540];
    const libre = sitioBase([500, 500], [], [16, 14], 0.6, tierra);
    const suya = sitioBase([500, 500], [], [16, 14], 0.6, tierra, { cerca: real });
    expect(lejos(suya, real)).toBeLessThan(lejos(libre, real));
    expect(suya[0]).toBeLessThan(560);
  });

  it("un bosque que tapa a la tropa o se sale a la mar no se dibuja", () => {
    const a: Arbolado = { x: 100, y: 100, que: "robles-0", k: 1 };
    const todo = () => true;
    expect(cabeBosque(a, [], todo)).toBe(true);
    expect(cabeBosque(a, [{ x: 110, y: 100, mw: 20, mh: 10 }], todo)).toBe(false);
    expect(cabeBosque(a, [{ x: 180, y: 100, mw: 20, mh: 10 }], todo)).toBe(true);
    expect(cabeBosque(a, [], (x) => x < 108)).toBe(false);
  });

  it("los bosques son siempre los mismos y no se amontonan", () => {
    expect(ARBOLEDA.length).toBeGreaterThan(90);
    for (const [i, a] of ARBOLEDA.entries())
      for (const b of ARBOLEDA.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(18);
  });
});

describe("imágenes", () => {
  it("ninguna se guarda como `blob:`: el servidor no las deja pasar (SPEC-ARQ-004 §1)", () => {
    const fuentes = import.meta.glob<string>("../../src/**/*.{ts,tsx}", {
      ...{ eager: true, query: "?raw", import: "default" },
    });
    expect(Object.keys(fuentes).length).toBeGreaterThan(100);
    const malas = Object.entries(fuentes).filter(([, s]) => s.includes("createObjectURL"));
    expect(malas.map(([f]) => f)).toEqual([]);
  });
});
