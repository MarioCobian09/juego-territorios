// El ataque desde el puerto (ADR-0046): un barco con el casco del color de quien ataca que navega por
// el agua hasta la costa atacada, dejando estela, y se queda allí mientras dura la batalla.
import { dur } from "../estado/velocidad";
import { puedeAnimar } from "./efectos";
import type { Flecha } from "./flechas";
import { trazoSuave } from "./rutaMar";

const NS = "http://www.w3.org/2000/svg";

type Punto = readonly [number, number];

export interface RutaBarco {
  /** Del embarque al desembarco, por el agua (unidades del mapa). */
  puntos: readonly Punto[];
  /** Dónde está el número del territorio atacado. */
  destino: Punto;
  /** Escala del barco. */
  k: number;
  /** Corrimientos con los que se dibuja: si cruza el borde del mapa sale por un lado y llega por el otro. */
  copias: readonly number[];
  /** Cuánto hace que zarpó (ms): al redibujar sigue donde iba, o ya en su destino. */
  llevaMs: number;
  /** El barco va en 3D (`tres/actos.ts`): aquí solo se dibuja por dónde. */
  soloRuta?: boolean;
}

/** `n` puntos a la misma distancia a lo largo de la ruta dibujada, y lo que mide. */
export function muestrear(
  puntos: readonly Punto[],
  n = 90,
): { camino: Punto[]; largo: number } | null {
  const trazo = document.createElementNS(NS, "path");
  trazo.setAttribute("d", trazoSuave(puntos));
  const largo = trazo.getTotalLength?.() ?? 0;
  if (largo === 0) return null;
  const camino = Array.from({ length: n }, (_, i): Punto => {
    const p = trazo.getPointAtLength((largo * i) / (n - 1));
    return [p.x, p.y];
  });
  return { camino, largo };
}

/** De perfil, mirando a la derecha, con el mismo contorno negro que lo construido. */
const BARCO = `
  <path class="barco-espuma" d="M-30,8 Q-20,3 0,5 T30,6 Q18,13 -4,12 T-30,8 Z"/>
  <path d="M-24,-4 H15 L27,-9 L20,6 Q19,9 15,9 H-17 Q-21,9 -22,5 Z" fill="var(--casco)"/>
  <path d="M-22.5,2 H22 L20,6 Q19,9 15,9 H-17 Q-21,9 -22,5 Z" fill="#000" opacity="0.28" stroke="none"/>
  <path d="M-15,-4 V-12 H5 L10,-4 Z" fill="#f6f4ec"/>
  <path d="M-12,-12 V-20 H-5 V-12 Z" fill="#d6423b"/>
  <path d="M-12,-17.5 V-20 H-5 V-17.5 Z" fill="#15191c"/>
  <path d="M-1,-9.5 H4.5 L6,-7 H-1 Z" fill="#33495a" stroke="none"/>`;

function g(clase: string, dentro = ""): SVGGElement {
  const e = document.createElementNS(NS, "g");
  e.setAttribute("class", clase);
  e.innerHTML = dentro;
  return e;
}

export function dibujarBarco(capa: SVGGElement, ruta: RutaBarco, f: Flecha): void {
  const d = trazoSuave(ruta.puntos);
  const zarpa = f.tipo === "ataque";
  for (const dx of ruta.copias) {
    const viaje = g(`ruta-barco ruta-${f.tipo}`);
    if (dx !== 0) viaje.setAttribute("transform", `translate(${dx} 0)`);
    viaje.innerHTML = `<path class="ruta-sombra" d="${d}"/><path class="ruta-trazo" d="${d}"/>`;
    capa.appendChild(viaje);
    if (!zarpa || ruta.soloRuta) continue;

    const trazo = viaje.querySelector<SVGPathElement>(".ruta-trazo");
    const largo = trazo?.getTotalLength?.() ?? 0;
    const lugar = (t: number): string => {
      if (!trazo || largo === 0) return "";
      const p = trazo.getPointAtLength(largo * t);
      // Mira hacia donde va, sin dar bandazos en las curvas cortas.
      const [a, b] = [Math.max(0, t - 0.06), Math.min(1, t + 0.06)].map((u) =>
        trazo.getPointAtLength(largo * u),
      );
      const lado = (b?.x ?? 0) < (a?.x ?? 0) ? -ruta.k : ruta.k;
      return `translate(${p.x}px, ${p.y}px) scale(${lado}, ${ruta.k})`;
    };
    const barco = g("barco");
    barco.appendChild(g("barco-mece", BARCO));
    barco.style.setProperty("--casco", f.color ?? "#5f6b75");
    barco.style.transform = lugar(1);
    viaje.appendChild(barco);
    const ms = dur(Math.min(2400, Math.max(1100, largo * 3.2)));
    if (!puedeAnimar() || largo === 0 || ruta.llevaMs >= ms) continue;
    barco.animate(
      Array.from({ length: 41 }, (_, i) => ({ transform: lugar(i / 40) })),
      { duration: ms, easing: "cubic-bezier(0.35, 0, 0.3, 1)" },
    ).currentTime = ruta.llevaMs;
    // La estela se dibuja a su paso.
    const estela = document.createElementNS(NS, "path");
    estela.setAttribute("class", "ruta-estela");
    estela.setAttribute("d", d);
    estela.setAttribute("stroke-dasharray", String(largo));
    viaje.insertBefore(estela, barco);
    estela.animate(
      [
        { strokeDashoffset: String(largo), opacity: 0.85 },
        { strokeDashoffset: "0", opacity: 0.85 },
      ],
      { duration: ms, easing: "cubic-bezier(0.35, 0, 0.3, 1)" },
    ).currentTime = ruta.llevaMs;
  }
}
