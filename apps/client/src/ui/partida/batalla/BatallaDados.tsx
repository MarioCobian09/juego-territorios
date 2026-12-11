import { useEffect, useRef, useState } from "react";
import { dur } from "../../../estado/velocidad";
import type { GeometriaBatalla } from "../../../mapa/MapView";
import type { BatallaEnCurso } from "./dados3d";

export interface BatallaDadosProps {
  /** Posiciones de los territorios con la cámara ya acercada (la da el mapa). */
  medir(): GeometriaBatalla | null;
  dadosAtacante: readonly number[];
  dadosDefensor: readonly number[];
  colorAtacante: string;
  colorDefensor: string;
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

/** ¿Gana el defensor la tirada? (pierde más el atacante: los empates son del defensor). */
export function ganaDefensor(atacante: readonly number[], defensor: readonly number[]): boolean {
  const a = [...atacante].sort((x, y) => y - x);
  const d = [...defensor].sort((x, y) => y - x);
  let pierdeA = 0;
  let pierdeD = 0;
  for (let i = 0; i < Math.min(a.length, d.length); i++) {
    if ((a[i] as number) > (d[i] as number)) pierdeD++;
    else pierdeA++;
  }
  return pierdeA > pierdeD;
}

/** Cuánto se queda a la vista «¡Defensor gana!» antes de cerrar la batalla (ms base). */
const MENSAJE_MS = 1300;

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
 * Capa sobre el mapa con los dados 3D de la batalla. Se pulsa «Saltar» (o en cualquier parte) para
 * ver ya el resultado. La escena se carga solo al primer ataque.
 */
export function BatallaDados(p: BatallaDadosProps) {
  const cont = useRef<HTMLDivElement>(null);
  const curso = useRef<BatallaEnCurso | null>(null);
  const alTerminar = useRef(p.alTerminar);
  const [mensaje, setMensaje] = useState(false);
  const defensorGana = ganaDefensor(p.dadosAtacante, p.dadosDefensor);
  const defensorGanaRef = useRef(defensorGana);

  useEffect(() => {
    alTerminar.current = p.alTerminar;
  });

  useEffect(() => {
    const el = cont.current;
    if (!el) return;
    const geo = p.medir();
    if (!geo) {
      alTerminar.current();
      return;
    }
    let vigente = true;
    let espera = 0;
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
          sinMovimiento,
          alTerminar: () => {
            if (!vigente) return;
            // Si gana el defensor, un aviso grande antes de cerrar.
            if (!defensorGanaRef.current) return alTerminar.current();
            setMensaje(true);
            espera = window.setTimeout(() => alTerminar.current(), dur(MENSAJE_MS));
          },
        });
      })
      .catch(() => alTerminar.current()); // sin 3D: se sigue con el resultado normal
    return () => {
      vigente = false;
      window.clearTimeout(espera);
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
      {mensaje && <p className="mensaje-batalla">¡Defensor gana!</p>}
    </div>
  );
}
