// Siluetas de los territorios para dibujarlas en las cartas: el trazado y su caja (para encuadrarlo).
import { useEffect, useState } from "react";
import { cargarRecursosMapa } from "../../../mapa/recursos";
import { extraerSiluetas } from "../../../mapa/siluetas";

export interface SiluetaCarta {
  d: string;
  /** Caja del trazado: x, y, ancho, alto (en unidades del mapa). */
  caja: readonly [number, number, number, number];
}

/** Caja de un trazado con coordenadas absolutas (M/L/C…): mínimos y máximos de los pares. */
export function cajaDe(d: string): SiluetaCarta["caja"] {
  const n = (d.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/gi) ?? []).map(Number);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i + 1 < n.length; i += 2) {
    const x = n[i] as number;
    const y = n[i + 1] as number;
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return Number.isFinite(x0) ? [x0, y0, x1 - x0, y1 - y0] : [0, 0, 1, 1];
}

const cache = new Map<string, Promise<Map<string, SiluetaCarta>>>();

function cargar(mapa: string): Promise<Map<string, SiluetaCarta>> {
  let p = cache.get(mapa);
  if (!p) {
    p = cargarRecursosMapa(mapa).then(
      (r) => new Map(extraerSiluetas(r.svg).map((s) => [s.id, { d: s.d, caja: cajaDe(s.d) }])),
    );
    p.catch(() => cache.delete(mapa));
    cache.set(mapa, p);
  }
  return p;
}

/** Siluetas del mapa (vacío mientras cargan o si el mapa no tiene SVG). */
export function useSiluetasCartas(mapa: string): Map<string, SiluetaCarta> {
  const [siluetas, setSiluetas] = useState<Map<string, SiluetaCarta>>(() => new Map());
  useEffect(() => {
    let vivo = true;
    cargar(mapa)
      .then((s) => vivo && setSiluetas(s))
      .catch(() => undefined); // sin silueta: la carta lleva solo el símbolo
    return () => {
      vivo = false;
    };
  }, [mapa]);
  return siluetas;
}
