// Preparación de la partida (SPEC-REG-001 §3 y §9, decisión 5 del plan): reparto de
// territorios (aleatorio o draft), colocación inicial (uno por uno o simultánea) y el
// neutral de las partidas de 2 jugadores.
import type {
  ApplyResult,
  ErrorCode,
  GameEvent,
  GameState,
  PlayerId,
  PrivateEvent,
  Rng,
  TerritoryId,
} from "../protocol/tipos";
import type { Manejador } from "./aplicar";
import { mapOf } from "./consultas";
import { startTurn } from "./refuerzo";
import { suggestHq } from "./sugerencias";
import { pozoDeMisiones, repartirMisiones } from "./victoria";

type Setup = NonNullable<GameState["setup"]>;
type Territorios = GameState["territories"];

/** Dueño de los territorios neutrales (partidas de 2 jugadores). */
const NEUTRAL = "neutral";

/** Ejércitos iniciales por número de jugadores (SPEC-REG-001 §3.3). */
const TABLA_EJERCITOS: Readonly<Record<number, number>> = {
  2: 40,
  3: 35,
  4: 30,
  5: 25,
  6: 25,
  // Más de 6 (ADR-0034): no viene en el reglamento; sigue bajando para que la preparación no se alargue.
  7: 22,
  8: 20,
  9: 20,
  10: 20,
};

/** Total inicial de cada jugador (y del neutral con 2 jugadores): el del mapa o el de la tabla. */
function totalInicial(state: GameState): number {
  const n = state.turnOrder.length;
  return mapOf(state).initialArmies?.[n] ?? TABLA_EJERCITOS[n] ?? 0;
}

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

function aceptada(
  r: { state: GameState; events: GameEvent[] },
  privateEvents: { player: PlayerId; event: PrivateEvent }[] = [],
): ApplyResult {
  return { ok: true, state: r.state, events: r.events, privateEvents };
}

function esDosJugadores(state: GameState): boolean {
  return state.turnOrder.length === 2;
}

/** ¿Es `t` el id de un territorio de la partida? (no lanza con basura) */
function territorioValido(state: GameState, t: unknown): t is TerritoryId {
  return typeof t === "string" && Object.hasOwn(state.territories, t);
}

/** ¿Es `c` un entero ≥ 1? */
function cantidadValida(c: unknown): c is number {
  return typeof c === "number" && Number.isInteger(c) && c >= 1;
}

/** Copia de `players` con `armiesToPlace` cambiado para cada jugador indicado. */
function conPendientes(state: GameState, cambios: Record<PlayerId, number>): GameState["players"] {
  const players = { ...state.players };
  for (const [p, n] of Object.entries(cambios)) {
    const jugador = players[p];
    if (jugador) players[p] = { ...jugador, armiesToPlace: n };
  }
  return players;
}

function pendientes(state: GameState, p: PlayerId): number {
  return state.players[p]?.armiesToPlace ?? 0;
}

/** Suma de lo que `p` dejó oculto (simultánea) en territorios de `dueno`. */
function oculto(state: GameState, setup: Setup, p: PlayerId, dueno: PlayerId): number {
  let total = 0;
  for (const [t, c] of Object.entries(setup.hidden[p] ?? {})) {
    if (state.territories[t]?.owner === dueno) total += c;
  }
  return total;
}

// --- Inicio ---

/**
 * Empieza la preparación tras START_GAME (el orden de turno y el mazo ya están sorteados).
 * Con 2 jugadores el reparto siempre es aleatorio en 3 partes (decisión 5).
 */
