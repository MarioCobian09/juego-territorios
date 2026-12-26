import { describe, expect, it } from "vitest";
import type { Object3D } from "three";
import { crearCapaInsignias } from "../../src/mapa/insignias";
import {
  actoArmar,
  actoBarco,
  actoMisil,
  actoPlaca,
  actoRotura,
  type Zona,
} from "../../src/mapa/tres/actos";
import { actoAvion, actoConvoy } from "../../src/mapa/tres/actosTropas";
import { ALZADO } from "../../src/mapa/tres/taller";

// Lo que pasa en 3D sobre el mapa (ADR-0046): sin pintarlo, dónde está cada cosa en cada momento.

const cabe = (z: Zona, x: number, alto: number, y: number) =>
  x >= z.x0 && x <= z.x1 && y - alto * ALZADO >= z.y0 && y - alto * ALZADO <= z.y1;
const primero = (o: Object3D) => o.children[0] as Object3D;

describe("actos en 3D", () => {
  it("el misil despega del arsenal hacia arriba y cae justo en su objetivo", () => {
    const acto = actoMisil({
      ...{ a: [100, 200], ka: 0.5, b: [400, 120], k: 1, color: "#3366cc" },
      ...{ vueloMs: 1000, explosionMs: 500, vuelta: 0 },
    });
    const misil = primero(acto.objeto);
    acto.paso(0);
    expect([misil.position.x, misil.position.z]).toEqual([100, 200]);
    acto.paso(120);
    expect(misil.position.y).toBeGreaterThan(5); // sube antes de avanzar
    expect(misil.position.x - 100).toBeLessThan(misil.position.y);
    let cima = 0;
    for (let ms = 0; ms < 1000; ms += 25) {
      expect(acto.paso(ms)).toBe(true);
      const { x, y, z } = misil.position;
      cima = Math.max(cima, y);
      expect(cabe(acto.zona(), x, y, z)).toBe(true); // nunca se sale del lienzo
    }
    expect(cima).toBeGreaterThan(80);
    acto.paso(999);
    expect(misil.position.x).toBeCloseTo(400, -1);
    expect(misil.position.y).toBeLessThan(6);
    acto.paso(1001);
    expect(misil.visible).toBe(false); // ya es una explosión
    expect(acto.foco()).toMatchObject({ x: 400, z: 120 });
    expect(acto.paso(1500)).toBe(false);
    acto.liberar();
  });

  it("el barco se para antes de tocar tierra, queda en calma y se va cuando lo retiran", () => {
    const camino = Array.from({ length: 50 }, (_, i) => [i * 6, 40] as const);
    const acto = actoBarco({
      ...{ camino, largo: 294, color: "#cc3333", viajeMs: 1000, k: () => 1, vuelta: 0 },
    });
    const barco = primero(acto.objeto);
    acto.paso(0);
    expect(barco.position.x).toBeCloseTo(0);
    expect(acto.calma?.()).toBe(false);
    acto.paso(5000);
    expect(barco.position.x).toBeGreaterThan(240);
    expect(barco.position.x + 27).toBeLessThan(294); // la proa no pisa la costa
    expect(acto.calma?.()).toBe(true);
    acto.irse();
    expect(acto.paso(5100)).toBe(true);
    expect(acto.paso(5400)).toBe(false);
    acto.liberar();
  });

  it("el avión sale de la pista, vuela y toma tierra en su destino", () => {
    const acto = actoAvion({
      ...{ a: [100, 200], b: [500, 100], k: 1, color: "#3366cc", ms: 1000, vuelta: 0 },
    });
    const avion = primero(acto.objeto);
    let cima = 0;
    for (let ms = 0; ms < 1000; ms += 25) {
      expect(acto.paso(ms)).toBe(true);
      const { x, y, z } = avion.position;
      cima = Math.max(cima, y);
      expect(cabe(acto.zona(), x, y, z)).toBe(true);
    }
    expect(cima).toBeGreaterThan(60);
    acto.paso(999);
    expect(avion.position.x).toBeCloseTo(500, -1);
    expect(avion.position.y).toBeLessThan(2);
    expect(acto.paso(1000)).toBe(false);
    acto.liberar();
  });

  it("si vuela por el borde del mapa, en ningún momento se sale de él", () => {
    const acto = actoAvion({
      ...{ a: [1100, 200], b: [900, 100], k: 1, color: "#3366cc", ms: 1000, vuelta: 1000 },
    });
    const avion = primero(acto.objeto);
    acto.paso(1);
    expect(avion.position.x).toBeCloseTo(100, -1); // donde está de verdad su aeropuerto
    for (let ms = 0; ms < 1000; ms += 25) {
      acto.paso(ms);
      expect(avion.position.x).toBeGreaterThanOrEqual(0);
      expect(avion.position.x).toBeLessThanOrEqual(1000);
    }
    acto.liberar();
  });

  it("el convoy va por tierra en fila y cruza el mar en barco", () => {
    const acto = actoConvoy({
      tramos: [
        { mar: false, camino: [[0, 0], [100, 0]] }, // prettier-ignore
        { mar: true, camino: [[100, 0], [200, 0]] }, // prettier-ignore
      ],
      ...{ k: 1, color: "#3366cc", ms: 1000 },
    });
    const [delante, , , barco] = acto.objeto.children as [Object3D, Object3D, Object3D, Object3D];
    acto.paso(200);
    expect([delante.visible, barco.visible]).toEqual([true, false]);
    acto.paso(800);
    expect([delante.visible, barco.visible]).toEqual([false, true]);
    expect(barco.position.x).toBeGreaterThan(110);
    expect(acto.paso(1000)).toBe(false);
    acto.liberar();
  });

  it("si el viaje cruza el borde del mapa, sale por un lado y entra por el otro", () => {
    const camino = Array.from({ length: 50 }, (_, i) => [900 + i * 6, 40] as const);
    const acto = actoBarco({
      ...{ camino, largo: 294, color: "#cc3333", viajeMs: 1000, k: () => 1, vuelta: 1000 },
    });
    const barco = primero(acto.objeto);
    acto.paso(100);
    expect(barco.position.x).toBeGreaterThan(900);
    acto.paso(5000);
    expect(barco.position.x).toBeGreaterThan(100);
    expect(barco.position.x).toBeLessThan(200);
    acto.liberar();
  });

  it("la placa cae del cielo y queda plana en su sitio", () => {
    const acto = actoPlaca([50, 60], 1, 1000);
    const placa = primero(acto.objeto);
    acto.paso(0);
    expect(placa.position.y).toBeGreaterThan(100);
    acto.paso(980);
    expect(placa.position.toArray().map((v) => Math.round(v))).toEqual([50, 0, 60]);
    expect(placa.rotation.x).toBeCloseTo(0);
    expect(placa.rotation.z).toBeCloseTo(0);
    expect(acto.paso(1000)).toBe(false);
    acto.liberar();
  });

  it("los pedazos y la bomba lista terminan solos", () => {
    for (const acto of [actoRotura([0, 0], 1, 1000), actoArmar([0, 0], 0.5, 1, "#3366cc", 1000)]) {
      expect(acto.paso(500)).toBe(true);
      expect(acto.paso(1000)).toBe(false);
      acto.liberar();
    }
  });
});

describe("la placa del número espera a la que cae en 3D", () => {
  const capa = () => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const insignias = crearCapaInsignias(svg, { a: [10, 10] });
    return { svg, insignias };
  };
  const estado = (blindado: boolean) => ({
    a: { color: "#fff", ejercitos: 3, emblema: "●", blindado },
  });

  it("no se ve hasta que encaja, y encajar dos veces no hace nada", () => {
    const { svg, insignias } = capa();
    insignias.actualizar(estado(false));
    insignias.esperarPlaca("a");
    insignias.actualizar(estado(true));
    const placa = svg.querySelector(".insignia-placa");
    expect(placa?.classList.contains("cayendo")).toBe(true);
    insignias.encajarPlaca("a");
    expect(placa?.classList.contains("cayendo")).toBe(false);
    insignias.encajarPlaca("a");
    expect(svg.querySelectorAll(".insignia-placa")).toHaveLength(1);
  });
});
