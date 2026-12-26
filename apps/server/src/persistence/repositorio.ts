// Repositorio de partidas (ADR-0008, ADR-0027): la única puerta del servidor a la base. La
// interfaz `Repositorio` no menciona SQLite, así que el paso a PostgreSQL consiste en otra
// implementación (con `drizzle-orm/pg-core`) sin tocar el núcleo de la sala ni `recuperar.ts`.
import { and, asc, eq, inArray, lt } from "drizzle-orm";
import { actualizarEstado, getMap } from "@territorios/shared";
import type { GameEvent, GameState, PlayerId, RngState } from "@territorios/shared";
import { abrirBase, type Base, type BaseAbierta } from "./db";
import { ESQUEMA_ESTADO, acciones, asientos, partidas, type EstadoPartida } from "./esquema";
import type { Instantanea, RepositorioSala } from "../rooms/tipos";

/** Un asiento tal como se guarda. Los bots no tienen token (`tokenHash: null`). */
export interface AsientoGuardado {
  player: PlayerId;
  nombre: string;
  tokenHash: string | null;
  bot: boolean;
}

/** Lo que se guarda junto con el estado del juego. */
export interface ExtrasGuardado {
  /** Estado del RNG de los bots. */
  rngBots: RngState;
  asientos: AsientoGuardado[];
  /** Hora (ms, reloj del servidor) del cambio: pasa a ser `actualizada`. */
  ts: number;
}

/** Entrada del registro de acciones (para repeticiones, Fase 4). */
export interface RegistroAccion {
  jugador: string;
  /** Una `Action` del motor o un cambio del servidor (`{ type: "SISTEMA", motivo }`). */
  accion: unknown;
  eventos: GameEvent[];
  ts: number;
}

export interface PartidaGuardada {
  id: string;
  codigo: string;
  estado: EstadoPartida;
  seq: number;
  /** Estado completo del juego, incluido `rngState`. */
  juego: GameState;
  rngBots: RngState;
  asientos: AsientoGuardado[];
  creada: number;
  actualizada: number;
}

export interface NuevaPartida {
  id: string;
  codigo: string;
  juego: GameState;
  rngBots: RngState;
  ts: number;
}

/** Lo público de una partida guardada. */
export interface ResumenGuardado {
  estado: EstadoPartida;
  jugadores: number;
  maxPlayers: number;
  admiteEspectadores: boolean;
}

/**
 * Un error de la base sin los datos: Drizzle adjunta al error la consulta y sus parámetros
 * (estado de la partida, `token_hash`), que no deben llegar a los registros.
 */
export function errorSinDatos(operacion: string, e: unknown): Error {
  const causa = e instanceof Error && e.cause !== undefined ? e.cause : e;
  const bruto = causa instanceof Error ? causa.message : "error desconocido";
  const codigo = (causa as { code?: unknown } | null)?.code;
  const linea = (bruto.split("\n")[0] ?? "").slice(0, 200);
  return new Error(
    `base de datos (${operacion}): ${linea}${typeof codigo === "string" ? ` [${codigo}]` : ""}`,
  );
}

/** ¿Tiene el estado guardado la forma que el servidor necesita para reanudarlo? */
function formaValida(j: unknown, as: AsientoGuardado[]): boolean {
  if (typeof j !== "object" || j === null) return false;
  const g = j as Record<string, unknown>;
  const players = g["players"];
  if (typeof g["status"] !== "string" || typeof g["config"] !== "object" || g["config"] === null) {
    return false;
  }
  if (typeof g["territories"] !== "object" || g["territories"] === null) return false;
  // Si el mapa cambió de territorios desde que se guardó, esa partida ya no se puede seguir.
  const mapa = getMap(String((g["config"] as Record<string, unknown>)["mapId"]));
  const tierras = Object.keys(g["territories"]);
  if (tierras.length > 0 && !mapa?.territories.every((t) => tierras.includes(t.id))) return false;
  const reinos = g["reinos"] as { mercenarios?: unknown } | null | undefined;
  if (reinos && !Array.isArray(reinos.mercenarios)) return false;
  if (!Array.isArray(g["rngState"]) || g["rngState"].length !== 4) return false;
  if (typeof g["seed"] !== "number") return false;
  if (typeof players !== "object" || players === null || Array.isArray(players)) return false;
  const jugadores = players as Record<string, { isBot?: unknown } | null>;
  for (const a of as) {
    const p = jugadores[a.player];
    if (!p || Boolean(p.isBot) !== a.bot) return false;
    if (!a.bot && typeof a.tokenHash !== "string") return false;
  }
  // Todo jugador del estado tiene su asiento.
  return Object.keys(jugadores).every((id) => as.some((a) => a.player === id));
}

