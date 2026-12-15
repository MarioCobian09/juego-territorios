import { describe, expect, it } from "vitest";
import {
  desplazar,
  detalleDe,
  encuadrar,
  encuadrarEnPostura,
  escalaBono,
  escalaNombre,
  factorInsignia,
  esDobleToque,
  escalaBase,
  escalaPantalla,
  escalaContraria,
  TAMANO_INSIGNIA,
  tamanoInsignia,
  limitar,
  pellizcar,
  superaUmbral,
  meterEnZonaLibre,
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

  it("SPEC-UX-004 CA-4: la insignia crece con √zoom hasta 1,35 veces su tamaño base", () => {
    const cam = (zoom: number) => ({ zoom, x: 0, y: 0 });
    expect(factorInsignia(1)).toBe(1);
    expect(factorInsignia(1.44)).toBeCloseTo(1.2);
    expect(factorInsignia(4)).toBe(1.35); // con mucho zoom ya no crecen: tapaban el mapa
    // Escala de pantalla = 0.5 · zoom; la contra-escala deja la insignia en √zoom píxeles por píxel.
    const T = tamanoInsignia(g); // tamaño base según la pantalla (ADR-0029)
    expect(escalaContraria(cam(1), g)).toBeCloseTo(2 * T, 12); // 1 / 0.5
    expect(escalaContraria(cam(2), g)).toBeCloseTo(1.35 * T, 12); // tope / 1
    expect(escalaContraria(cam(4), g)).toBeCloseTo((1.35 / 2) * T, 12); // tope / 2
    for (const z of [1, 1.5, 2, 4]) {
      const enPantalla = escalaContraria(cam(z), g) * escalaBase(g) * z;
      expect(enPantalla).toBeCloseTo(Math.min(Math.sqrt(z), 1.35) * T, 12);
    }
  });

  it("el tamaño base de las insignias baja en pantallas pequeñas (teléfono)", () => {
    const v = (a: number, b: number) => ({ ...g, vistaAncho: a, vistaAlto: b });
    expect(tamanoInsignia(v(1280, 800))).toBe(TAMANO_INSIGNIA);
    expect(tamanoInsignia(v(844, 390))).toBeLessThan(tamanoInsignia(v(800, 600)));
    expect(tamanoInsignia(v(800, 600))).toBeLessThan(TAMANO_INSIGNIA);
  });

  it("SPEC-UX-004 CA-4: las píldoras de continente se contra-escalan y nunca quedan enormes", () => {
    const cam = (zoom: number) => ({ zoom, x: 0, y: 0 });
    for (const z of [1, 1.4, 2, 4]) {
      const enPantalla = escalaBono(cam(z), g) * escalaBase(g) * z;
      expect(enPantalla).toBeGreaterThanOrEqual(0.7 - 1e-9);
      expect(enPantalla).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(escalaBono(cam(1), g) * 0.5).toBeCloseTo(0.7, 12); // mapa pequeño: sube a 0,7
    expect(escalaBono(cam(4), g)).toBeCloseTo(0.5, 12); // zoom 4× (escala 2): baja a 1
  });

  it("SPEC-UX-004 CA-4: el nombre del territorio mide 16 px en pantalla a cualquier zoom", () => {
    const cam = (zoom: number) => ({ zoom, x: 0, y: 0 });
    expect(escalaNombre(cam(1), g)).toBeCloseTo(3.2, 12); // 16 / (10 · 0.5)
    expect(escalaNombre(cam(2), g)).toBeCloseTo(1.6, 12);
    expect(escalaNombre(cam(4), g)).toBeCloseTo(0.8, 12);
    for (const z of [1, 1.5, 2, 4]) {
      expect(escalaNombre(cam(z), g) * 10 * escalaBase(g) * z).toBeCloseTo(16, 12);
    }
  });
});

