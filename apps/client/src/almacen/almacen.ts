// Guardado de la partida local en el navegador (SPEC-ARQ-005 §5). No conoce el motor:
// guarda y devuelve datos JSON; el estado se tipa solo con `import type`.
import type { GameConfig, GameEvent, GameState, PlayerColor, PlayerId } from "@territorios/shared";

/** Clave de `localStorage` de la partida local. */
export const CLAVE_PARTIDA = "territorios:partida";
/** Versión del formato guardado: si no coincide, el guardado no se carga (se ofrece descartarlo). */
export const VERSION_GUARDADO = 1;

export interface JugadorGuardado {
  id: PlayerId;
  nombre: string;
  color: PlayerColor;
  bot: boolean;
}

export interface Guardado {
  version: number;
  config: GameConfig;
  estado: GameState;
  jugadores: JugadorGuardado[];
  /** Estado del azar de los bots (para que la partida restaurada sea la misma). */
  rngBots: [number, number, number, number];
  /** Últimos eventos públicos (registro). */
  eventos: GameEvent[];
  /** Ejércitos obtenidos por canjes en el turno en curso (para el desglose de refuerzos). */
  canjeTurno: number;
}

function almacenamiento(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null; // acceso denegado (modo privado, cookies bloqueadas)
  }
}

/** Guarda la partida; devuelve false si el navegador no lo permite (cuota, modo privado). */
export function guardarPartida(datos: Guardado): boolean {
  const s = almacenamiento();
  if (!s) return false;
  try {
    s.setItem(CLAVE_PARTIDA, JSON.stringify(datos));
    return true;
  } catch {
    return false;
  }
}

/** ¿Hay algo guardado con la clave de la partida (de cualquier versión)? */
export function hayPartidaGuardada(): boolean {
  return almacenamiento()?.getItem(CLAVE_PARTIDA) != null;
}

/** Lee la partida guardada. Null si no hay, está corrupta o es de otra versión (nunca lanza ni carga a medias). */
export function cargarPartida(): Guardado | null {
  const s = almacenamiento();
  if (!s) return null;
  try {
    const texto = s.getItem(CLAVE_PARTIDA);
    if (texto === null) return null;
    const d: unknown = JSON.parse(texto);
    if (typeof d !== "object" || d === null) return null;
    const g = d as Partial<Guardado>;
    if (g.version !== VERSION_GUARDADO) return null;
    if (!g.estado || !g.config || !Array.isArray(g.jugadores) || !Array.isArray(g.rngBots)) {
      return null;
    }
    return {
      ...(g as Guardado),
      eventos: Array.isArray(g.eventos) ? g.eventos : [],
      canjeTurno: typeof g.canjeTurno === "number" ? g.canjeTurno : 0,
    };
  } catch {
    return null;
  }
}

/** Descarta la partida guardada. */
export function descartarPartida(): void {
  try {
    almacenamiento()?.removeItem(CLAVE_PARTIDA);
  } catch {
    /* sin almacenamiento: nada que descartar */
  }
}