export interface Repositorio {
  /** Inserta la fila de una partida nueva (seq 0, sin asientos). Falla si el código ya existe. */
  crearPartida(p: NuevaPartida): Promise<void>;
  /**
   * Guarda el último estado, los asientos y, si se da, la entrada del registro, todo en una
   * transacción: o se guarda todo o nada.
   */
  guardarEstado(
    id: string,
    seq: number,
    estado: GameState,
    extras: ExtrasGuardado,
    registro?: RegistroAccion,
  ): Promise<void>;
  registrarAccion(
    id: string,
    seq: number,
    jugador: string,
    accion: unknown,
    eventos: GameEvent[],
    ts: number,
  ): Promise<void>;
  /** Partidas en `lobby` o `curso`, de la más antigua a la más nueva. */
  cargarActivas(): Promise<PartidaGuardada[]>;
  /** La partida en `lobby` o `curso` con ese código (para recuperar una sala pausada), o `null`. */
  cargarActiva(codigo: string): Promise<PartidaGuardada | null>;
  marcarTerminada(id: string): Promise<void>;
  /** Marca una partida en curso como abandonada: `cargarActivas` y `cargarActiva` ya no la devuelven. */
  marcarAbandonada(id: string): Promise<void>;
  /** Borra la partida (sus asientos y su registro incluidos). */
  borrar(id: string): Promise<void>;
  /**
   * Resumen público de una partida guardada (esté o no en memoria), o `null` si no existe.
   * Sirve a `GET /api/salas/:codigo` para las terminadas que ya no están en memoria.
   */
  consultarPartida(codigo: string): Promise<ResumenGuardado | null>;
  /**
   * Eventos públicos, en orden, de una partida **terminada** (estadísticas y repetición), o `null` si no
   * existe o no ha acabado. Con el `tokenHash` de un asiento de la partida, también mientras se juega
   * (estadísticas en vivo, ADR-0040).
   */
  cronica(codigo: string, tokenHash?: string): Promise<GameEvent[] | null>;
  /** ¿Algún registro (en cualquier estado) usa ya este código de sala? */
  existeCodigo(codigo: string): Promise<boolean>;
  /** Borra las partidas sin cambios desde antes de `antesDe` (ms). Devuelve cuántas. */
  purgar(antesDe: number): Promise<number>;
  cerrar(): void;
}

function estadoDe(juego: GameState): EstadoPartida {
  return juego.status === "LOBBY" ? "lobby" : juego.status === "GAME_OVER" ? "terminada" : "curso";
}

function rngDe(texto: string): RngState {
  const v: unknown = JSON.parse(texto);
  if (!Array.isArray(v) || v.length !== 4 || !v.every((x) => Number.isInteger(x))) {
    throw new Error("rng_bots corrupto");
  }
  return v as RngState;
}

class RepositorioSqlite implements Repositorio {
  readonly #db: Base;
  readonly #base: BaseAbierta;

  constructor(base: BaseAbierta) {
    this.#base = base;
    this.#db = base.db;
  }

