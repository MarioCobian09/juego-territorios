// Volumen de la música y de los efectos (0 a 1) y silencio total. Se guarda en este navegador.
export interface PreferenciasAudio {
  musica: number;
  efectos: number;
  silencio: boolean;
}

const CLAVE = "bastion.audio";
/** La música, de fondo: bajita de entrada. */
const INICIALES: PreferenciasAudio = { musica: 0.25, efectos: 0.6, silencio: false };

const oyentes = new Set<() => void>();

const volumen = (v: unknown, si: number): number =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : si;

function leer(): PreferenciasAudio {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) ?? "{}") as Partial<PreferenciasAudio> | null;
    return {
      musica: volumen(p?.musica, INICIALES.musica),
      efectos: volumen(p?.efectos, INICIALES.efectos),
      silencio: p?.silencio === true,
    };
  } catch {
    return INICIALES; // sin almacenamiento o dañado
  }
}

let actuales = leer();

export const preferenciasAudio = (): PreferenciasAudio => actuales;

export function cambiarAudio(cambio: Partial<PreferenciasAudio>): void {
  actuales = {
    musica: volumen(cambio.musica, actuales.musica),
    efectos: volumen(cambio.efectos, actuales.efectos),
    silencio: cambio.silencio ?? actuales.silencio,
  };
  try {
    localStorage.setItem(CLAVE, JSON.stringify(actuales));
  } catch {
    // sin almacenamiento: dura lo que la pestaña
  }
  for (const f of [...oyentes]) f();
}

export function alCambiarAudio(f: () => void): () => void {
  oyentes.add(f);
  return () => oyentes.delete(f);
}
