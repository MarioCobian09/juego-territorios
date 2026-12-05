// Estadísticas de la calibración (Tarea 12): percentiles, controles de continente y argumentos.
// Funciones puras, sin E/S, para poder probarlas en la suite de `packages/shared`.
import type { GameState, PlayerId, TerritoryId } from "../src/protocol/tipos";
import type { MapDefinition } from "../src/maps/definicion";

/** Media aritmética; 0 si no hay valores. */
export function media(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  let suma = 0;
  for (const v of valores) suma += v;
  return suma / valores.length;
}

/**
 * Percentil `p` (0–100) por el método del rango más cercano: el menor valor tal que al menos
 * el `p` % de los datos es menor o igual. NaN si no hay valores.
 */
export function percentil(valores: readonly number[], p: number): number {
  if (valores.length === 0) return Number.NaN;
  if (!(p >= 0 && p <= 100)) throw new RangeError(`percentil: p fuera de rango (${p})`);
  const orden = [...valores].sort((a, b) => a - b);
  const rango = Math.max(1, Math.ceil((p / 100) * orden.length));
  return orden[rango - 1] as number;
}

/** Un periodo continuo en que un mismo jugador posee todos los territorios de un continente. */
export interface Control {
  continente: string;
  /** Nunca el neutral: un continente en manos del neutral no cuenta como control. */
  jugador: PlayerId;
  /** Turno (campo `turn` del estado) en que empezó. */
  desde: number;
  /** Turno en que terminó (o el último turno de la partida, si seguía vigente). */
  hasta: number;
  /** `hasta − desde`, en turnos. */
  duracion: number;
  /** true si seguía vigente al terminar la partida. */
  vigenteAlFinal: boolean;
}

type Territorios = GameState["territories"];

/**
 * Sigue los controles de continente a lo largo de una partida. Se le pasa cada estado (por
 * ejemplo, desde `alAplicar` de `playGame`) con `observar`, y al final `cerrar`. Un control
 * empieza cuando un mismo jugador (ni nulo ni el neutral) tiene todos los territorios del continente y termina
 * en cuanto deja de tenerlos; su duración es la diferencia de `turn`. Un control vigente al
 * cerrar cuenta hasta el turno final.
 */
export class RastreadorContinentes {
  private readonly continentes: { id: string; territorios: TerritoryId[] }[];
  private readonly abiertos = new Map<string, { jugador: PlayerId; desde: number }>();
  readonly controles: Control[] = [];

  constructor(continentes: Record<string, readonly TerritoryId[]>) {
    this.continentes = Object.entries(continentes).map(([id, ts]) => ({
      id,
      territorios: [...ts],
    }));
  }

  /** Construye el rastreador con los continentes de un mapa. */
  static deMapa(mapa: MapDefinition): RastreadorContinentes {
    const porContinente: Record<string, TerritoryId[]> = {};
    for (const c of mapa.continents) porContinente[c.id] = [];
    for (const t of mapa.territories) porContinente[t.continent]?.push(t.id);
    return new RastreadorContinentes(porContinente);
  }

  /** Jugador dueño de todo el continente, o null si no lo tiene entero nadie (o el neutral). */
  private dueno(territorios: Territorios, ids: readonly TerritoryId[]): PlayerId | null {
    let dueno: PlayerId | null = null;
    for (const id of ids) {
      const o = territorios[id]?.owner ?? null;
      if (o === null || o === "neutral") return null;
      if (dueno === null) dueno = o;
      else if (o !== dueno) return null;
    }
    return dueno;
  }

  /** Registra el estado de los territorios en el turno `turn`. */
  observar(territorios: Territorios, turn: number): void {
    for (const c of this.continentes) {
      const dueno = this.dueno(territorios, c.territorios);
      const abierto = this.abiertos.get(c.id);
      if (abierto && abierto.jugador === dueno) continue;
      if (abierto) this.terminar(c.id, abierto, turn, false);
      if (dueno !== null) this.abiertos.set(c.id, { jugador: dueno, desde: turn });
    }
  }

  /** Cierra los controles vigentes en el turno final. */
  cerrar(turnFinal: number): void {
    for (const [id, abierto] of this.abiertos) this.terminar(id, abierto, turnFinal, true);
    this.abiertos.clear();
  }

  private terminar(
    continente: string,
    abierto: { jugador: PlayerId; desde: number },
    hasta: number,
    vigenteAlFinal: boolean,
  ): void {
    this.abiertos.delete(continente);
    this.controles.push({
      continente,
      jugador: abierto.jugador,
      desde: abierto.desde,
      hasta,
      duracion: hasta - abierto.desde,
      vigenteAlFinal,
    });
  }
}