export function startSetup(state: GameState, rng: Rng): { state: GameState; events: GameEvent[] } {
  const total = totalInicial(state);
  const ids = mapOf(state).territories.map((t) => t.id);

  if (state.config.territoryDistribution === "draft" && !esDosJugadores(state)) {
    const players = conPendientes(
      state,
      Object.fromEntries(state.turnOrder.map((p) => [p, total])),
    );
    const setup = setupNuevo(state, 0);
    return {
      state: {
        ...state,
        status: "SETUP_CLAIM",
        players,
        currentPlayer: state.turnOrder[0] ?? null,
        setup,
      },
      events: [],
    };
  }

  // Reparto aleatorio: 1 ejército por territorio.
  const barajados = rng.shuffle(ids);
  const assignments: Record<TerritoryId, PlayerId | "neutral"> = {};
  if (esDosJugadores(state)) {
    // 3 montones: floor(N/3) para cada jugador y el resto al neutral.
    const parte = Math.floor(barajados.length / 3);
    barajados.forEach((t, i) => {
      const dueno = i < parte ? state.turnOrder[0] : i < 2 * parte ? state.turnOrder[1] : NEUTRAL;
      assignments[t] = dueno as PlayerId | "neutral";
    });
  } else {
    // En ronda empezando por turnOrder[0].
    barajados.forEach((t, i) => {
      assignments[t] = state.turnOrder[i % state.turnOrder.length] as PlayerId;
    });
  }

  const territories: Territorios = { ...state.territories };
  const recibidos: Record<PlayerId, number> = {};
  for (const p of state.turnOrder) recibidos[p] = 0;
  for (const [t, dueno] of Object.entries(assignments)) {
    territories[t] = { owner: dueno, armies: 1 };
    if (dueno !== NEUTRAL) recibidos[dueno] = (recibidos[dueno] ?? 0) + 1;
  }
  const players = conPendientes(
    state,
    Object.fromEntries(state.turnOrder.map((p) => [p, total - (recibidos[p] ?? 0)])),
  );
  const repartido = { ...state, players, territories };
  const neutrales = Object.values(assignments).filter((d) => d === NEUTRAL).length;
  const neutralToPlace = esDosJugadores(state) ? total - neutrales : 0;

  const r = trasReparto(repartido, neutralToPlace);
  return { state: r.state, events: [{ type: "TERRITORIES_ASSIGNED", assignments }, ...r.events] };
}

function setupNuevo(state: GameState, neutralToPlace: number): Setup {
  const hidden: Setup["hidden"] = {};
  const neutralShare: Setup["neutralShare"] = {};
  for (const p of state.turnOrder) hidden[p] = {};
  if (esDosJugadores(state)) {
    // El primero en el orden coloca la mitad redondeada hacia arriba (decisión 5).
    const [p1, p2] = state.turnOrder as [PlayerId, PlayerId];
    neutralShare[p1] = Math.ceil(neutralToPlace / 2);
    neutralShare[p2] = Math.floor(neutralToPlace / 2);
  }
  return {
    placeIndex: 0,
    roundOwnPlaced: 0,
    roundNeutralPlaced: 0,
    neutralToPlace,
    hidden,
    confirmed: [],
    neutralShare,
  };
}

/** Pasa a `SETUP_PLACE`. La simultánea no tiene jugador actual; uno por uno empieza el primero con pendientes. */
function empezarColocacion(
  state: GameState,
  neutralToPlace: number,
): { state: GameState; events: GameEvent[] } {
  const setup = setupNuevo(state, neutralToPlace);
  const base: GameState = { ...state, status: "SETUP_PLACE", currentPlayer: null, setup };
  if (state.config.initialPlacement === "simultaneous") return { state: base, events: [] };
  return pasarTurnoColocacion(base, 0);
}

/**
 * Con los territorios ya repartidos (ADR-0039): en Cuartel General primero se elige la capital y
 * después se colocan los ejércitos; en los demás modos se coloca directamente.
 */
function trasReparto(
  state: GameState,
  neutralToPlace: number,
): { state: GameState; events: GameEvent[] } {
  if (state.config.mode.type !== "headquarters") return empezarColocacion(state, neutralToPlace);
  if (state.config.hqChoice !== "automatic") {
    const setup = setupNuevo(state, neutralToPlace);
    const s: GameState = { ...state, status: "SETUP_HQ", currentPlayer: null, setup };
    return { state: s, events: [] };
  }
  const elecciones: Record<PlayerId, TerritoryId> = {};
  for (const p of state.turnOrder) {
    const t = suggestHq(state, p);
    if (t !== null) elecciones[p] = t;
  }
  return empezarColocacion({ ...state, pendingHqChoices: elecciones }, neutralToPlace);
}

// --- Draft ---

