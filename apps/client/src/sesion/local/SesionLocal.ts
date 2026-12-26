// Sesión local (Fase 1): guarda el GameState completo y es la única pieza que ve las manos y
// misiones de todos. Aplica las acciones con el motor, guarda tras cada una y mueve a los bots.
import {
  actualizarEstado,
  applyAction,
  createGame,
  esperaDeBot,
  recienEmpezada,
  getMap,
  nextActors,
  restoreRng,
} from "@territorios/shared";
import type {
  Action,
  GameConfig,
  GameEvent,
  GameState,
  PlayerColor,
  PlayerId,
  Rng,
} from "@territorios/shared";
import {
  cargarPartida,
  guardarPartida,
  ESQUEMA_MOTOR,
  VERSION_GUARDADO,
  type Guardado,
  type JugadorGuardado,
} from "../../almacen/almacen";
import type { MapId, ResultadoEnvio, Sesion, Vista } from "../tipos";
import { accionDeBot, crearRngBots, proximoBot, restaurarRngBots } from "./bots";
import { construirVista } from "../comun/vista";
import { dur } from "../../estado/velocidad";

/** Cuántos eventos públicos recientes conserva `eventos()`. */
export const MAX_EVENTOS = 50;
/** Pausa por defecto entre jugadas de bots, para que se vea (ms). */
export const PAUSA_BOTS_MS = 600;

export interface OpcionesSesionLocal {
  mapa: MapId;
  jugadores: { id: PlayerId; nombre: string; color: PlayerColor; bot: boolean }[];
  config: GameConfig;
  semilla: number;
}

export interface OpcionesJugarBots {
  /** Máximo de jugadas de bots (sin tope por defecto). */
  pasos?: number;
  /** Sin pausa entre jugadas (pruebas). */
  sinPausa?: boolean;
  /** Pausa entre jugadas en ms (por defecto PAUSA_BOTS_MS). */
  pausaMs?: number;
}

