// Contornos suaves: los territorios y la costa del SVG son polígonos (vértices cada pocas unidades)
// y con mucho zoom, o con el mapa inclinado, cada esquina se ve como un pico (líneas en zigzag). Se
// convierten en curvas que pasan por los mismos vértices (Catmull-Rom → Bézier cúbicas). Dos
// territorios vecinos comparten los vértices de su frontera; en las uniones (donde se juntan tres
// territorios, o una frontera con la costa) la curva hace esquina, así cada tramo depende solo de su
// frontera y todos los contornos que pasan por él (los dos vecinos, la costa y la silueta del
// continente) dibujan exactamente la misma curva: sin líneas dobles ni encimadas (ADR-0029).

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

/** 0 = polígono recto, 1 = curva completa: las fronteras quedan más rectas y menos redondeadas. */
const SUAVIDAD_BASE = 0.5;

const r1 = (x: number) => Math.round(x * 10) / 10;

const llave = (q: Punto) => `${q[0]},${q[1]}`;

/**
 * Curva suave (Bézier cúbicas) que pasa por los vértices del `d` dado; el mismo `d` si no aplica.
 * En los vértices con `esquina` la curva no se dobla hacia los vecinos (tangente propia del tramo).
 */
export function suavizarD(
  d: string,
  esquina: (q: Punto) => boolean = () => false,
  suavidad = SUAVIDAD_BASE,
): string {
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
      const p1 = en(i);
      const p2 = en(i + 1);
      const p0 = esquina(p1) ? p1 : en(i - 1);
      const p3 = esquina(p2) ? p2 : en(i + 2);
      const c1x = p1[0] + ((p2[0] - p0[0]) * suavidad) / 6;
      const c1y = p1[1] + ((p2[1] - p0[1]) * suavidad) / 6;
      const c2x = p2[0] - ((p3[0] - p1[0]) * suavidad) / 6;
      const c2y = p2[1] - ((p3[1] - p1[1]) * suavidad) / 6;
      out += `C${r1(c1x)},${r1(c1y)} ${r1(c2x)},${r1(c2y)} ${r1(p2[0])},${r1(p2[1])}`;
    }
    if (cerrado) out += "Z";
  }
  return out;
}

/**
 * Uniones de las fronteras: vértices donde cambia quién comparte el borde (el tramo de antes y el de
 * después no son de los mismos territorios). Se calculan con los territorios; la costa y las siluetas
 * pasan por los mismos vértices.
 */
export function uniones(caminos: readonly string[]): Set<string> {
  const lados = new Map<string, Set<number>>();
  const tramo = (a: Punto, b: Punto) => {
    const ka = llave(a);
    const kb = llave(b);
    return ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  };
  const listas = caminos.map((d) => anillos(d) ?? []);
  listas.forEach((lista, t) => {
    for (const { puntos } of lista) {
      for (let i = 0; i < puntos.length; i++) {
        const k = tramo(puntos[i] as Punto, puntos[(i + 1) % puntos.length] as Punto);
        if (!lados.has(k)) lados.set(k, new Set());
        lados.get(k)!.add(t);
      }
    }
  });
  const firma = (a: Punto, b: Punto) => [...(lados.get(tramo(a, b)) ?? [])].sort().join(",");
  const res = new Set<string>();
  for (const lista of listas) {
    for (const { puntos } of lista) {
      const n = puntos.length;
      for (let i = 0; i < n; i++) {
        const q = puntos[i] as Punto;
        if (firma(puntos[(i - 1 + n) % n] as Punto, q) !== firma(q, puntos[(i + 1) % n] as Punto)) {
          res.add(llave(q));
        }
      }
    }
  }
  return res;
}

/** Suaviza los contornos de los territorios, la costa y las siluetas de continente de `raiz`. */
export function suavizarContornos(raiz: SVGSVGElement): void {
  const territorios = [...raiz.querySelectorAll<SVGPathElement>("path.territorio")];
  const esquinas = uniones(territorios.map((c) => c.getAttribute("d") ?? ""));
  const esquina = (q: Punto) => esquinas.has(llave(q));
  // Cada mapa puede pedir su propia suavidad (`data-suavidad` en el SVG): 0 = fronteras rectas.
  const pedida = Number(raiz.getAttribute("data-suavidad"));
  const suavidad =
    raiz.hasAttribute("data-suavidad") && Number.isFinite(pedida) ? pedida : SUAVIDAD_BASE;
  for (const camino of raiz.querySelectorAll<SVGPathElement>(
    "path.territorio, #costa path, #continentes path",
  )) {
    const d = camino.getAttribute("d");
    if (d) camino.setAttribute("d", suavizarD(d, esquina, suavidad));
  }
}
