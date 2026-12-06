import { describe, expect, it } from "vitest";
import {
  desplazar,
  detalleDe,
  esDobleToque,
  escalaBase,
  escalaContraria,
  limitar,
  pellizcar,
  superaUmbral,
  vistaGeneral,
  zoomHacia,
  zoomPorFactor,
  type Geometria,
} from "../../src/mapa/camara";

// Mapa de 1600×937 en una vista de 800×600: la escala base es 0.5 y el mapa mide 800×468.5.
const g: Geometria = { mapaAncho: 1600, mapaAlto: 937, vistaAncho: 800, vistaAlto: 600 };

describe("cámara: vista general y límites (SPEC-UX-004 §2)", () => {
  it("la escala base encaja el mapa completo", () => {
    expect(escalaBase(g)).toBe(0.5);
  });

  it("la vista general centra el mapa", () => {
    expect(vistaGeneral(g)).toEqual({ zoom: 1, x: 0, y: 65.75 });
  });

  it("zoom 1×–4×: se acota", () => {
    expect(zoomHacia(vistaGeneral(g), g, 10, { x: 400, y: 300 }).zoom).toBe(4);
    expect(zoomHacia(vistaGeneral(g), g, 0.2, { x: 400, y: 300 })).toEqual(vistaGeneral(g));
  });

  it("no se puede desplazar fuera del mapa", () => {
    const c = zoomHacia(vistaGeneral(g), g, 2, { x: 400, y: 300 });
    expect(c).toEqual({ zoom: 2, x: -400, y: -168.5 });
    expect(desplazar(c, g, 1000, 1000)).toEqual({ zoom: 2, x: 0, y: 0 });
    expect(desplazar(c, g, -1000, -1000)).toEqual({ zoom: 2, x: -800, y: -337 });
  });

  it("limitar corrige una cámara fuera de los bordes", () => {
    expect(limitar({ zoom: 2, x: 50, y: -999 }, g)).toEqual({ zoom: 2, x: 0, y: -337 });
  });
});

describe("cámara: zoom hacia un punto", () => {
  it("el punto bajo el cursor queda fijo", () => {
    // Bajo (400, 300) está el punto (800, 468.5) del mapa; a 2× sigue bajo el mismo píxel.
    const c = zoomHacia(vistaGeneral(g), g, 2, { x: 400, y: 300 });
    expect((400 - c.x) / (escalaBase(g) * c.zoom)).toBe(800);
    expect((300 - c.y) / (escalaBase(g) * c.zoom)).toBe(468.5);
  });

  it("hacia una esquina, el límite del mapa manda", () => {
    expect(zoomHacia(vistaGeneral(g), g, 4, { x: 0, y: 0 })).toEqual({ zoom: 4, x: 0, y: 0 });
  });

  it("zoomPorFactor multiplica el zoom actual", () => {
    const c = zoomPorFactor(vistaGeneral(g), g, 1.5, { x: 400, y: 300 });
    expect(c.zoom).toBe(1.5);
    expect(zoomPorFactor(c, g, 1 / 1.5, { x: 400, y: 300 })).toEqual(vistaGeneral(g));
  });

  it("el pellizco con el doble de separación equivale a zoom 2× hacia el punto medio", () => {
    const c = pellizcar(
      vistaGeneral(g),
      g,
      [
        { x: 300, y: 300 },
        { x: 500, y: 300 },
      ],
      [
        { x: 200, y: 300 },
        { x: 600, y: 300 },
      ],
    );
    expect(c).toEqual({ zoom: 2, x: -400, y: -168.5 });
  });

  it("el pellizco también arrastra con el punto medio", () => {
    const c = pellizcar(
      { zoom: 2, x: -400, y: -168.5 },
      g,
      [
        { x: 300, y: 300 },
        { x: 500, y: 300 },
      ],
      [
        { x: 350, y: 320 },
        { x: 550, y: 320 },
      ],
    );
    expect(c).toEqual({ zoom: 2, x: -350, y: -148.5 });
  });
});

describe("cámara: toque o arrastre", () => {
  it("un movimiento de 6 px o menos es un toque; más de 6 px es un arrastre", () => {
    expect(superaUmbral(6, 0)).toBe(false);
    expect(superaUmbral(0, -6)).toBe(false);
    expect(superaUmbral(4, 4)).toBe(false);
    expect(superaUmbral(6.01, 0)).toBe(true);
    expect(superaUmbral(5, 5)).toBe(true);
  });

  it("doble toque: poco tiempo y poca distancia", () => {
    const a = { t: 1000, x: 100, y: 100 };
    expect(esDobleToque(null, a)).toBe(false);
    expect(esDobleToque(a, { t: 1300, x: 110, y: 100 })).toBe(true);
    expect(esDobleToque(a, { t: 1351, x: 100, y: 100 })).toBe(false);
    expect(esDobleToque(a, { t: 1100, x: 140, y: 100 })).toBe(false);
  });
});

describe("cámara: nivel de detalle y tamaño de insignias (SPEC-UX-004 §4)", () => {
  it("niveles de detalle por zoom", () => {
    expect(detalleDe(1)).toBe("general");
    expect(detalleDe(1.49)).toBe("general");
    expect(detalleDe(1.5)).toBe("medio");
    expect(detalleDe(2.5)).toBe("medio");
    expect(detalleDe(2.51)).toBe("alto");
  });

  it("la contra-escala anula el zoom", () => {
    expect(escalaContraria({ zoom: 1, x: 0, y: 0 }, g)).toBe(2);
    expect(escalaContraria({ zoom: 4, x: 0, y: 0 }, g)).toBe(0.5);
  });
});