/** CLAIM (draft): el jugador de turno toma un territorio libre con 1 ejército. */
export const claim: Manejador<"CLAIM"> = (state, playerId, action, rng, now) => {
  if (state.status !== "SETUP_CLAIM" || !state.setup) return rechazo("WRONG_PHASE");
  if (state.currentPlayer !== playerId) return rechazo("NOT_YOUR_TURN");
  const t = action.territory;
  if (!territorioValido(state, t) || state.territories[t]?.owner !== null) {
    return rechazo("INVALID_TERRITORY");
  }

  const territories: Territorios = { ...state.territories, [t]: { owner: playerId, armies: 1 } };
  const players = conPendientes(state, { [playerId]: pendientes(state, playerId) - 1 });
  const evento: GameEvent = { type: "ARMIES_PLACED", player: playerId, territory: t, count: 1 };
  const s: GameState = { ...state, territories, players };

  if (Object.values(territories).some((x) => x.owner === null)) {
    const placeIndex = (state.setup.placeIndex + 1) % state.turnOrder.length;
    return aceptada({
      state: {
        ...s,
        currentPlayer: state.turnOrder[placeIndex] ?? null,
        setup: { ...state.setup, placeIndex },
      },
      events: [evento],
    });
  }
  // Sin territorios libres: empieza la colocación (el draft no existe con 2 jugadores).
  const r = trasReparto(s, 0);
  return cerrar({ state: r.state, events: [evento, ...r.events] }, rng, now);
};

// --- Colocación ---

/**
 * Busca, desde el índice `desde` de `turnOrder` (en ronda), al siguiente jugador con
 * ejércitos propios pendientes y le da el turno de colocación. Si nadie tiene, reparte los
 * neutrales que queden (2 jugadores) y deja `status` en `SETUP_PLACE` con
 * `currentPlayer = null` y `setup.placeIndex = -1` para que el llamador termine la preparación.
 */
function pasarTurnoColocacion(
  state: GameState,
  desde: number,
): { state: GameState; events: GameEvent[] } {
  const setup = state.setup as Setup;
  const n = state.turnOrder.length;
  for (let k = 0; k < n; k++) {
    const i = (desde + k) % n;
    const p = state.turnOrder[i] as PlayerId;
    if (pendientes(state, p) > 0) {
      return {
        state: {
          ...state,
          currentPlayer: p,
          setup: { ...setup, placeIndex: i, roundOwnPlaced: 0, roundNeutralPlaced: 0 },
        },
        events: [],
      };
    }
  }

  // Nadie tiene propios pendientes: el sistema reparte los neutrales restantes uno a uno
  // en los territorios neutrales en orden de id (decisión 5).
  const events: GameEvent[] = [];
  let territories = state.territories;
  if (setup.neutralToPlace > 0) {
    territories = { ...territories };
    const neutrales = Object.keys(territories)
      .filter((t) => territories[t]?.owner === NEUTRAL)
      .sort();
    const extra: Record<TerritoryId, number> = {};
    for (let i = 0; i < setup.neutralToPlace && neutrales.length > 0; i++) {
      const t = neutrales[i % neutrales.length] as TerritoryId;
      extra[t] = (extra[t] ?? 0) + 1;
    }
    for (const t of neutrales) {
      const c = extra[t];
      if (c === undefined) continue;
      const actual = territories[t] as Territorios[TerritoryId];
      territories[t] = { ...actual, armies: actual.armies + c };
      events.push({ type: "ARMIES_PLACED", player: NEUTRAL, territory: t, count: c });
    }
  }
  return {
    state: {
      ...state,
      territories,
      currentPlayer: null,
      setup: { ...setup, placeIndex: -1, neutralToPlace: 0 },
    },
    events,
  };
}

/** ¿Terminó la colocación uno por uno? (marcado por `pasarTurnoColocacion`) */
function colocacionTerminada(state: GameState): boolean {
  return state.setup?.placeIndex === -1;
}

/** Cierra la acción de colocación: si ya no queda nada, termina la preparación. */
function cerrar(r: { state: GameState; events: GameEvent[] }, rng: Rng, now: number): ApplyResult {
  if (!colocacionTerminada(r.state)) return aceptada(r);
  const fin = finishSetup(r.state, rng, now);
  return aceptada({ state: fin.state, events: [...r.events, ...fin.events] }, fin.privateEvents);
}

