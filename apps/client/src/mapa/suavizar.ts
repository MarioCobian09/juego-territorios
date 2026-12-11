// Contornos suaves: los territorios y la costa del SVG son polígonos (vértices cada pocas unidades)
// y con mucho zoom, o con el mapa inclinado, cada esquina se ve como un pico (líneas en zigzag). Se
// convierten en curvas que pasan por los mismos vértices (Catmull-Rom → Bézier cúbicas). Dos
// territorios vecinos comparten los vértices de su frontera, así que sus curvas coinciden (solo
// difieren un poco en los extremos de la frontera, bajo el trazo del borde).

type Punto = [number, number];

/** `d` con solo M/L/Z absolutos → lista de anillos; null si usa otros comandos. */
function anillos(d: string): { puntos: Punto[]; cerrado: boolean }[] | null {
  if (/[^MLZ0-9.,\s\-eE]/.test(d)) return null; // otros comandos (o relativos): no se toca
  const res: { puntos: Punto[]; cerrado: boolean }[] = [];
  const partes = d.match(/[MLZ][^MLZ]*/g) ?? [];
  let actual: { puntos: Punto[]; cerrado: boolean } | null = null;
  for (const p of partes) {
    const c = p[0];
    if (c === "Z") {
      if (actual) actual.cerrado = true;
      continue;
    }
    const n = p
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number);
    if (n.length % 2 !== 0 || n.some((x) => !Number.isFinite(x))) return null;
    for (let i = 0; i < n.length; i += 2) {
      if (c === "M" && i === 0) {
        actual = { puntos: [], cerrado: false };
        res.push(actual);
      }
      actual?.puntos.push([n[i] as number, n[i + 1] as number]);
    }
  }
  return res;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

/** Curva suave (Bézier cúbicas) que pasa por los vértices del `d` dado; el mismo `d` si no aplica. */
export function suavizarD(d: string): string {
  const lista = anillos(d);
  if (!lista) return d;
  let out = "";
  for (const { puntos: p, cerrado } of lista) {
    const n = p.length;
    if (n < 3) {
      out += `M${p.map((q) => q.join(",")).join("L")}${cerrado ? "Z" : ""}`;
      continue;
    }
    const en = (i: number): Punto =>
      cerrado ? (p[(i + n) % n] as Punto) : (p[Math.max(0, Math.min(n - 1, i))] as Punto);
    out += `M${r1(p[0]![0])},${r1(p[0]![1])}`;
    const tramos = cerrado ? n : n - 1;
    for (let i = 0; i < tramos; i++) {
      const p0 = en(i - 1);
      const p1 = en(i);
      const p2 = en(i + 1);
      const p3 = en(i + 2);
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      out += `C${r1(c1x)},${r1(c1y)} ${r1(c2x)},${r1(c2y)} ${r1(p2[0])},${r1(p2[1])}`;
    }
    if (cerrado) out += "Z";
  }
  return out;
}

/** Suaviza los contornos de los territorios y de la costa de `raiz`. */
export function suavizarContornos(raiz: SVGSVGElement): void {
  for (const camino of raiz.querySelectorAll<SVGPathElement>("path.territorio, #costa path")) {
    const d = camino.getAttribute("d");
    if (d) camino.setAttribute("d", suavizarD(d));
  }
}
