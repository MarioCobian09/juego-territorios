import { afterEach, describe, expect, it } from "vitest";
import { cambiarVelocidad, relojAnimacion, ritmo } from "../../src/estado/velocidad";
import { disponerDados, type Punto } from "../../src/ui/partida/batalla/disposicion";

const pantallas = [
  { ancho: 667, alto: 375, lado: 45 },
  { ancho: 844, alto: 390, lado: 46.8 },
  { ancho: 1280, alto: 800, lado: 76 },
];

describe("dónde caen los dados", () => {
  it.each(pantallas)("a $ancho×$alto, ninguno fuera ni encima de otro", ({ ancho, alto, lado }) => {
    const zona = { x0: 20, x1: ancho - 20, y0: -15, y1: alto - 15 };
    const puntos: Punto[] = [];
    for (const x of [-50, 5, ancho / 2, ancho + 40])
      for (const y of [-50, 5, alto / 2, alto + 40]) puntos.push({ x, y });
    const fallos: string[] = [];
    for (const origen of puntos)
      for (const base of [...puntos, "pegado", "encima", "debajo"] as const) {
        const destino =
          base === "pegado"
            ? { x: origen.x + lado, y: origen.y }
            : base === "encima"
              ? origen
              : base === "debajo"
                ? { x: origen.x, y: origen.y + lado }
                : base;
        for (const atacante of [1, 2, 3])
          for (const defensor of [1, 2]) {
            const r = disponerDados({ zona, lado, origen, destino, atacante, defensor });
            for (const clave of ["cae", "alineado"] as const) {
              const todos = [...r.atacante, ...r.defensor].map((s) => s[clave]);
              todos.forEach((p, i) => {
                const fuera =
                  p.x < zona.x0 + lado / 2 - 0.01 ||
                  p.x > zona.x1 - lado / 2 + 0.01 ||
                  p.y < zona.y0 + lado / 2 - 0.01 ||
                  p.y > zona.y1 - lado / 2 + 0.01;
                const pisa = todos
                  .slice(i + 1)
                  .some((q) => Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) < lado * 1.15);
                if (fuera || pisa)
                  fallos.push(
                    `${clave} ${fuera ? "fuera" : "encima"} ${atacante}v${defensor} ${JSON.stringify([origen, destino])}`,
                  );
              });
            }
          }
      }
    expect(fallos).toEqual([]);
  });
});

describe("reloj de la animación", () => {
  afterEach(() => cambiarVelocidad(1));

  it("cambiar de velocidad a medias no salta, y un tirón tampoco", () => {
    const reloj = relojAnimacion(0);
    let t = 0;
    for (let h = 16; h <= 1600; h += 16) t = reloj(h);
    expect(t).toBeCloseTo(1600 * ritmo());
    cambiarVelocidad(2);
    const despues = reloj(1616);
    expect(despues - t).toBeCloseTo(16 * ritmo());
    expect(reloj(9000) - despues).toBeLessThan(100);
    cambiarVelocidad(1);
    expect(reloj(9016)).toBeGreaterThan(despues);
  });
});