/** Resultado de SPEC-MAP-003 CA-5 para un conjunto de continentes. */
export interface EvaluacionCa5 {
  /** Promedio de las duraciones medias de control de los continentes con al menos un control. */
  promedio: number;
  limite: number;
  /** Continentes cuya duración media supera el límite (2 × promedio). */
  exceden: string[];
  cumple: boolean;
}

/**
 * SPEC-MAP-003 CA-5: ningún continente se mantiene más del doble de turnos que el promedio.
 * Se interpreta como: duración media de control de cada continente ≤ 2 × promedio de las
 * duraciones medias de todos los continentes. Los continentes sin controles no entran.
 */
export function evaluarCa5(duracionMedia: Record<string, number | null>): EvaluacionCa5 {
  const medidos = Object.entries(duracionMedia).filter((e): e is [string, number] => e[1] !== null);
  const promedio = media(medidos.map(([, d]) => d));
  const limite = 2 * promedio;
  const exceden = medidos.filter(([, d]) => d > limite).map(([c]) => c);
  return { promedio, limite, exceden, cumple: exceden.length === 0 };
}

/** Resumen de los controles de un continente. */
export interface ResumenContinente {
  /** Veces que alguien lo completó. */
  veces: number;
  /** Duración media de todos los controles (turnos); null si no hubo. */
  media: number | null;
  /** Controles que seguían vigentes al terminar la partida. */
  vigentes: number;
  /** Duración media sin los controles vigentes al final; null si no queda ninguno. */
  mediaSinVigentes: number | null;
}

/** Por continente: veces completado, duración media de control (con y sin los vigentes al final). */
export function resumenContinentes(
  continentes: readonly string[],
  controles: readonly Control[],
): Record<string, ResumenContinente> {
  const out: Record<string, ResumenContinente> = {};
  for (const c of continentes) {
    const cs = controles.filter((x) => x.continente === c);
    const cerrados = cs.filter((x) => !x.vigenteAlFinal);
    out[c] = {
      veces: cs.length,
      media: cs.length > 0 ? media(cs.map((x) => x.duracion)) : null,
      vigentes: cs.length - cerrados.length,
      mediaSinVigentes: cerrados.length > 0 ? media(cerrados.map((x) => x.duracion)) : null,
    };
  }
  return out;
}

// --- Argumentos de `calibrate` ---

/** Partidas por combinación por defecto: solo esta cantidad reescribe el informe versionado. */
export const PARTIDAS_POR_DEFECTO = 2000;

/** Argumentos de `scripts/calibrar.ts` ya interpretados. */
export interface Argumentos {
  partidas: number;
  /** Ruta del informe, o null para imprimirlo por consola sin tocar el archivo versionado. */
  salida: string | null;
  /** Fecha que se anota en el informe (AAAA-MM-DD). */
  fecha: string;
  /** Comando tal como se ejecutó (sin el `--` que pnpm puede pasar). */
  comando: string;
}

/**
 * Interpreta `[--partidas N] [--salida ruta.md] [--fecha AAAA-MM-DD]`. Sin `--salida`, el
 * informe va a `salidaPorDefecto` solo si N es el valor por defecto (2000); con otro N se
 * imprime por consola (`salida` = null). `hoy` es la fecha por defecto. Lanza si un
 * argumento no es válido.
 */
export function leerArgumentos(
  argv: readonly string[],
  hoy: string,
  salidaPorDefecto: string,
): Argumentos {
  const args = argv.filter((a) => a !== "--");
  let partidas = PARTIDAS_POR_DEFECTO;
  let salida: string | null = null;
  let fecha = hoy;
  const valor = (i: number, nombre: string): string => {
    const v = args[i];
    if (v === undefined) throw new Error(`falta el valor de ${nombre}`);
    return v;
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--partidas") {
      const v = valor(++i, a);
      partidas = Number(v);
      if (!Number.isInteger(partidas) || partidas < 1) {
        throw new RangeError(`--partidas debe ser un entero positivo (${v})`);
      }
    } else if (a === "--salida") {
      salida = valor(++i, a);
    } else if (a === "--fecha") {
      fecha = valor(++i, a);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
        throw new RangeError(`--fecha debe tener el formato AAAA-MM-DD (${fecha})`);
      }
    } else {
      throw new Error(`argumento desconocido: ${String(a)}`);
    }
  }
  if (salida === null && partidas === PARTIDAS_POR_DEFECTO) salida = salidaPorDefecto;
  const comando = ["corepack pnpm calibrate", ...args].join(" ");
  return { partidas, salida, fecha, comando };
}
