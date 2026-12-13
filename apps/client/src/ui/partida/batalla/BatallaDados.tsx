import { useEffect, useRef } from "react";
import type { GeometriaBatalla } from "../../../mapa/MapView";
import { sonar } from "../../../audio/efectos";
import type { BatallaEnCurso } from "./dados3d";

export interface BatallaDadosProps {
  /** Posiciones de los territorios con la cámara ya acercada (la da el mapa). */
  medir(): GeometriaBatalla | null;
  dadosAtacante: readonly number[];
  dadosDefensor: readonly number[];
  colorAtacante: string;
  colorDefensor: string;
  /** Se rompió un dado: una baja del atacante («a») o del defensor («d»). */
  alBaja?(bando: "a" | "d"): void;
  alTerminar(): void;
}

/** Convierte `var(--jugador-1)` (o un hex) en un `rgb(...)` que three.js entiende. */
function resolverColor(el: HTMLElement, css: string): string {
  const prueba = document.createElement("span");
  prueba.style.color = css;
  el.appendChild(prueba);
  const rgb = getComputedStyle(prueba).color;
  prueba.remove();
  return rgb || "#4aa3e8";
}

/** ¿Hay WebGL? (sin él —pruebas, equipos viejos— la batalla se omite y se ve el resultado). */
export function hayWebGL(): boolean {
  return (
    typeof WebGL2RenderingContext !== "undefined" || typeof WebGLRenderingContext !== "undefined"
  );
}

/**
 * Carga la escena de los dados (three.js, ~0,5 MB) cuando el navegador está libre, para que el primer
 * ataque no la procese a mitad de la animación de la cámara.
 */
export function precargarDados(): () => void {
  if (!hayWebGL()) return () => {};
  const cargar = () => void import("./dados3d").catch(() => {});
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(cargar, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(cargar, 1500);
  return () => window.clearTimeout(id);
}

/**
 * Capa sobre el mapa con los dados 3D de la batalla. Solo «Saltar» adelanta el resultado: un toque
 * en cualquier otra parte no hace nada. La escena se carga solo al primer ataque.
 */
export function BatallaDados(p: BatallaDadosProps) {
  const cont = useRef<HTMLDivElement>(null);
  const curso = useRef<BatallaEnCurso | null>(null);
  const alTerminar = useRef(p.alTerminar);
  const alBaja = useRef(p.alBaja);

  useEffect(() => {
    alTerminar.current = p.alTerminar;
    alBaja.current = p.alBaja;
  });

  // El mapa escucha los toques en su contenedor (nativo, antes que React): sin esto se quedaba con
  // el toque (arrastre) y «Saltar» no respondía.
  useEffect(() => {
    const el = cont.current;
    if (!el) return;
    const parar = (e: Event) => e.stopPropagation();
    for (const t of ["pointerdown", "pointerup", "mousedown", "touchstart", "wheel"]) {
      el.addEventListener(t, parar);
    }
    return () => {
      for (const t of ["pointerdown", "pointerup", "mousedown", "touchstart", "wheel"]) {
        el.removeEventListener(t, parar);
      }
    };
  }, []);

  useEffect(() => {
    const el = cont.current;
    if (!el) return;
    const geo = p.medir();
    if (!geo) {
      alTerminar.current();
      return;
    }
    let vigente = true;
    const sinMovimiento =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("./dados3d")
      .then(({ reproducirBatalla }) => {
        if (!vigente) return;
        curso.current = reproducirBatalla({
          contenedor: el,
          ancho: geo.ancho,
          alto: geo.alto,
          origen: geo.origen,
          destino: geo.destino,
          dadosAtacante: p.dadosAtacante,
          dadosDefensor: p.dadosDefensor,
          colorAtacante: resolverColor(el, p.colorAtacante),
          colorDefensor: resolverColor(el, p.colorDefensor),
          seguir: () => {
            const g = p.medir();
            return g ? { origen: g.origen, destino: g.destino } : null;
          },
          sinMovimiento,
          alBote: (bote) => sonar("dado", bote),
          alBaja: (bando) => {
            sonar("explosion");
            alBaja.current?.(bando);
          },
          alTerminar: () => alTerminar.current(),
        });
      })
      .catch(() => alTerminar.current()); // sin 3D: se sigue con el resultado normal
    return () => {
      vigente = false;
      curso.current?.destruir();
      curso.current = null;
    };
    // La batalla se monta una vez por tirada (el padre la identifica con `key`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={cont} className="batalla-dados" aria-hidden="true">
      <button type="button" className="batalla-saltar" onClick={() => curso.current?.saltar()}>
        Saltar ▸▸
      </button>
    </div>
  );
}