  async crearPartida(p: NuevaPartida): Promise<void> {
    await this.#db.insert(partidas).values({
      id: p.id,
      codigo: p.codigo,
      estado: estadoDe(p.juego),
      seq: 0,
      estadoJson: JSON.stringify(p.juego),
      versionEstado: ESQUEMA_ESTADO,
      rngBots: JSON.stringify(p.rngBots),
      creada: p.ts,
      actualizada: p.ts,
    });
  }

  async guardarEstado(
    id: string,
    seq: number,
    estado: GameState,
    extras: ExtrasGuardado,
    registro?: RegistroAccion,
  ): Promise<void> {
    const db = this.#db;
    const lote = [
      db
        .update(partidas)
        .set({
          estado: estadoDe(estado),
          seq,
          estadoJson: JSON.stringify(estado),
          versionEstado: ESQUEMA_ESTADO,
          rngBots: JSON.stringify(extras.rngBots),
          actualizada: extras.ts,
        })
        .where(eq(partidas.id, id)),
      db.delete(asientos).where(eq(asientos.partidaId, id)),
      ...(extras.asientos.length > 0
        ? [
            db.insert(asientos).values(
              extras.asientos.map((a) => ({
                partidaId: id,
                playerId: a.player,
                nombre: a.nombre,
                tokenHash: a.tokenHash,
                esBot: a.bot,
              })),
            ),
          ]
        : []),
      ...(registro
        ? [
            db.insert(acciones).values({
              partidaId: id,
              seq,
              jugador: registro.jugador,
              accion: JSON.stringify(registro.accion),
              eventos: JSON.stringify(registro.eventos),
              ts: registro.ts,
            }),
          ]
        : []),
    ] as const;
    // `batch` es atómico (una transacción) y no cambia de conexión, a diferencia de
    // `transaction()`, que con `:memory:` abriría una base vacía.
    await db.batch(lote as unknown as Parameters<typeof db.batch>[0]);
  }

  async registrarAccion(
    id: string,
    seq: number,
    jugador: string,
    accion: unknown,
    eventos: GameEvent[],
    ts: number,
  ): Promise<void> {
    await this.#db.insert(acciones).values({
      partidaId: id,
      seq,
      jugador,
      accion: JSON.stringify(accion),
      eventos: JSON.stringify(eventos),
      ts,
    });
  }

  async cargarActiva(codigo: string): Promise<PartidaGuardada | null> {
    return (await this.#cargar(codigo))[0] ?? null;
  }

  async cargarActivas(): Promise<PartidaGuardada[]> {
    return this.#cargar();
  }

  async #cargar(codigo?: string): Promise<PartidaGuardada[]> {
    const activas = inArray(partidas.estado, ["lobby", "curso"]);
    const filas = await this.#db
      .select()
      .from(partidas)
      .where(codigo === undefined ? activas : and(activas, eq(partidas.codigo, codigo)))
      .orderBy(partidas.creada);
    const resultado: PartidaGuardada[] = [];
    for (const f of filas) {
      // Una fila ajena o ilegible no debe impedir arrancar: se avisa (sin datos) y se omite.
      try {
        if (f.versionEstado !== ESQUEMA_ESTADO) {
          console.error(
            `[base] la partida ${f.codigo} tiene la versión de estado ${f.versionEstado} (se espera ${ESQUEMA_ESTADO}); se omite`,
          );
          continue;
        }
        const as = await this.#db.select().from(asientos).where(eq(asientos.partidaId, f.id));
        const guardados = as.map((x) => ({
          player: x.playerId,
          nombre: x.nombre,
          tokenHash: x.tokenHash,
          bot: x.esBot,
        }));
        const juego: unknown = JSON.parse(f.estadoJson);
        if (!formaValida(juego, guardados)) {
          console.error(`[base] la partida ${f.codigo} no tiene la forma esperada; se omite`);
          continue;
        }
        resultado.push({
          id: f.id,
          codigo: f.codigo,
          estado: f.estado,
          seq: f.seq,
          juego: actualizarEstado(juego as GameState),
          rngBots: rngDe(f.rngBots),
          asientos: guardados,
          creada: f.creada,
          actualizada: f.actualizada,
        });
      } catch (e) {
        console.error(
          `[base] la partida ${f.codigo} no se pudo leer; se omite`,
          errorSinDatos("leer", e).message,
        );
      }
    }
    return resultado;
  }

  async marcarTerminada(id: string): Promise<void> {
    await this.#db.update(partidas).set({ estado: "terminada" }).where(eq(partidas.id, id));
  }

  async marcarAbandonada(id: string): Promise<void> {
    await this.#db.update(partidas).set({ estado: "abandonada" }).where(eq(partidas.id, id));
  }

  async borrar(id: string): Promise<void> {
    await this.#db.batch([
      this.#db.delete(acciones).where(eq(acciones.partidaId, id)),
      this.#db.delete(asientos).where(eq(asientos.partidaId, id)),
      this.#db.delete(partidas).where(eq(partidas.id, id)),
    ]);
  }

  async consultarPartida(codigo: string): Promise<ResumenGuardado | null> {
    const f = await this.#db
      .select({ estado: partidas.estado, json: partidas.estadoJson })
      .from(partidas)
      .where(eq(partidas.codigo, codigo))
      .limit(1);
    const fila = f[0];
    if (!fila) return null;
    const j = JSON.parse(fila.json) as {
      players?: Record<string, unknown>;
      config?: { maxPlayers?: number; allowSpectators?: boolean };
    };
    return {
      estado: fila.estado,
      jugadores: Object.keys(j.players ?? {}).length,
      maxPlayers: j.config?.maxPlayers ?? 0,
      admiteEspectadores: j.config?.allowSpectators ?? false,
    };
  }

  async cronica(codigo: string, tokenHash?: string): Promise<GameEvent[] | null> {
    const f = await this.#db
      .select({ id: partidas.id, estado: partidas.estado })
      .from(partidas)
      .where(and(eq(partidas.codigo, codigo), inArray(partidas.estado, ["curso", "terminada"])))
      .limit(1);
    const id = f[0]?.id;
    if (id === undefined) return null;
    if (f[0]?.estado === "curso") {
      if (tokenHash === undefined) return null;
      const propio = await this.#db
        .select({ player: asientos.playerId })
        .from(asientos)
        .where(and(eq(asientos.partidaId, id), eq(asientos.tokenHash, tokenHash)))
        .limit(1);
      if (propio.length === 0) return null;
    }
    const filas = await this.#db
      .select({ eventos: acciones.eventos })
      .from(acciones)
      .where(eq(acciones.partidaId, id))
      .orderBy(asc(acciones.seq));
    return filas.flatMap((x) => JSON.parse(x.eventos) as GameEvent[]);
  }

  async existeCodigo(codigo: string): Promise<boolean> {
    const f = await this.#db
      .select({ id: partidas.id })
      .from(partidas)
      .where(eq(partidas.codigo, codigo))
      .limit(1);
    return f.length > 0;
  }

  async purgar(antesDe: number): Promise<number> {
    const viejas = await this.#db
      .select({ id: partidas.id })
      .from(partidas)
      .where(lt(partidas.actualizada, antesDe));
    const ids = viejas.map((v) => v.id);
    if (ids.length === 0) return 0;
    await this.#db.batch([
      this.#db.delete(acciones).where(inArray(acciones.partidaId, ids)),
      this.#db.delete(asientos).where(inArray(asientos.partidaId, ids)),
      this.#db.delete(partidas).where(inArray(partidas.id, ids)),
    ]);
    return ids.length;
  }

  cerrar(): void {
    this.#base.cerrar();
  }
}