/**
 * Lo que `p` aún puede colocar ahora en `SETUP_PLACE`: propios y neutrales. En la simultánea,
 * lo que le falta (propios y su parte de neutrales) si no confirmó; uno por uno, lo que le
 * queda de su ronda si es su turno (1 propio, o hasta 2 + 1 neutral con 2 jugadores). Ceros
 * en otro caso. Lo usan los manejadores de colocación y `validActions`.
 */
export function colocacionPendiente(
  state: GameState,
  p: PlayerId,
): { propios: number; neutrales: number } {
  const setup = state.setup;
  const nada = { propios: 0, neutrales: 0 };
  if (state.status !== "SETUP_PLACE" || !setup || !state.turnOrder.includes(p)) return nada;
  const dos = esDosJugadores(state);
  if (state.config.initialPlacement === "simultaneous") {
    if (setup.confirmed.includes(p)) return nada;
    return {
      propios: pendientes(state, p) - oculto(state, setup, p, p),
      neutrales: dos ? (setup.neutralShare[p] ?? 0) - oculto(state, setup, p, NEUTRAL) : 0,
    };
  }
  if (state.currentPlayer !== p) return nada;
  // Por turnos coloca todo de una vez: todos sus propios y, con 2 jugadores, su parte de neutrales.
  return {
    propios: pendientes(state, p),
    neutrales: dos ? Math.min(setup.neutralShare[p] ?? 0, setup.neutralToPlace) : 0,
  };
}

/** Anota en `hidden` (privado) lo que `p` lleva colocado, para poder retirarlo; `delta` negativo lo quita. */
function anotar(setup: Setup, p: PlayerId, t: TerritoryId, delta: number): Setup["hidden"] {
  const propio = { ...(setup.hidden[p] ?? {}) };
  const n = (propio[t] ?? 0) + delta;
  if (n > 0) propio[t] = n;
  else delete propio[t];
  return { ...setup.hidden, [p]: propio };
}

/**
 * Lo que `p` colocó en la preparación y aún puede retirar (UNPLACE), por territorio: mientras no
 * confirme (simultánea) o mientras siga siendo su turno de colocación (uno por uno).
 */
export function colocacionRetirable(state: GameState, p: PlayerId): Record<TerritoryId, number> {
  const setup = state.setup;
  if (state.status !== "SETUP_PLACE" || !setup) return {};
  const puede =
    state.config.initialPlacement === "simultaneous"
      ? !setup.confirmed.includes(p)
      : state.currentPlayer === p;
  return puede ? { ...(setup.hidden[p] ?? {}) } : {};
}

/**
 * Colocación simultánea: lo que `p` lleva puesto en secreto, por territorio, también después de confirmar
 * (aún no está en `territories` hasta que confirman todos). Vacío en los demás modos.
 */
export function colocacionOculta(state: GameState, p: PlayerId): Record<TerritoryId, number> {
  if (state.status !== "SETUP_PLACE" || state.config.initialPlacement !== "simultaneous") return {};
  return { ...(state.setup?.hidden[p] ?? {}) };
}

/** Uno por uno: si el jugador actual completó su ronda, pasa el turno de colocación. */
function quizaPasarTurno(state: GameState): { state: GameState; events: GameEvent[] } {
  const setup = state.setup as Setup;
  const p = state.currentPlayer as PlayerId;
  const { propios, neutrales } = colocacionPendiente(state, p);
  if (propios > 0 || neutrales > 0) return { state, events: [] };
  return pasarTurnoColocacion(state, setup.placeIndex + 1);
}

