// Guardado de la partida local en el navegador (SPEC-ARQ-005 §5). No conoce el motor:
// guarda y devuelve datos JSON; el estado se tipa solo con `import type`.
import type { GameConfig, GameEvent, GameState, PlayerColor, PlayerId } from "@territorios/shared";

/** Clave de `localStorage` de la partida local. */
export const CLAVE_PARTIDA = "territorios:partida";
/** Versión del formato guardado: si no coincide, el guardado no se carga (se ofrece descartarlo). */
export const VERSION_GUARDADO = 1;
/**
 * Versión del esquema del motor (la forma de `GameState`). Si cambia el estado del motor, hay que
 * subirla: un guardado con otro esquema no se carga (se ofrece descartarlo). SPEC-ARQ-005 §5.
 */
export const ESQUEMA_MOTOR = 1;

export interface JugadorGuardado {
  id: PlayerId;
  nombre: string;
  color: PlayerColor;
  bot: boolean;
}

export interface Guardado {
  version: number;
  /** Esquema del motor con el que se guardó (`ESQUEMA_MOTOR`). */
  esquema: number;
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

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** ¿Tiene el guardado la forma que `SesionLocal` necesita? (solo la estructura, no las reglas) */
function formaValida(g: Partial<Guardado>): g is Guardado {
  const e: unknown = g.estado;
  if (!esObjeto(e) || typeof e.status !== "string") return false;
  if (!esObjeto(e.territories) || !esObjeto(e.players) || !esObjeto(e.hands)) return false;
  // Cada territorio y cada jugador tienen su contenido (no basta con que el contenedor exista).
  const territoriosOk = Object.values(e.territories).every(
    (t) => esObjeto(t) && typeof t.owner === "string" && typeof t.armies === "number",
  );
  const jugadoresOk = Object.values(e.players).every(
    (p) => esObjeto(p) && typeof p.name === "string" && typeof p.color === "string",
  );
  if (!territoriosOk || !jugadoresOk) return false;
  if (!Array.isArray(e.turnOrder)) return false;
  if (!esObjeto(g.config)) return false;
  if (!Array.isArray(g.rngBots) || g.rngBots.length !== 4) return false;
  if (!g.rngBots.every((n) => typeof n === "number" && Number.isFinite(n))) return false;
  return (
    Array.isArray(g.jugadores) &&
    g.jugadores.every(
      (j: unknown) =>
        esObjeto(j) &&
        typeof j.id === "string" &&
        typeof j.nombre === "string" &&
        typeof j.color === "string" &&
        typeof j.bot === "boolean",
    )
  );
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
    if (g.version !== VERSION_GUARDADO || g.esquema !== ESQUEMA_MOTOR) return null;
    if (!formaValida(g)) return null;
    return {
      ...g,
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