/** Abre (y migra) la base SQLite en `url` (`file:./data/dev.sqlite` o `:memory:`). */
export async function crearRepositorioSqlite(url: string): Promise<Repositorio> {
  return sinDatosEnErrores(new RepositorioSqlite(await abrirBase(url)));
}

/** Decora cada método para que un fallo salga sin la consulta ni sus parámetros (I-1). */
function sinDatosEnErrores(repo: Repositorio): Repositorio {
  const envuelto = {} as Record<string, unknown>;
  const nombres: (keyof Repositorio)[] = [
    "crearPartida",
    "guardarEstado",
    "registrarAccion",
    "cargarActivas",
    "cargarActiva",
    "marcarTerminada",
    "marcarAbandonada",
    "borrar",
    "consultarPartida",
    "cronica",
    "existeCodigo",
    "purgar",
  ];
  for (const n of nombres) {
    envuelto[n] = async (...args: unknown[]): Promise<unknown> => {
      try {
        return await (repo[n] as (...a: unknown[]) => Promise<unknown>)(...args);
      } catch (e) {
        throw errorSinDatos(n, e);
      }
    };
  }
  envuelto["cerrar"] = () => repo.cerrar();
  return envuelto as unknown as Repositorio;
}

/** Adaptador: el repositorio visto desde una sala (`RepositorioSala`) con el `id` de su partida. */
export function repositorioDeSala(repo: Repositorio, id: string): RepositorioSala {
  return {
    guardar(i: Instantanea): Promise<void> {
      return repo.guardarEstado(
        id,
        i.seq,
        i.estado,
        {
          rngBots: i.rngBots,
          ts: i.ts,
          asientos: i.asientos.map((a) => ({
            player: a.player,
            nombre: i.estado.players[a.player]?.name ?? a.player,
            tokenHash: a.tokenHash,
            bot: a.bot,
          })),
        },
        i.registro ?? undefined,
      );
    },
    borrar: () => repo.borrar(id),
    abandonar: () => repo.marcarAbandonada(id),
  };
}
