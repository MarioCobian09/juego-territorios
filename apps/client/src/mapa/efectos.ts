// Efectos de las dinámicas de mapa (ADR-0046): el misil del arsenal, su explosión, la bomba que se
// recibe y la onda del blindaje. Se dibujan con la misma luz y el mismo contorno que las bases, y lo
// que va por el aire deja su sombra en el suelo.
import { sonar } from "../audio/efectos";
import { dur } from "../estado/velocidad";

const NS = "http://www.w3.org/2000/svg";
/** Lo que tarda el misil en llegar, antes de aplicar la velocidad elegida (ms). */
const VUELO_MS = 1050;
/** En 3D despega en vertical y da la vuelta: necesita algo más. */
const VUELO_3D_MS = 1500;
const CUADROS = 28;

type Punto = readonly [number, number];

const ROJO = "#d6331a";
/** La llamarada, de fuera adentro: color, radio y posición de cada bola. */
const FUEGO = [
  [ROJO, 19, 0, 0],
  [ROJO, 12, -17, 4],
  [ROJO, 13, 16, 5],
  [ROJO, 13, -9, -13],
  [ROJO, 11, 11, -14],
  [ROJO, 11, 1, 13],
  ["#ff6a1a", 15, 0, -1],
  ["#ff6a1a", 9, -12, -5],
  ["#ff6a1a", 9, 11, -6],
  ["#ffb02e", 11, 0, -1],
  ["#ffb02e", 6, 5, -9],
  ["#ffe28a", 8, 0, 0],
  ["#fff8dc", 5, 0, 1],
] as const;

export interface CapaEfectos {
  /**
   * Un misil vuela de `a` a `b` y explota; `alImpacto` se llama justo al caer. Con `enTres`, el
   * misil y el fuego los pone el teatro 3D: aquí queda lo que pasa en el suelo.
   */
  misil(
    a: Punto,
    b: Punto,
    k: number,
    alImpacto: () => void,
    enTres?: (vueloMs: number) => void,
  ): void;
  /** La bomba recién recibida asoma sobre el arsenal. */
  armar(p: Punto, k: number, enTres?: (ms: number) => void): void;
  /** Una onda de luz recorre el territorio desde `p` (se acaba de blindar). */
  onda(camino: SVGPathElement | undefined, p: Punto, k: number): void;
}

function el(tag: string, atributos: Record<string, string | number>, ...hijos: Element[]) {
  const e = document.createElementNS(NS, tag);
  for (const [n, v] of Object.entries(atributos)) e.setAttribute(n, String(v));
  e.append(...hijos);
  return e as SVGElement;
}

