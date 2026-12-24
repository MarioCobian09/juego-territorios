// Dónde se construye la base de cada capital y qué mapas traen terreno (ADR-0045).
import { describe, expect, it } from "vitest";
import { sitioBase, tamanoBase } from "../../src/mapa/bases";
import { mapasConSvg } from "../../src/mapa/recursos";

const insignia = [16, 14] as const;
const todoTierra = () => true;

describe("sitio de la base", () => {
  it("queda junto al número sin taparse con él", () => {
    const [x, y] = sitioBase([500, 500], [], insignia, 1, todoTierra);
    const lejos = Math.hypot(x - 500, y - 500);
    expect(lejos).toBeGreaterThan(20);
    expect(lejos).toBeLessThan(60);
  });

  it("va al lado donde hay tierra propia", () => {
    const [x] = sitioBase([500, 500], [], insignia, 1, (px) => px > 495);
    expect(x).toBeGreaterThan(510);
  });

  it("no pisa el número de un vecino", () => {
    const libre = sitioBase([500, 500], [], insignia, 1, todoTierra);
    const otro = sitioBase([500, 500], [libre], insignia, 1, todoTierra);
    expect(Math.hypot(otro[0] - libre[0], otro[1] - libre[1])).toBeGreaterThan(20);
  });

  it("en una isla pequeña se queda en tierra aunque el número la tape en parte", () => {
    const isla = (x: number, y: number) => Math.hypot(x - 500, y - 500) < 26;
    const [x, y] = sitioBase([500, 500], [], insignia, 1, isla);
    expect(isla(x, y)).toBe(true);
  });

  it("el puerto busca la orilla aunque el número esté tierra adentro", () => {
    const esTierra = (x: number) => x < 640;
    const [x] = sitioBase([500, 500], [], insignia, 1, esTierra, {
      costa: { esTierra, alcance: 200 },
    });
    expect(x).toBeGreaterThan(590);
    expect(x).toBeLessThan(640);
  });

  it("dos construcciones en el mismo territorio no se pisan", () => {
    const capital = sitioBase([500, 500], [], insignia, 1, todoTierra);
    const [x, y] = sitioBase([500, 500], [], insignia, 1, todoTierra, {
      ocupados: [{ sitio: capital, k: 1 }],
    });
    expect(Math.hypot(x - capital[0], y - capital[1])).toBeGreaterThan(30);
  });

  it("es proporcional al territorio, sin pasarse ni desaparecer", () => {
    expect(tamanoBase(400, 1)).toBe(1);
    expect(tamanoBase(70, 1)).toBeLessThan(tamanoBase(90, 1));
    expect(tamanoBase(5, 1)).toBe(tamanoBase(10, 1)); // mínimo visible
    expect(tamanoBase(5, 0.4)).toBeGreaterThan(tamanoBase(5, 1));
  });
});

describe("terreno", () => {
  const terrenos = Object.keys(import.meta.glob("../../../../assets/mapas/relieve/*.webp"));
  it.each(mapasConSvg())("%s tiene su imagen de terreno", (id) => {
    expect(terrenos.some((t) => t.endsWith(`/${id}.webp`))).toBe(true);
  });
});
