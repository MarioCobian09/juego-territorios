// Velocidad de las animaciones (ADR-0029). Una sola fuente para la cámara, la pintura del mapa,
// los dados, los contadores y el ritmo de los bots. «Normal» es algo más lenta que la duración
// base de cada animación; «×2» la duplica (útil contra bots). Se guarda en este navegador.

export type Velocidad = 1 | 2;

const CLAVE = "bastion.velocidad";
/** Normal = las duraciones base × LENTITUD (un poco más pausado que antes). */
const LENTITUD = 1.3;

const oyentes = new Set<() => void>();

function almacen(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

let actual: Velocidad = almacen()?.getItem(CLAVE) === "2" ? 2 : 1;

export function velocidad(): Velocidad {
  return actual;
}

export function cambiarVelocidad(v: Velocidad): void {
  actual = v;
  try {
    almacen()?.setItem(CLAVE, String(v));
  } catch {
    // sin almacenamiento: dura lo que la pestaña
  }
  for (const f of [...oyentes]) f();
}

export function alCambiarVelocidad(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}

/** Duración real de una animación cuya duración base es `ms`. */
export function dur(ms: number): number {
  return (ms * LENTITUD) / actual;
}

/** Reloj de animación: cuánto «avanza» la animación por cada ms real. */
export function ritmo(): number {
  return actual / LENTITUD;
}

/** Un cuadro que tarda más que esto (equipo lento, pestaña oculta) no adelanta la animación de golpe. */
const CUADRO_MAX_MS = 60;

/**
 * Reloj de una animación: se le da la hora en cada cuadro y devuelve cuánto lleva. Cambiar de velocidad a
 * medias solo afecta a lo que falta.
 */
export function relojAnimacion(inicio: number): (ahora: number) => number {
  let previo = inicio;
  let t = 0;
  return (ahora) => {
    t += Math.min(CUADRO_MAX_MS, Math.max(0, ahora - previo)) * ritmo();
    previo = ahora;
    return t;
  };
}