/** ¿Se puede animar aquí? (no con movimiento reducido ni en las pruebas). */
export function puedeAnimar(): boolean {
  return (
    typeof Element.prototype.animate === "function" &&
    typeof matchMedia === "function" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Anima `e`; con `quitar`, lo borra al terminar. */
function animar(e: Element, cuadros: Keyframe[], o: KeyframeAnimationOptions, quitar = true): void {
  const a = e.animate(cuadros, { fill: "both", ...o });
  if (quitar) a.onfinish = () => e.remove();
}

const en = (x: number, y: number, giro = 0, k = 1) =>
  `translate(${x}px, ${y}px) rotate(${giro}rad) scale(${k})`;

/** El misil, mirando hacia +x: el mismo que está en el arsenal. */
function dibujoMisil(): SVGElement {
  const linea = { stroke: "#15191c", "stroke-width": 1.8, "stroke-linejoin": "round" };
  return el(
    "g",
    {},
    el("path", { class: "misil-llama", d: "M-14,-3.4 L-30,0 L-14,3.4 Z", fill: "#ffb02e" }),
    el("path", { class: "misil-llama", d: "M-14,-1.8 L-22,0 L-14,1.8 Z", fill: "#fff4c2" }),
    el("path", { d: "M-15,-9 L-7,-4 V4 L-15,9 Z", fill: "#c93028", ...linea }),
    el("path", { d: "M-14,-4.4 H7 V4.4 H-14 Z", fill: "#f6f4ec", ...linea }),
    el("path", { d: "M-13,1.2 H7 V3.6 H-13 Z", fill: "#b9bfc4" }),
    el("path", { d: "M7,-4.4 Q15,-3.6 18,0 Q15,3.6 7,4.4 Z", fill: "#d6423b", ...linea }),
  );
}

export function crearCapaEfectos(suelo: SVGGElement, aire: SVGGElement): CapaEfectos {
  let cuenta = 0;

  const explotar = ([x, y]: Punto, k: number, enTres: boolean) => {
    const ms = dur(900);
    const abajo = el("g", { transform: `translate(${x} ${y}) scale(${k})` });
    const arriba = el("g", { transform: `translate(${x} ${y}) scale(${k})` });
    suelo.append(abajo);
    aire.append(arriba);
    window.setTimeout(() => (abajo.remove(), arriba.remove()), dur(4600));

    // En el suelo: la quemadura, que se borra despacio, y la onda que se abre.
    const quemado = el("ellipse", { rx: 34, ry: 25, fill: "#1a1310" });
    const onda = el("ellipse", { rx: 14, ry: 10, fill: "none", stroke: "#fff4c2" });
    abajo.append(quemado, onda);
    animar(
      quemado,
      [
        { opacity: 0, transform: "scale(0.4)" },
        { opacity: 0.5, transform: "scale(1)", offset: 0.06 },
        { opacity: 0.4, offset: 0.5 },
        { opacity: 0, transform: "scale(1)" },
      ],
      { duration: dur(4500) },
    );
    animar(
      onda,
      [
        { opacity: 1, transform: "scale(1)", strokeWidth: "7px" },
        { opacity: 0, transform: "scale(6.5)", strokeWidth: "0.6px" },
      ],
      { duration: ms * 0.75, easing: "cubic-bezier(0.1, 0.7, 0.3, 1)" },
    );

    // El mapa entero acusa el golpe.
    aire.ownerSVGElement?.parentElement?.animate(
      [0, 5, -4, 3, -2, 1, 0].map((d, i) => ({
        transform: `translate(${d}px, ${i % 2 ? -d / 2 : d / 2}px)`,
      })),
      { duration: dur(380) },
    );
    if (enTres) return;

    // El humo sube y se aparta; delante, las bolas de fuego, que se apagan antes.
    for (let i = 0; i < 9; i++) {
      const g = (i / 9) * Math.PI * 2;
      const [dx, dy] = [Math.cos(g) * (13 + (i % 3) * 5), Math.sin(g) * 10];
      const humo = el("circle", { r: 9 + (i % 3) * 3, fill: i % 2 ? "#5d6068" : "#7c8089" });
      arriba.append(humo);
      animar(
        humo,
        [
          { opacity: 0, transform: en(dx * 0.4, dy * 0.4, 0, 0.4) },
          { opacity: 0.85, transform: en(dx, dy - 8, 0, 1), offset: 0.3 },
          { opacity: 0, transform: en(dx * 1.7 + 9, dy - 44, 0, 1.7) },
        ],
        { duration: ms * 1.9, delay: ms * 0.08, easing: "ease-out" },
      );
    }
    // Cada bola lleva detrás su contorno negro: juntas se leen como una sola llamarada.
    const contorno = el("g", {});
    const llamas = el("g", {});
    arriba.append(contorno, llamas);
    FUEGO.forEach(([color, r, x, y], i) => {
      const cuadros = [
        { opacity: 1, transform: en(0, 0, 0, 0.2) },
        { opacity: 1, transform: en(x, y - 4, 0, 1), offset: 0.3 },
        { opacity: 0.9, offset: 0.6 },
        { opacity: 0, transform: en(x * 1.2, y - 18, 0, 0.35) },
      ];
      const tiempo = { duration: ms * (0.95 - i * 0.025), easing: "ease-out" };
      const bola = el("circle", { r, fill: color });
      llamas.append(bola);
      animar(bola, cuadros, tiempo);
      if (color !== ROJO) return;
      const borde = el("circle", { r: r + 2.2, fill: "#15191c" });
      contorno.append(borde);
      animar(borde, cuadros, tiempo);
    });
    // Cascotes que saltan y vuelven a caer.
    for (let i = 0; i < 10; i++) {
      const g = (i / 10) * Math.PI * 2 + 0.3;
      const [fx, fy] = [Math.cos(g) * (44 + (i % 3) * 12), Math.sin(g) * (30 + (i % 2) * 10)];
      const trozo = el("path", { d: "M-3,-2 L2,-3.4 L3.4,1 L-1,3 Z", fill: "#2a2320" });
      arriba.append(trozo);
      const salto = 34 + (i % 4) * 9;
      animar(
        trozo,
        Array.from({ length: 8 }, (_, j) => {
          const t = j / 7;
          return {
            opacity: t < 0.8 ? 1 : 0,
            transform: en(fx * t, fy * t - salto * 4 * t * (1 - t), t * 9, 1.2),
          };
        }),
        { duration: ms * 0.9 },
      );
    }
    const destello = el("circle", { r: 46, fill: "#fff" });
    arriba.append(destello);
    animar(
      destello,
      [
        { opacity: 0.95, transform: "scale(0.35)" },
        { opacity: 0, transform: "scale(1.2)" },
      ],
      { duration: ms * 0.24, easing: "ease-out" },
    );
  };

  return {
    misil(a, b, k, alImpacto, enTres) {
      if (!puedeAnimar()) {
        sonar("explosion");
        return alImpacto();
      }
      sonar("misil");
      const ms = dur(enTres ? VUELO_3D_MS : VUELO_MS);
      window.setTimeout(() => {
        if (!aire.isConnected) return;
        sonar("explosion");
        explotar(b, k, enTres !== undefined);
        alImpacto();
      }, ms);
      if (enTres) return enTres(ms);
      const largo = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const cima = Math.min(190 * k, Math.max(64 * k, largo * 0.38));
      // Sale despacio y cae acelerando.
      const suelta = (t: number): Punto => {
        const u = t ** 1.3;
        return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
      };
      const altura = (t: number) => cima * 4 * t ** 1.3 * (1 - t ** 1.3);
      const lugar = (t: number): Punto => {
        const [x, y] = suelta(t);
        return [x, y - altura(t)];
      };
      const tiempos = Array.from({ length: CUADROS + 1 }, (_, i) => i / CUADROS);

      const sombra = el("ellipse", { rx: 13, ry: 5, fill: "#000" });
      suelo.append(sombra);
      animar(
        sombra,
        tiempos.map((t) => ({
          transform: en(...suelta(t), 0, k * (1 - (0.45 * altura(t)) / cima)),
          opacity: 0.45 - (0.27 * altura(t)) / cima,
        })),
        { duration: ms },
      );

      for (let i = 1; i < 34; i++) {
        const t = i / 34;
        const humo = el("circle", { r: 5.5, fill: "#eef1f4" });
        aire.append(humo);
        const [x, y] = lugar(t);
        animar(
          humo,
          [
            { opacity: 0.8, transform: en(x, y, 0, k * 0.8) },
            { opacity: 0, transform: en(x + 5 * k, y - 7 * k, 0, k * 2.4) },
          ],
          { duration: ms * 0.75, delay: ms * t, easing: "ease-out", fill: "forwards" },
        );
        humo.style.opacity = "0";
      }

      const misil = el("g", {}, dibujoMisil());
      aire.append(misil);
      animar(
        misil,
        tiempos.map((t) => {
          const [x, y] = lugar(t);
          const [x0, y0] = lugar(Math.max(0, t - 0.02));
          const [x1, y1] = lugar(Math.min(1, t + 0.02));
          // Más alto, más cerca de quien mira: se ve algo mayor.
          const tam = k * (0.9 + (0.45 * altura(t)) / cima);
          return { transform: en(x, y, Math.atan2(y1 - y0, x1 - x0), tam) };
        }),
        { duration: ms },
      );
    },

    armar([x, y], k, enTres) {
      sonar("bombaLista");
      if (!puedeAnimar()) return;
      const ms = dur(1700);
      for (const retraso of [0, 0.22]) {
        const aro = el("ellipse", { rx: 12, ry: 8, fill: "none", stroke: "#ffd76a" });
        suelo.append(aro);
        animar(
          aro,
          [
            { opacity: 0.95, transform: en(x, y, 0, k), strokeWidth: "4px" },
            { opacity: 0, transform: en(x, y, 0, k * 4), strokeWidth: "0.8px" },
          ],
          { duration: ms * 0.6, delay: ms * retraso, easing: "ease-out" },
        );
      }
      if (enTres) return enTres(ms);
      const misil = el("g", {}, dibujoMisil());
      misil.classList.add("misil-quieto");
      aire.append(misil);
      const arriba = -Math.PI / 2;
      animar(
        misil,
        [
          { opacity: 0, transform: en(x, y, arriba, k * 0.4) },
          { opacity: 1, transform: en(x, y - 40 * k, arriba, k * 1.4), offset: 0.3 },
          { opacity: 1, transform: en(x, y - 44 * k, arriba, k * 1.4), offset: 0.75 },
          { opacity: 0, transform: en(x, y - 64 * k, arriba, k) },
        ],
        { duration: ms, easing: "ease-out" },
      );
    },

    onda(camino, [x, y], k) {
      sonar("escudo");
      if (!camino?.getBBox || !puedeAnimar()) return;
      const ms = dur(1100);
      const caja = camino.getBBox();
      const lejos = Math.max(
        ...[caja.x, caja.x + caja.width].flatMap((cx) =>
          [caja.y, caja.y + caja.height].map((cy) => Math.hypot(cx - x, cy - y)),
        ),
      );
      const id = `corte-onda-${++cuenta}`;
      const panal = `panal-${id}`;
      const lado = 9 * k;
      const alto = lado * Math.sqrt(3);
      const g = el(
        "g",
        { "clip-path": `url(#${id})` },
        el(
          "defs",
          {},
          el("clipPath", { id }, el("path", { d: camino.getAttribute("d") ?? "" })),
          el(
            "pattern",
            { id: panal, width: lado * 3, height: alto, patternUnits: "userSpaceOnUse" },
            el("path", {
              d: `M0,${alto / 2} H${lado * 0.5} L${lado},0 H${lado * 2} L${lado * 2.5},${alto / 2} H${lado * 3} M${lado * 0.5},${alto / 2} L${lado},${alto} H${lado * 2} L${lado * 2.5},${alto / 2}`,
              fill: "none",
              stroke: "#eaf6ff",
              "stroke-width": 1.5 * k,
            }),
          ),
        ),
      );
      const malla = el("circle", { cx: x, cy: y, fill: `url(#${panal})` });
      const luz = el("circle", { cx: x, cy: y, fill: "none", stroke: "#d8efff" });
      g.append(malla, luz);
      suelo.append(g);
      window.setTimeout(() => g.remove(), ms + 60);
      const radio = lejos + 20 * k;
      animar(
        malla,
        [
          { r: "0px", opacity: 0.9 },
          { r: `${radio}px`, opacity: 0.8, offset: 0.55 },
          { r: `${radio}px`, opacity: 0 },
        ] as Keyframe[],
        { duration: ms, easing: "ease-out" },
      );
      animar(
        luz,
        [
          { r: "0px", opacity: 0.9, strokeWidth: `${26 * k}px` },
          { r: `${radio}px`, opacity: 0.15, strokeWidth: `${10 * k}px` },
        ] as Keyframe[],
        { duration: ms * 0.6, easing: "ease-out" },
      );
    },
  };
}