/** PLACE en `SETUP_PLACE`: uno por uno (el jugador de turno) o simultánea (oculto). */
export const placeSetup: Manejador<"PLACE"> = (state, playerId, action, rng, now) => {
  const setup = state.setup;
  if (state.status !== "SETUP_PLACE" || !setup) return rechazo("WRONG_PHASE");
  const simultanea = state.config.initialPlacement === "simultaneous";
  if (simultanea) {
    if (setup.confirmed.includes(playerId)) return rechazo("WRONG_PHASE");
  } else if (state.currentPlayer !== playerId) {
    return rechazo("NOT_YOUR_TURN");
  }
  const t = action.territory;
  if (!territorioValido(state, t)) return rechazo("INVALID_TERRITORY");
  if (state.territories[t]?.owner !== playerId) return rechazo("NOT_OWNER");
  const count = action.count;
  if (!cantidadValida(count)) return rechazo("INVALID_COUNT");

  if (simultanea) {
    if (count > colocacionPendiente(state, playerId).propios) return rechazo("INVALID_COUNT");
    const hidden = anotar(setup, playerId, t, count);
    return aceptada({ state: { ...state, setup: { ...setup, hidden } }, events: [] });
  }

  if (count > colocacionPendiente(state, playerId).propios) return rechazo("INVALID_COUNT");

  const actual = state.territories[t] as Territorios[TerritoryId];
  const s: GameState = {
    ...state,
    territories: { ...state.territories, [t]: { ...actual, armies: actual.armies + count } },
    players: conPendientes(state, { [playerId]: pendientes(state, playerId) - count }),
    setup: {
      ...setup,
      roundOwnPlaced: setup.roundOwnPlaced + count,
      hidden: anotar(setup, playerId, t, count),
    },
  };
  const evento: GameEvent = { type: "ARMIES_PLACED", player: playerId, territory: t, count };
  const r = quizaPasarTurno(s);
  return cerrar({ state: r.state, events: [evento, ...r.events] }, rng, now);
};

/** PLACE_NEUTRAL (2 jugadores): 1 ejército en un territorio neutral. */
export const placeNeutral: Manejador<"PLACE_NEUTRAL"> = (state, playerId, action, rng, now) => {
  const setup = state.setup;
  if (state.status !== "SETUP_PLACE" || !setup || !esDosJugadores(state)) {
    return rechazo("WRONG_PHASE");
  }
  const simultanea = state.config.initialPlacement === "simultaneous";
  if (simultanea) {
    if (setup.confirmed.includes(playerId)) return rechazo("WRONG_PHASE");
  } else if (state.currentPlayer !== playerId) {
    return rechazo("NOT_YOUR_TURN");
  }
  if (colocacionPendiente(state, playerId).neutrales <= 0) return rechazo("WRONG_PHASE");
  const t = action.territory;
  if (!territorioValido(state, t)) return rechazo("INVALID_TERRITORY");
  if (state.territories[t]?.owner !== NEUTRAL) return rechazo("NOT_OWNER");

  if (simultanea) {
    const hidden = anotar(setup, playerId, t, 1);
    return aceptada({ state: { ...state, setup: { ...setup, hidden } }, events: [] });
  }

  const actual = state.territories[t] as Territorios[TerritoryId];
  const s: GameState = {
    ...state,
    territories: { ...state.territories, [t]: { ...actual, armies: actual.armies + 1 } },
    setup: {
      ...setup,
      hidden: anotar(setup, playerId, t, 1),
      roundNeutralPlaced: setup.roundNeutralPlaced + 1,
      neutralToPlace: setup.neutralToPlace - 1,
      neutralShare: { ...setup.neutralShare, [playerId]: (setup.neutralShare[playerId] ?? 0) - 1 },
    },
  };
  const evento: GameEvent = { type: "ARMIES_PLACED", player: NEUTRAL, territory: t, count: 1 };
  const r = quizaPasarTurno(s);
  return cerrar({ state: r.state, events: [evento, ...r.events] }, rng, now);
};

/**
 * UNPLACE: retira ejércitos que el propio jugador colocó (suyos o neutrales) y se los devuelve para
 * volver a colocarlos. Solo lo suyo, y solo antes de terminar su colocación.
 */
