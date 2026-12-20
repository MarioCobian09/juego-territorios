// Los nombres de los océanos van enteros sobre el agua en todos los mapas (ADR-0041).
import { describe, expect, it } from "vitest";
// @ts-expect-error: herramienta de mapas en JavaScript, sin tipos.
import { cajaRotulo } from "../../../../tools/mapas/oceanos.mjs";
// @ts-expect-error: herramienta de mapas en JavaScript, sin tipos.
import { anillosDeTierra, cortaAnillos } from "../../../../tools/mapas/svg.mjs";

const mapas = import.meta.glob("../../../../assets/mapas/*.svg", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

describe("nombres de océanos", () => {
  it.each(Object.entries(mapas))("%s: ninguno pisa tierra", (_archivo, svg) => {
    const capa = /<g id="oceanos"[^>]*>([\s\S]*?)<\/g>/.exec(svg)?.[1] ?? "";
    const rotulos = [
      ...capa.matchAll(/<text x="([\d.]+)" y="([\d.]+)"([^>]*)>([\s\S]*?)<\/text>/g),
    ];
    expect(rotulos.length).toBeGreaterThan(0);
    const tierra = anillosDeTierra(svg);
    for (const [, x, y, estilo, dentro] of rotulos) {
      const letra = Number(/font-size="(\d+)"/.exec(estilo!)?.[1] ?? 19);
      const sep = Number(/letter-spacing="(\d+)"/.exec(estilo!)?.[1] ?? 7);
      const trozos = dentro!
        .split("</tspan>")
        .map((t) => t.replace(/<[^>]+>/g, ""))
        .filter(Boolean);
      const caja = cajaRotulo(Number(x), Number(y), trozos, letra, sep);
      expect(cortaAnillos(caja, tierra), trozos.join(" ")).toBe(false);
    }
  });
});
