// Flechas de ataque sobre el mapa: curvas naranjas del atacante a sus objetivos («posible», finas y
// con trazo animado) o al territorio atacado («ataque», gruesa, con una diana que gira encima).
// Se dibujan dentro del SVG, así se inclinan y giran con el mapa en la vista 3D.
import { dibujarBarco, type RutaBarco } from "./barco";

const NS = "http://www.w3.org/2000/svg";
/** Una vuelta de la diana (igual que `diana-gira` en mapa.css). */
const GIRO_DIANA_MS = 6000;

export interface Flecha {
  desde: string;
  hasta: string;
  /**
   * `mira`: solo la diana; `apunta`: flecha translúcida (al pasar el cursor); `ataque`: gruesa con
   * diana. Al mover tropas, en gris y sin diana: `mueve` (al pasar el cursor) y `movida` (elegida).
   */
  tipo: "mira" | "apunta" | "ataque" | "mueve" | "movida";
  /** Sale del puerto hacia una costa lejana: en vez de una flecha, un barco con su ruta (ADR-0046). */
  porMar?: boolean;
  /** Color de quien ataca (el casco del barco). */
  color?: string;
}

type Punto = readonly [number, number];

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string>,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

/**
 * Tramos de una flecha de `a` a `b`. Si el camino corto cruza el borde del mapa (Alaska ↔ Kamchatka:
 * más de medio mapa de distancia en horizontal), son dos: sale por un borde hacia la copia de `b` y
 * entra por el otro desde la copia de `a`; solo el segundo lleva punta.
 */
export function tramosFlecha(
  a: readonly [number, number],
  b: readonly [number, number],
  anchoMapa: number,
  continuo = false,
): { a: readonly [number, number]; b: readonly [number, number]; punta: boolean }[] {
  const dx = b[0] - a[0];
  if (anchoMapa <= 0 || Math.abs(dx) <= anchoMapa / 2) return [{ a, b, punta: true }];
  const s = dx > 0 ? -1 : 1; // hacia dónde queda la copia de b
  // Con la copia del mapa a la vista (ataque entre bordes) basta un tramo, hasta la copia.
  if (continuo) return [{ a, b: [b[0] + s * anchoMapa, b[1]], punta: true }];
  return [
    { a, b: [b[0] + s * anchoMapa, b[1]], punta: false },
    { a: [a[0] - s * anchoMapa, a[1]], b, punta: true },
  ];
}

/** La mira que gira sobre un objetivo. */
function dibujarDiana(capa: SVGGElement, [x, y]: Punto, radio: number, mira: boolean): void {
  const diana = el("g", {
    class: `diana${mira ? " diana-mira" : ""}`,
    transform: `translate(${x} ${y})`,
  });
  const giro = el("g", { class: "diana-giro" });
  // El giro va sincronizado con el reloj: al redibujar (cada cambio de cursor) sigue donde iba
  // en vez de volver a empezar.
  giro.style.animationDelay = `-${Math.round(performance.now() % GIRO_DIANA_MS)}ms`;
  giro.appendChild(
    el("circle", {
      r: String(radio),
      "stroke-width": String(radio * 0.22),
      class: "diana-aro",
    }),
  );
  for (let i = 0; i < 4; i++) {
    const t = el("path", {
      class: "diana-punta",
      d: `M0,${-radio * 0.62} L${radio * 0.28},${-radio * 1.18} L${-radio * 0.28},${-radio * 1.18} z`,
      transform: `rotate(${i * 90 + 45})`,
    });
    giro.appendChild(t);
  }
  diana.appendChild(giro);
  capa.appendChild(diana);
}