export const unplace: Manejador<"UNPLACE"> = (state, playerId, action) => {
  const setup = state.setup;
  if (state.status !== "SETUP_PLACE" || !setup) return rechazo("WRONG_PHASE");
  const simultanea = state.config.initialPlacement === "simultaneous";
  if (simultanea) {
    if (setup.confirmed.includes(playerId)) return rechazo("WRONG_PHASE");
  } else if (state.currentPlayer !== playerId) {
    return rechazo("NOT_YOUR_TURN");
  }
  const { territory: t, count } = action;
  if (!territorioValido(state, t)) return rechazo("INVALID_TERRITORY");
  if (!cantidadValida(count)) return rechazo("INVALID_COUNT");
  const puestos = setup.hidden[playerId] ?? {};
  if (!Object.hasOwn(puestos, t) || count > (puestos[t] ?? 0)) return rechazo("INVALID_COUNT");

  const hidden = anotar(setup, playerId, t, -count);
  if (simultanea) {
    return aceptada({ state: { ...state, setup: { ...setup, hidden } }, events: [] });
  }

  const actual = state.territories[t] as Territorios[TerritoryId];
  const neutral = actual.owner === NEUTRAL;
  const s: GameState = {
    ...state,
    territories: { ...state.territories, [t]: { ...actual, armies: actual.armies - count } },
    players: neutral
      ? state.players
      : conPendientes(state, { [playerId]: pendientes(state, playerId) + count }),
    setup: neutral
      ? {
          ...setup,
          hidden,
          roundNeutralPlaced: setup.roundNeutralPlaced - count,
          neutralToPlace: setup.neutralToPlace + count,
          neutralShare: {
            ...setup.neutralShare,
            [playerId]: (setup.neutralShare[playerId] ?? 0) + count,
          },
        }
      : { ...setup, hidden, roundOwnPlaced: setup.roundOwnPlaced - count },
  };
  const player = neutral ? NEUTRAL : playerId;
  return aceptada({ state: s, events: [{ type: "ARMIES_REMOVED", player, territory: t, count }] });
};

/**
 * CONFIRM_PLACEMENT (simultánea): exige no tener propios ni neutrales (su parte) pendientes.
 * Cuando todos confirmaron se aplican las colocaciones ocultas y se emiten los ARMIES_PLACED.
 */
export const confirmPlacement: Manejador<"CONFIRM_PLACEMENT"> = (
  state,
  playerId,
  _action,
  rng,
  now,
) => {
  const setup = state.setup;
  if (
    state.status !== "SETUP_PLACE" ||
    !setup ||
    state.config.initialPlacement !== "simultaneous" ||
    setup.confirmed.includes(playerId)
  ) {
    return rechazo("WRONG_PHASE");
  }
  const { propios, neutrales } = colocacionPendiente(state, playerId);
  if (propios > 0 || neutrales > 0) return rechazo("INVALID_COUNT");

  const confirmed = [...setup.confirmed, playerId];
  if (!state.turnOrder.every((p) => confirmed.includes(p))) {
    return aceptada({ state: { ...state, setup: { ...setup, confirmed } }, events: [] });
  }

  // Revelación: se aplican las colocaciones de todos a la vez.
  const territories: Territorios = { ...state.territories };
  const events: GameEvent[] = [];
  for (const p of state.turnOrder) {
    for (const [t, c] of Object.entries(setup.hidden[p] ?? {})) {
      const actual = territories[t] as Territorios[TerritoryId];
      territories[t] = { ...actual, armies: actual.armies + c };
      const jugador = actual.owner === NEUTRAL ? NEUTRAL : p;
      events.push({ type: "ARMIES_PLACED", player: jugador, territory: t, count: c });
    }
  }
  const players = conPendientes(state, Object.fromEntries(state.turnOrder.map((p) => [p, 0])));
  const revelado: GameState = {
    ...state,
    territories,
    players,
    setup: { ...setup, confirmed, neutralToPlace: 0 },
  };
  const fin = finishSetup(revelado, rng, now);
  return aceptada({ state: fin.state, events: [...events, ...fin.events] }, fin.privateEvents);
};

// --- Fin ---

/**
 * Termina la preparación y borra `setup`:
 * - Cuartel general: revela las capitales elegidas antes de colocar y empieza el turno 1. Si no hay
 *   (partida guardada con el orden anterior), pasa a `SETUP_HQ` y empieza al elegirlas.
 * - Misiones secretas: ya se repartieron al empezar; solo una partida guardada con el orden
 *   anterior las reparte aquí (MISSION_ASSIGNED privado).
 */