/** Cada cuántas jugadas de bots se cede el hilo aunque no haya pausa. */
const JUGADAS_POR_CESION = 25;

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class SesionLocal implements Sesion {
  private state: GameState;
  private readonly jugadores: JugadorGuardado[];
  private rngBots: Rng;
  private registro: GameEvent[];
  /** Todo lo ocurrido desde el principio; null si la partida se restauró (el guardado no lo trae). */
  private completa: GameEvent[] | null;
  private canjeTurno: number;
  /** Lo que pasó en la última jugada: los bots esperan a que se vea. */
  private ultimos: readonly GameEvent[];
  private readonly oyentes = new Set<() => void>();
  private botsActivos = false;
  /** Humanos pasados a bot por la ayuda de desarrollo (no se guardan). */
  private readonly automaticos = new Set<PlayerId>();
  private detenida = false;
  private guardadoCorrecto = true;

  constructor(datos: {
    state: GameState;
    jugadores: JugadorGuardado[];
    rngBots: Rng;
    eventos?: GameEvent[];
    canjeTurno?: number;
    /** Todos los eventos desde el principio (ausente en una partida restaurada). */
    cronica?: GameEvent[];
  }) {
    this.state = datos.state;
    this.jugadores = datos.jugadores;
    this.rngBots = datos.rngBots;
    this.registro = (datos.eventos ?? []).slice(-MAX_EVENTOS);
    this.completa = datos.cronica ?? null;
    this.canjeTurno = datos.canjeTurno ?? 0;
    // Recién empezada, también se ven el primer aviso de turno y lo que trae.
    this.ultimos = recienEmpezada(datos.state) ? (datos.cronica ?? datos.eventos ?? []) : [];
  }

  vista(para: PlayerId): Vista {
    return construirVista(this.state, para, this.canjeTurno);
  }

  enviar(jugador: PlayerId, accion: Action): ResultadoEnvio {
    const r = applyAction(this.state, jugador, accion, restoreRng(this.state.rngState), Date.now());
    if (!r.ok) return { ok: false, error: r.error }; // un rechazo no cambia nada ni guarda
    this.state = r.state;
    this.ultimos = r.events;
    for (const e of r.events) {
      if (e.type === "TURN_STARTED") this.canjeTurno = 0;
      else if (e.type === "CARDS_TRADED" && e.player === this.state.currentPlayer) {
        this.canjeTurno += e.armies;
      }
    }
    this.registro = [...this.registro, ...r.events].slice(-MAX_EVENTOS);
    this.completa?.push(...r.events);
    this.guardar();
    for (const cb of [...this.oyentes]) {
      try {
        cb();
      } catch (error) {
        // Un oyente que falla no debe impedir avisar a los demás ni dejar el envío a medias.
        console.error("SesionLocal: un oyente lanzó un error", error);
      }
    }
    return { ok: true, eventos: r.events };
  }

  suscribir(cb: () => void): () => void {
    this.oyentes.add(cb);
    return () => {
      this.oyentes.delete(cb);
    };
  }

  eventos(): GameEvent[] {
    return [...this.registro];
  }

  cronica(): GameEvent[] | null {
    return this.completa === null ? null : [...this.completa];
  }

  /** Jugadores con algo pendiente: el defensor, los que no confirmaron/eligieron cuartel o el jugador actual. */
  quienDecide(): PlayerId[] {
    return nextActors(this.state);
  }

  /** ¿Es `p` un bot? */
  esBot(p: PlayerId): boolean {
    return this.automaticos.has(p) || this.jugadores.find((j) => j.id === p)?.bot === true;
  }

  /**
   * Ayuda de desarrollo (`?auto=1`): pasa a un jugador humano a bot (sin guardarlo) y avisa a los oyentes
   * para que los bots sigan jugando por él. No se usa en la partida normal.
   */
  volverBot(p: PlayerId): void {
    if (this.esBot(p)) return;
    this.automaticos.add(p); // solo en memoria: no se guarda, al recargar vuelve a ser humano
    for (const cb of [...this.oyentes]) {
      try {
        cb();
      } catch (error) {
        console.error("SesionLocal: un oyente lanzó un error", error);
      }
    }
  }

  /**
   * Juega a los bots hasta que le toque a un humano, termine la partida o se agoten `pasos`.
   * Devuelve cuántas jugadas hizo. Una sola ejecución a la vez; `detener()` la corta.
   */
  async jugarBots(opciones: OpcionesJugarBots = {}): Promise<number> {
    if (this.botsActivos) return 0;
    this.botsActivos = true;
    this.detenida = false;
    const limite = opciones.pasos ?? Number.POSITIVE_INFINITY;
    const pausa = opciones.sinPausa ? 0 : opciones.pausaMs;
    let hechos = 0;
    try {
      while (hechos < limite && !this.detenida && this.state.status !== "GAME_OVER") {
        if (proximoBot(this.state, (p) => this.esBot(p)) === null) break;
        // La pausa por defecto sigue la velocidad elegida (se lee en cada jugada: puede cambiar).
        const ms =
          pausa ??
          dur(
            PAUSA_BOTS_MS +
              (this.state.reinos?.espera ?? 0) +
              esperaDeBot(this.state, this.ultimos),
          );
        if (ms > 0) await esperar(ms);
        else if (hechos > 0 && hechos % JUGADAS_POR_CESION === 0) await esperar(0); // cede el hilo
        if (this.detenida) break;
        // Se recalcula tras la pausa: mientras tanto pudo cambiar a quién le toca.
        const bot = proximoBot(this.state, (p) => this.esBot(p));
        if (bot === null) break;
        const accion = accionDeBot(this.state, bot, this.rngBots);
        const r = this.enviar(bot, accion);
        if (!r.ok) {
          throw new Error(`Acción de bot rechazada (${r.error}): ${bot} ${JSON.stringify(accion)}`);
        }
        hechos++;
      }
    } finally {
      this.botsActivos = false;
    }
    return hechos;
  }

  /** Corta una ejecución de `jugarBots` en curso (por ejemplo al salir de la partida). */
  detener(): void {
    this.detenida = true;
  }

  /** Estado completo: solo para el almacén y las pruebas, nunca para la interfaz. */
  estadoParaGuardar(): GameState {
    return this.state;
  }

  /** Guarda la partida en el almacén (se llama sola tras cada acción aceptada). */
  guardar(): void {
    const datos: Guardado = {
      version: VERSION_GUARDADO,
      esquema: ESQUEMA_MOTOR,
      config: this.state.config,
      estado: this.state,
      jugadores: this.jugadores,
      rngBots: this.rngBots.getState(),
      eventos: this.registro,
      canjeTurno: this.canjeTurno,
    };
    this.guardadoCorrecto = guardarPartida(datos);
  }

  /** ¿El último guardado se pudo hacer? (false → avisar al usuario de que la partida no se guarda). */
  guardadoOk(): boolean {
    return this.guardadoCorrecto;
  }

  /** Lo necesario para repetir la partida con la misma configuración (revancha). */
  opcionesRevancha(): Omit<OpcionesSesionLocal, "semilla"> {
    return {
      mapa: this.state.config.mapId,
      jugadores: this.jugadores.map((j) => ({ ...j })),
      config: structuredClone(this.state.config),
    };
  }
}

