// Lo que se ve en 3D en Reinos (ADR-0047): qué se anima con cada suceso, por dónde va la tropa y cómo se
// forma en la batalla.
import { Mesh, type Object3D } from "three";
import { describe, expect, it } from "vitest";
import type { EstadoReinos, SucesoReinos, Tropa } from "@territorios/shared";
import { fundir } from "../../../src/ui/reinos/campo3d";
import { enColumna, figuras } from "../../../src/ui/reinos/figuras";
import {
  MAX_FIGURAS,
  figurasDe,
  fondoDe,
  formacion,
  vivasDe,
} from "../../../src/ui/reinos/formacion";
import { gestaDe, sinLosQueMarchan } from "../../../src/ui/reinos/movimientos";
import { miniatura } from "../../../src/mapa/tres/medieval";
import { crearTaller } from "../../../src/mapa/tres/taller";

const tropa = (x: Partial<Tropa> = {}): Tropa => ({
  ...{ lacayo: 0, arquero: 0, caballeria: 0, asedio: 0 },
  ...x,
});
const casilla = (dueno: string | null, tropas: Tropa) => ({ dueno, tropas, castillo: false });
const tablero = {
  casillas: {
    francia: casilla("p1", tropa({ lacayo: 5, caballeria: 1 })),
    bretana: casilla("p1", tropa({ lacayo: 1 })),
    normandia: casilla("p1", tropa({ lacayo: 1 })),
    borgona: casilla(null, tropa()),
  },
} as unknown as EstadoReinos;
const css = () => "#cc3333";
const gesta = (s: SucesoReinos) => gestaDe(s, 7, tablero, css);

describe("qué se anima con cada suceso", () => {
  it("una expansión y una maniobra son marchas, de su origen a su destino", () => {
    const tropas = tropa({ lacayo: 4, caballeria: 1 });
    for (const tipo of ["EXPANSION", "MANIOBRA"] as const) {
      const g = gesta({ tipo, jugador: "p1", desde: "francia", a: "bretana", tropas } as never);
      expect(g).toMatchObject({ tipo: "marcha", clave: 7, color: "#cc3333" });
      if (g?.tipo !== "marcha") throw new Error("no marcha");
      expect([g.por[0], g.por.at(-1)]).toEqual(["francia", "bretana"]);
      expect(g.tropa).toEqual(["caballeria", "lacayo", "lacayo", "lacayo"]);
      expect(g.ms).toBeGreaterThan(300);
    }
  });

  it("en un asalto solo derriban las piedras que aciertan, y solo un castillo se ve en obras", () => {
    const asalto = {
      tipo: "ASALTO",
      jugador: "p1",
      desde: "francia",
      a: "borgona",
      dados: [1, 3, 6],
    };
    expect(gesta(asalto as never)).toMatchObject({ tipo: "asedio", piedras: [false, true, true] });
    const compra = (que: string) => ({ que, territorio: "francia", cantidad: 1 });
    const con = (...compras: object[]) =>
      gesta({ tipo: "COMPRA", jugador: "p1", compras } as never);
    expect(con(compra("lacayo"))).toBeNull();
    expect(con(compra("lacayo"), compra("castillo"))).toMatchObject({
      tipo: "obra",
      en: ["francia"],
    });
  });

  it("mientras marcha, la tropa no se ve también en su territorio", () => {
    const s = {
      ...{ tipo: "EXPANSION", jugador: "p1", desde: "francia", a: "borgona" },
      tropas: tropa({ lacayo: 3 }),
    } as unknown as SucesoReinos;
    const visto = sinLosQueMarchan(tablero, s, false);
    expect(visto.casillas.francia?.tropas).toEqual(tropa({ lacayo: 2, caballeria: 1 }));
    expect(tablero.casillas.francia?.tropas.lacayo).toBe(5); // el tablero de verdad no se toca
    expect(sinLosQueMarchan(tablero, s, true)).toBe(tablero); // ya llegó
  });
});

describe("figuras", () => {
  it("la columna lleva una de cada tipo, tres lacayos como mucho", () => {
    expect(enColumna(tropa({ lacayo: 9, arquero: 4 }))).toEqual([
      ...["arquero", "lacayo", "lacayo", "lacayo"],
    ]);
    expect(enColumna(tropa())).toEqual([]);
  });

  it("usan la miniatura en 3D si ya está, y si no, el dibujo", () => {
    const t = tropa({ lacayo: 1 });
    expect(figuras(t, "#cc3333").svg).not.toContain("<image");
    expect(figuras(t, "#cc3333", undefined, () => "blob:x").svg).toContain('href="blob:x"');
  });
});

describe("formación en la batalla", () => {
  const todas = tropa({ lacayo: 40, arquero: 12, caballeria: 9, asedio: 5 });

  it("nadie se pisa y nadie cruza el centro del campo", () => {
    for (const t of [todas, tropa({ caballeria: 4 }), tropa({ lacayo: 1 }), tropa({ asedio: 2 })]) {
      const p = formacion(t);
      expect(Math.min(...p.map((f) => f.x))).toBeGreaterThan(20);
      for (const a of p)
        for (const b of p)
          if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(13);
      expect(fondoDe(p)).toBeLessThan(130);
    }
  });

  it("hay una figura por unidad hasta su tope, numeradas para que caigan de una en una", () => {
    const p = formacion(todas);
    for (const [u, max] of Object.entries(MAX_FIGURAS)) {
      const suyas = p.filter((f) => f.unidad === u).map((f) => f.i);
      expect(suyas).toEqual(Array.from({ length: max }, (_, i) => i));
    }
    expect(formacion(tropa({ lacayo: 2 }))).toHaveLength(2);
  });

  it("caen en proporción y siempre queda alguien mientras quede una unidad", () => {
    expect(figurasDe("lacayo", 3)).toBe(3);
    expect(vivasDe("lacayo", 1, 40)).toBe(1);
    expect(vivasDe("lacayo", 0, 40)).toBe(0);
    expect(vivasDe("lacayo", 40, 40)).toBe(MAX_FIGURAS.lacayo);
    expect(vivasDe("asedio", 0, 0)).toBe(0);
  });

  it("cada figura se funde en dos mallas sin perder color ni caras", () => {
    const taller = crearTaller();
    const figura = miniatura(taller, "caballeria", "#cc3333");
    let caras = 0;
    figura.traverse((o: Object3D) => {
      if (!(o instanceof Mesh)) return;
      caras += (o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3;
    });
    const { cuerpo, contorno } = fundir(figura);
    const n = (g: typeof cuerpo) => g.getAttribute("position").count / 3;
    expect(n(cuerpo) + n(contorno)).toBe(caras);
    expect(cuerpo.getAttribute("color").count).toBe(cuerpo.getAttribute("position").count);
    cuerpo.computeBoundingBox();
    expect(cuerpo.boundingBox?.max.y).toBeGreaterThan(30);
    taller.liberar();
  });
});