export function finishSetup(
  state: GameState,
  rng: Rng,
  now = 0,
): {
  state: GameState;
  events: GameEvent[];
  privateEvents: { player: PlayerId; event: PrivateEvent }[];
} {
  const base: GameState = { ...state, setup: null };
  const modo = state.config.mode.type;
  if (modo === "headquarters") {
    if (state.turnOrder.every((p) => Object.hasOwn(state.pendingHqChoices, p))) {
      return { ...revelarCapitales(base, state.pendingHqChoices, now), privateEvents: [] };
    }
    return {
      state: { ...base, status: "SETUP_HQ", currentPlayer: null, phase: null, turnDeadline: null },
      events: [],
      privateEvents: [],
    };
  }

  const reparto =
    modo === "secret-missions" && !base.missions ? conMisiones(base, rng) : undefined;
  const s = reparto?.state ?? base;
  const r = startTurn(s, s.turnOrder[0] as PlayerId, now);
  return { state: r.state, events: r.events, privateEvents: reparto?.privateEvents ?? [] };
}

/** Reparte las misiones secretas (decisión 7) y avisa a cada quien de la suya, en orden de turno. */
export function conMisiones(
  state: GameState,
  rng: Rng,
): { state: GameState; privateEvents: { player: PlayerId; event: PrivateEvent }[] } {
  const missions = repartirMisiones(pozoDeMisiones(state), state.turnOrder, rng);
  const privateEvents: { player: PlayerId; event: PrivateEvent }[] = [];
  for (const p of state.turnOrder) {
    const m = missions[p];
    // Copia: el evento no comparte referencias con el estado.
    if (m)
      privateEvents.push({
        player: p,
        event: { type: "MISSION_ASSIGNED", mission: structuredClone(m) },
      });
  }
  return { state: { ...state, missions }, privateEvents };
}

/** Capitales a la vista: se retiran sus cartas del mazo y empieza el turno 1. */
function revelarCapitales(
  state: GameState,
  elecciones: Record<PlayerId, TerritoryId>,
  now: number,
): { state: GameState; events: GameEvent[] } {
  const headquarters: Record<PlayerId, TerritoryId> = {};
  for (const p of state.turnOrder) headquarters[p] = elecciones[p] as TerritoryId;
  const retiradas = new Set(Object.values(headquarters).map((x) => `c-${x}`));
  const revelado: GameState = {
    ...state,
    headquarters,
    pendingHqChoices: {},
    deck: state.deck.filter((c) => !retiradas.has(c.id)),
  };
  const r = startTurn(revelado, state.turnOrder[0] as PlayerId, now);
  return {
    state: r.state,
    events: [{ type: "HQ_REVEALED", headquarters: { ...headquarters } }, ...r.events],
  };
}

// --- Cuartel general (SPEC-REG-003 §4.1) ---

/**
 * CHOOSE_HQ: en SETUP_HQ, cada jugador elige en secreto uno de sus territorios (se guarda en
 * `pendingHqChoices`, que no es público). Cuando eligieron todos se pasa a colocar los ejércitos;
 * las capitales se revelan al terminar.
 */
export const chooseHq: Manejador<"CHOOSE_HQ"> = (state, playerId, action, rng, now) => {
  if (state.status !== "SETUP_HQ") return rechazo("WRONG_PHASE");
  if (Object.hasOwn(state.pendingHqChoices, playerId)) return rechazo("WRONG_PHASE");
  const t: unknown = action.territory;
  if (!territorioValido(state, t)) return rechazo("INVALID_TERRITORY");
  if (state.territories[t]?.owner !== playerId) return rechazo("NOT_OWNER");

  const elecciones = { ...state.pendingHqChoices, [playerId]: t };
  const s: GameState = { ...state, pendingHqChoices: elecciones };
  if (!state.turnOrder.every((p) => Object.hasOwn(elecciones, p))) {
    return aceptada({ state: s, events: [] });
  }
  // Orden anterior (partida guardada): la colocación ya se hizo.
  if (!state.setup) return aceptada(revelarCapitales(s, elecciones, now));
  return cerrar(empezarColocacion(s, state.setup.neutralToPlace), rng, now);
};
