// Ayudantes de la sala en el lobby (Fase 2, SPEC-ARQ-002 §2): entrar, salir, bots, conexión
// y espectadores. Son funciones puras que usa el servidor; las acciones ADD_BOT y
// REMOVE_PLAYER las despacha `applyAction`.
import type { ApplyResult, ErrorCode, GameState, PlayerColor, PlayerId } from "../protocol/tipos";
import { normalizarNombre } from "../protocol/validar";
import type { Manejador } from "./aplicar";
import { FORMATO_ID_JUGADOR, IDS_RESERVADOS, ORDEN_COLORES } from "./partida";

/** Resultado de una operación de sala: el estado nuevo o el motivo del rechazo. */
export type ResultadoSala = { ok: true; state: GameState } | { ok: false; error: ErrorCode };

function rechazo(error: ErrorCode): ResultadoSala {
  return { ok: false, error };
}

/** Primer color de `ORDEN_COLORES` que no usa ningún jugador, o null si no queda ninguno. */
function primerColorLibre(state: GameState): PlayerColor | null {
  const usados = new Set(Object.values(state.players).map((p) => p.color));
  return ORDEN_COLORES.find((c) => !usados.has(c)) ?? null;
}

/** ¿Es `id` un id de jugador aceptable por el motor? */
function idValido(id: unknown): id is PlayerId {
  return typeof id === "string" && FORMATO_ID_JUGADOR.test(id) && !IDS_RESERVADOS.includes(id);
}

/**
 * Añade un jugador al lobby con el primer color libre. Solo en `LOBBY` (`WRONG_PHASE`); con la
 * sala llena (`maxPlayers`) devuelve `GAME_FULL`; un id inválido o repetido, o un nombre que
 * no pasa `normalizarNombre`, devuelve `INVALID_ACTION`. Si no hay anfitrión, el nuevo lo es.
 * Los bots entran listos.
 */
export function joinLobby(
  state: GameState,
  id: PlayerId,
  nombre: string,
  isBot = false,
): ResultadoSala {
  if (state.status !== "LOBBY") return rechazo("WRONG_PHASE");
  if (!idValido(id) || Object.hasOwn(state.players, id)) return rechazo("INVALID_ACTION");
  const limpio = normalizarNombre(nombre);
  if (limpio === null) return rechazo("INVALID_ACTION");
  if (Object.keys(state.players).length >= state.config.maxPlayers) return rechazo("GAME_FULL");
  const color = primerColorLibre(state);
  if (color === null) return rechazo("GAME_FULL");
  const hayAnfitrion = Object.values(state.players).some((p) => p.isHost);
  return {
    ok: true,
    state: {
      ...state,
      players: {
        ...state.players,
        [id]: {
          name: limpio,
          color,
          isHost: !hayAnfitrion,
          isBot,
          ready: isBot === true,
          connection: "connected",
          eliminated: false,
          armiesToPlace: 0,
        },
      },
    },
  };
}

/**
 * Quita a `id` del lobby. Si era el anfitrión, la anfitrionía pasa al siguiente humano (por
 * orden de asiento) o, si no queda ninguno, al primer bot. Solo en `LOBBY`.
 */
export function leaveLobby(state: GameState, id: PlayerId): ResultadoSala {
  if (state.status !== "LOBBY") return rechazo("WRONG_PHASE");
  if (typeof id !== "string" || !Object.hasOwn(state.players, id)) return rechazo("INVALID_ACTION");
  const eraAnfitrion = state.players[id]?.isHost === true;
  const players = { ...state.players };
  delete players[id];
  if (eraAnfitrion) {
    const restantes = Object.keys(players);
    const heredero =
      restantes.find((p) => players[p]?.isBot === false) ??
      restantes.find((p) => players[p]?.isBot === true);
    for (const p of restantes) {
      const jugador = players[p] as GameState["players"][PlayerId];
      players[p] = { ...jugador, isHost: p === heredero };
    }
  }
  return { ok: true, state: { ...state, players } };
}

/** Cambia el estado de conexión de un jugador. Un id desconocido deja el estado igual. */
export function setConnection(
  state: GameState,
  id: PlayerId,
  status: GameState["players"][PlayerId]["connection"],
): GameState {
  const jugador = Object.hasOwn(state.players, id) ? state.players[id] : undefined;
  if (!jugador || jugador.connection === status) return state;
  return { ...state, players: { ...state.players, [id]: { ...jugador, connection: status } } };
}

/** Fija el número de espectadores (entero ≥ 0; otro valor se ajusta al entero más cercano ≥ 0). */
export function setSpectators(state: GameState, n: number): GameState {
  const valor = Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : 0;
  if (state.spectators === valor) return state;
  return { ...state, spectators: valor };
}

/** Primer id `j1`, `j2`… libre. */
function idLibre(state: GameState): PlayerId {
  for (let k = 1; ; k++) {
    if (!Object.hasOwn(state.players, `j${k}`)) return `j${k}`;
  }
}

/** Primer «Bot n» (n ≥ 1) que no usa ningún jugador. */
function nombreDeBot(state: GameState): string {
  const usados = new Set(Object.values(state.players).map((p) => p.name));
  for (let n = 1; ; n++) {
    if (!usados.has(`Bot ${n}`)) return `Bot ${n}`;
  }
}

function aceptada(r: ResultadoSala): ApplyResult {
  if (!r.ok) return r;
  return { ok: true, state: r.state, events: [], privateEvents: [] };
}

/** ADD_BOT: el anfitrión añade un bot (nombre «Bot n», listo) en el lobby. */
export const addBot: Manejador<"ADD_BOT"> = (state, playerId) => {
  if (state.status !== "LOBBY") return { ok: false, error: "WRONG_PHASE" };
  if (!state.players[playerId]?.isHost) return { ok: false, error: "NOT_HOST" };
  return aceptada(joinLobby(state, idLibre(state), nombreDeBot(state), true));
};

/** REMOVE_PLAYER: el anfitrión quita a otro jugador (humano o bot) del lobby. */
export const removePlayer: Manejador<"REMOVE_PLAYER"> = (state, playerId, action) => {
  if (state.status !== "LOBBY") return { ok: false, error: "WRONG_PHASE" };
  if (!state.players[playerId]?.isHost) return { ok: false, error: "NOT_HOST" };
  const objetivo: unknown = action.player;
  if (
    typeof objetivo !== "string" ||
    objetivo === playerId ||
    !Object.hasOwn(state.players, objetivo)
  ) {
    return { ok: false, error: "INVALID_ACTION" };
  }
  return aceptada(leaveLobby(state, objetivo));
};