/**
 * Crea la partida y la deja en su primera fase de preparación: el primer jugador es el
 * anfitrión, los demás se marcan listos y se aplica START_GAME (motor con `createGame` +
 * acciones del lobby). El color de cada jugador es el pedido. Guarda el estado inicial.
 */
export function crearSesionLocal(opciones: OpcionesSesionLocal): SesionLocal {
  const { jugadores, semilla } = opciones;
  const ids = new Set(jugadores.map((j) => j.id));
  if (ids.size !== jugadores.length) throw new RangeError("crearSesionLocal: ids repetidos");
  if (jugadores.some((j) => j.nombre.trim() === "")) {
    throw new RangeError("crearSesionLocal: nombre vacío");
  }
  const colores = new Set(jugadores.map((j) => j.color));
  if (colores.size !== jugadores.length)
    throw new RangeError("crearSesionLocal: colores repetidos");
  const config: GameConfig = { ...opciones.config, mapId: opciones.mapa };

  let state = createGame(
    config,
    jugadores.map((j) => ({ id: j.id, name: j.nombre, isBot: j.bot })),
    semilla,
  );
  // Los colores del lobby: se asignan directamente (no hay otros jugadores que se los disputen).
  state = {
    ...state,
    players: Object.fromEntries(
      jugadores.map((j) => [
        j.id,
        { ...(state.players[j.id] as GameState["players"][string]), color: j.color },
      ]),
    ),
  };

  const ahora = Date.now();
  const cronica: GameEvent[] = [];
  const aplicar = (p: PlayerId, a: Action): void => {
    const r = applyAction(state, p, a, restoreRng(state.rngState), ahora);
    if (!r.ok) throw new Error(`crearSesionLocal: ${a.type} rechazado (${r.error})`);
    state = r.state;
    cronica.push(...r.events);
  };
  const anfitrion = jugadores[0];
  if (!anfitrion) throw new RangeError("crearSesionLocal: sin jugadores");
  for (const j of jugadores.slice(1)) aplicar(j.id, { type: "SET_READY", ready: true });
  aplicar(anfitrion.id, { type: "START_GAME" });

  const sesion = new SesionLocal({
    state,
    jugadores: jugadores.map((j) => ({ ...j })),
    rngBots: crearRngBots(semilla),
    cronica,
  });
  // Los eventos de arranque (GAME_STARTED…) van a la crónica, no al registro visible.
  sesion.guardar();
  return sesion;
}

/** Recupera la partida guardada; null si no hay o es de otra versión (nunca lanza). */
export function restaurarSesionLocal(): SesionLocal | null {
  const g = cargarPartida();
  if (!g) return null;
  // Si el mapa o el modo cambiaron desde que se guardó, esa partida ya no se puede seguir.
  const mapa = getMap(g.estado.config?.mapId);
  if (!mapa?.territories.every((t) => t.id in g.estado.territories)) return null;
  if (g.estado.reinos && !Array.isArray(g.estado.reinos.mercenarios)) return null;
  return new SesionLocal({
    state: actualizarEstado(g.estado),
    jugadores: g.jugadores,
    rngBots: restaurarRngBots(g.rngBots),
    eventos: g.eventos,
    canjeTurno: g.canjeTurno,
  });
}