describe("cámara: encuadrar (ir a mis territorios)", () => {
  it("una caja pequeña: zoom máximo y centrada (sin salirse del mapa)", () => {
    expect(encuadrar([{ x: 200, y: 100, ancho: 100, alto: 50 }], g)).toEqual({
      zoom: 4,
      x: -100,
      y: 0,
    });
  });

  it("una caja grande: el zoom justo para que quepa con margen de 32 px", () => {
    const c = encuadrar([{ x: 0, y: 0, ancho: 1000, alto: 400 }], g);
    expect(c.zoom).toBeCloseTo(736 / 1000 / 0.5, 12);
    expect(c.x).toBe(0);
    expect(c.y).toBe(0);
  });

  it("varias cajas: encuadra su caja envolvente", () => {
    const c = encuadrar(
      [
        { x: 200, y: 100, ancho: 100, alto: 50 },
        { x: 1000, y: 600, ancho: 100, alto: 100 },
      ],
      g,
    );
    expect(c.zoom).toBeCloseTo(736 / 900 / 0.5, 12);
    expect(c.x).toBeCloseTo(400 - 650 * (736 / 900), 9);
    expect(c.y).toBeCloseTo(300 - 400 * (736 / 900), 9);
  });

  it("girado e inclinado: lo que se ve llena la zona libre y queda centrado en ella", () => {
    const gg: Geometria = { ...g, zoomMax: 9 };
    const puntos = [
      { x: 780, y: 400 },
      { x: 830, y: 400 },
      { x: 780, y: 520 },
      { x: 830, y: 520 },
    ];
    const margen = { x: 40, sup: 80, inf: 60 };
    const giro = -90; // un par en vertical queda en horizontal
    const c = encuadrarEnPostura(puntos, gg, margen, { giro, inclinacion: 45 });
    const s = escalaBase(gg) * c.zoom;
    const [cos, sen] = [Math.cos((giro * Math.PI) / 180), Math.sin((giro * Math.PI) / 180)];
    // La misma transformación que el CSS: rotate y luego rotateX alrededor de 50 % 55 %.
    const vistos = puntos.map((p) => {
      const [x, y] = [c.x + p.x * s - 400, c.y + p.y * s - 330];
      return {
        x: 400 + x * cos - y * sen,
        y: 330 + (x * sen + y * cos) * Math.cos(Math.PI / 4),
      };
    });
    const xs = vistos.map((p) => p.x);
    const ys = vistos.map((p) => p.y);
    expect(c.zoom).toBe(9); // sin girar cabría a 7,7
    expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(400, 6);
    expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(310, 6);
  });

  it("sin territorios: la vista general", () => {
    expect(encuadrar([], g)).toEqual(vistaGeneral(g));
    expect(
      encuadrarEnPostura([], g, { x: 0, sup: 0, inf: 0 }, { giro: 0, inclinacion: 0 }),
    ).toEqual(vistaGeneral(g));
  });
});

describe("meterEnZonaLibre", () => {
  const vista = { ancho: 1280, alto: 800 };
  it("no mueve lo que ya se ve entero", () => {
    expect(meterEnZonaLibre({ x: 600, y: 400, ancho: 44, alto: 44 }, vista)).toEqual([0, 0]);
  });
  it("saca el selector de debajo de los botones, del borde y de la barra de arriba", () => {
    expect(meterEnZonaLibre({ x: 1330, y: 613, ancho: 44, alto: 44 }, vista)).toEqual([-206, 0]);
    expect(meterEnZonaLibre({ x: -30, y: 20, ancho: 120, alto: 40 }, vista)).toEqual([38, 110]);
    expect(
      meterEnZonaLibre({ x: 400, y: 380, ancho: 44, alto: 44 }, { ancho: 844, alto: 390 }),
    ).toEqual([0, -42]);
  });
});

describe("vista general en pantalla ancha", () => {
  it.each([
    ["mundo", 937],
    ["europa", 1112],
    ["mexico", 1395],
  ])("%s se ve casi entero y centrado, aunque el mapa llene la vista", (_, mapaAlto) => {
    const g = { mapaAncho: 1600, mapaAlto, vistaAncho: 1280, vistaAlto: 800, cubrir: true };
    for (const margenMar of [0, 0.3]) {
      const c = vistaGeneral({ ...g, margenMar });
      const s = escalaPantalla(c, g);
      const [ancho, alto] = [1600 * s, mapaAlto * s];
      expect(c.x).toBeCloseTo((1280 - ancho) / 2);
      expect(c.y).toBeCloseTo((800 - alto) / 2);
      expect(Math.max(ancho / 1280, alto / 800)).toBeLessThanOrEqual(1.031); // recorta solo mar
    }
  });
});