/** Dibuja `flechas` en `capa` (la vacía antes). `anclas` en coordenadas del mapa. */
export function dibujarFlechas(
  capa: SVGGElement,
  anclas: Record<string, readonly [number, number]>,
  flechas: readonly Flecha[],
  anchoMapa = 0,
  continuo = false,
  /** Por dónde navega un ataque desde el puerto (null: no hay camino por el agua). */
  rutaPorMar: (f: Flecha) => RutaBarco | null = () => null,
): void {
  capa.replaceChildren();
  if (flechas.length === 0) return;
  const defs = el("defs", {});
  const punta = el("marker", {
    id: "punta-flecha",
    viewBox: "0 0 10 10",
    refX: "3",
    refY: "5",
    markerWidth: "3",
    markerHeight: "3",
    orient: "auto-start-reverse",
  });
  punta.appendChild(el("path", { d: "M0,0 L10,5 L0,10 z", fill: "#ff6a1a" }));
  defs.appendChild(punta);
  const puntaGris = punta.cloneNode(true) as SVGMarkerElement;
  puntaGris.setAttribute("id", "punta-flecha-gris");
  puntaGris.firstElementChild?.setAttribute("fill", "#dfe4ea");
  defs.appendChild(puntaGris);
  capa.appendChild(defs);

  for (const f of flechas) {
    const origen = anclas[f.desde];
    const destino = anclas[f.hasta];
    if (!origen || !destino) continue;
    const mar = f.porMar && f.tipo !== "mira" ? rutaPorMar(f) : null;
    if (mar) {
      dibujarBarco(capa, mar, f);
      if (f.tipo === "ataque")
        for (const dx of mar.copias)
          dibujarDiana(capa, [mar.destino[0] + dx, mar.destino[1]], 22, false);
      continue;
    }
    const tramos = tramosFlecha(origen, destino, anchoMapa, continuo);
    tramos.forEach(({ a, b, punta }, n) => {
      const final = n === tramos.length - 1;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const largo = Math.hypot(dx, dy) || 1;
      const ux = dx / largo;
      const uy = dy / largo;
      const ataque = f.tipo === "ataque";
      const mira = f.tipo === "mira";
      const gris = f.tipo === "mueve" || f.tipo === "movida";
      const radio = Math.min(28, Math.max(9, largo * 0.16));
      const ancho = ataque
        ? Math.min(12, Math.max(5, largo * 0.07))
        : Math.min(8, Math.max(4, largo * 0.05));
      // Sale del borde del círculo del atacante y llega antes de la diana; se curva hacia arriba.
      const x0 = a[0] + ux * radio * 0.7;
      const y0 = a[1] + uy * radio * 0.7;
      // Termina antes de la mira: la punta (≈1,5 × el grosor) no llega al círculo. Sin mira (mover),
      // llega cerca del número del territorio.
      const corte = (gris ? radio * 0.8 : radio * 1.3) + ancho * 1.5;
      // Un tramo que sale por el borde llega hasta la copia del destino (no se corta antes).
      const x1 = punta ? b[0] - ux * corte : b[0];
      const y1 = punta ? b[1] - uy * corte : b[1];
      // Curva cúbica: se arquea al salir y llega recta hacia el centro del objetivo (el segundo punto
      // de control está sobre esa recta), así la punta apunta al territorio y no queda torcida.
      const curva = largo * 0.08; // arco suave: casi recta
      const c1x = x0 + (x1 - x0) * 0.35 + uy * curva * (ux >= 0 ? -1 : 1);
      const c1y = y0 + (y1 - y0) * 0.35 - Math.abs(ux) * curva;
      const c2x = x1 - ux * largo * 0.28;
      const c2y = y1 - uy * largo * 0.28;
      const trazo = `M${x0},${y0} C${c1x},${c1y} ${c2x},${c2y} ${x1},${y1}`;
      if (!mira) {
        const g = el("g", { class: `flecha flecha-${f.tipo}` });
        g.appendChild(
          el("path", {
            class: "flecha-sombra",
            d: trazo,
            "stroke-width": String(ancho * 1.8),
          }),
        );
        g.appendChild(
          el("path", {
            class: "flecha-trazo",
            d: trazo,
            "stroke-width": String(ancho),
            ...(punta
              ? { "marker-end": gris ? "url(#punta-flecha-gris)" : "url(#punta-flecha)" }
              : {}),
          }),
        );
        capa.appendChild(g);
      }
      if ((ataque || mira) && final) dibujarDiana(capa, b, radio, mira);
    });
  }
}
