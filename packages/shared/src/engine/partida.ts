// Creación de la partida, configuración y presets (SPEC-REG-002), mazo (SPEC-REG-001 §10)
// y vista pública del estado (SPEC-ARQ-002 §4).
import type {
  ApplyResult,
  Card,
  ErrorCode,
  GameConfig,
  GameEvent,
  GameMode,
  GameState,
  PlayerColor,
  PlayerId,
  PrivateEvent,
  PublicGameState,
} from "../protocol/tipos";
import { MAX_JUGADORES } from "../protocol/tipos";
import { ROTACION_SIMBOLOS, type MapDefinition } from "../maps/definicion";
import { getMap } from "../maps/registro";
import type { Manejador } from "./aplicar";
import { conMisiones, startSetup } from "./preparacion";
import { crearDinamicas } from "./dinamicas";
import { createRng } from "./rng";
import { MAPA_REINOS } from "../reinos/datos";
import { empezarReinos } from "../reinos/motor";
import { publicarReinos } from "../reinos/publico";

/** Presets con nombre (el preset "custom" no fija valores). */
export type NombrePreset = Exclude<GameConfig["preset"], "custom">;

/** Opciones que fija un preset (tabla de SPEC-REG-002 §3). */
export type OpcionesPreset = Pick<
  GameConfig,
  | "territoryDistribution"
  | "initialPlacement"
  | "defenderDice"
  | "turnTimerSeconds"
  | "allowAutoAttack"
  | "showOdds"
>;

/** Claves de las opciones que fija un preset; cambiarlas a mano convierte el preset en "custom". */
export const OPCIONES_PRESET: readonly (keyof OpcionesPreset)[] = [
  "territoryDistribution",
  "initialPlacement",
  "defenderDice",
  "turnTimerSeconds",
  "allowAutoAttack",
  "showOdds",
];

/**
 * Valores de cada preset (SPEC-REG-002 §3). Dependen del modo: en "Oficial 2016" el reparto
 * es aleatorio en el modo misiones y por turnos (draft) en los demás.
 */
export const PRESETS: Readonly<Record<NombrePreset, (mode: GameMode) => OpcionesPreset>> = {
  // Colocación inicial siempre por turnos (ADR-0029): cada colocación se ve y se guarda al instante;
  // la simultánea (oculta hasta que todos confirman) queda en el motor pero ningún preset la usa.
  recommended: () => ({
    territoryDistribution: "random",
    initialPlacement: "one-by-one",
    defenderDice: "auto-max",
    // Sin límite de tiempo por defecto (ADR-0029): una mala conexión no debe costar la jugada. El
    // anfitrión puede activar un plazo en el lobby.
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
  }),
  "official-2016": (mode) => ({
    territoryDistribution: mode.type === "secret-missions" ? "random" : "draft",
    initialPlacement: "one-by-one",
    defenderDice: "defender-chooses",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
  }),
};

/** Devuelve una copia de la configuración con los valores del preset aplicados. No muta la entrada. */
export function applyPreset(config: GameConfig, preset: NombrePreset): GameConfig {
  return { ...config, ...PRESETS[preset](config.mode), preset };
}

// --- Validación ---

const PRESETS_VALIDOS: readonly unknown[] = ["recommended", "official-2016", "custom"];
const REPARTOS: readonly unknown[] = ["random", "draft"];
const COLOCACIONES: readonly unknown[] = ["simultaneous", "one-by-one", "automatic"];
const DADOS_DEFENSOR: readonly unknown[] = ["auto-max", "defender-chooses"];

/** Tope de `turnTimerSeconds` (SPEC-REG-001 §7): una hora. */
export const MAX_TURN_TIMER_SECONDS = 3600;
/** Tope de `rounds` en el modo límite de rondas (SPEC-REG-003 §5). */
export const MAX_ROUNDS = 500;

function esEnteroPositivo(x: unknown, max = Number.MAX_SAFE_INTEGER): boolean {
  return typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= max;
}

function modoValido(mode: unknown): mode is GameMode {
  if (typeof mode !== "object" || mode === null) return false;
  const m = mode as Record<string, unknown>;
  switch (m.type) {
    case "world-conquest":
    case "secret-missions":
    case "reinos":
      return true;
    case "headquarters":
      return typeof m.short === "boolean";
    case "turn-limit":
      return esEnteroPositivo(m.rounds, MAX_ROUNDS);
    default:
      return false;
  }
}

/**
 * Valida la configuración (y, si se da, el número real de jugadores). Devuelve
 * `INVALID_CONFIG` o null. No lanza aunque la entrada sea basura.
 */
export function validateConfig(config: GameConfig, playerCount?: number): ErrorCode | null {
  if (typeof config !== "object" || config === null) return "INVALID_CONFIG";
  const c = config as unknown as Record<string, unknown>;
  if (!PRESETS_VALIDOS.includes(c.preset)) return "INVALID_CONFIG";
  if (typeof c.mapId !== "string") return "INVALID_CONFIG";
  const mapa = getMap(c.mapId);
  if (!mapa) return "INVALID_CONFIG";

  const max = c.maxPlayers;
  if (typeof max !== "number" || !Number.isInteger(max) || max < 2 || max > MAX_JUGADORES) {
    return "INVALID_CONFIG";
  }
  if (max < mapa.players.min || max > mapa.players.max) return "INVALID_CONFIG";

  if (!modoValido(c.mode)) return "INVALID_CONFIG";
  if (c.mode.type === "reinos" && c.mapId !== MAPA_REINOS) return "INVALID_CONFIG";
  const sinDosJugadores = c.mode.type === "secret-missions" || c.mode.type === "headquarters";
  if (sinDosJugadores && (max === 2 || playerCount === 2)) return "INVALID_CONFIG";

  if (!REPARTOS.includes(c.territoryDistribution)) return "INVALID_CONFIG";
  if (!COLOCACIONES.includes(c.initialPlacement)) return "INVALID_CONFIG";
  if (!DADOS_DEFENSOR.includes(c.defenderDice)) return "INVALID_CONFIG";
  if (![undefined, "secret", "automatic"].includes(c.hqChoice as string | undefined)) {
    return "INVALID_CONFIG";
  }
  if (c.dynamics !== undefined && typeof c.dynamics !== "boolean") return "INVALID_CONFIG";
  if (
    c.turnTimerSeconds !== null &&
    !esEnteroPositivo(c.turnTimerSeconds, MAX_TURN_TIMER_SECONDS)
  ) {
    return "INVALID_CONFIG";
  }
  for (const k of ["allowAutoAttack", "showOdds", "allowSpectators", "fogOfWar"]) {
    if (typeof c[k] !== "boolean") return "INVALID_CONFIG";
  }

  if (playerCount !== undefined) {
    if (!Number.isInteger(playerCount) || playerCount < 2 || playerCount > max) {
      return "INVALID_CONFIG";
    }
  }
  return null;
}

// --- Mazo y territorios ---

/**
 * Mazo completo sin barajar (SPEC-REG-001 §10): una carta por territorio con el símbolo del
 * mapa (o rotando Infantería → Caballería → Artillería si falta) + 2 comodines.
 */
export function crearMazo(mapa: MapDefinition): Card[] {
  const cartas: Card[] = mapa.territories.map((t, i) => ({
    id: `c-${t.id}`,
    territory: t.id,
    symbol: t.cardSymbol ?? (ROTACION_SIMBOLOS[i % ROTACION_SIMBOLOS.length] as Card["symbol"]),
  }));
  cartas.push(
    { id: "comodin-1", territory: null, symbol: "wild" },
    { id: "comodin-2", territory: null, symbol: "wild" },
  );
  return cartas;
}

/** Todos los territorios del mapa sin dueño ni ejércitos. */
export function territoriosVacios(mapa: MapDefinition): GameState["territories"] {
  const territorios: GameState["territories"] = {};
  for (const t of mapa.territories) territorios[t.id] = { owner: null, armies: 0 };
  return territorios;
}

// --- Creación de la partida ---

/** Colores en el orden en que se asignan al crear la partida. */
export const ORDEN_COLORES: readonly PlayerColor[] = [
  "red",
  "blue",
  "green",
  "yellow",
  "purple",
  "orange",
  "gold",
  "violet",
  "brown",
  "lime",
];

/** Formato seguro de un id de jugador (sirve de clave en `players`, `hands`, etc.). */
export const FORMATO_ID_JUGADOR = /^[A-Za-z0-9_-]{1,32}$/;
/** Ids reservados: el dueño neutral y la clave que alteraría el prototipo de un objeto. */
export const IDS_RESERVADOS: readonly string[] = ["neutral", "__proto__"];

/** Lanza RangeError si algún id de jugador no es válido: vacío, con formato inseguro, reservado o repetido. */
function validarIdsJugadores(ids: readonly unknown[]): void {
  const vistos = new Set<string>();
  for (const id of ids) {
    if (typeof id !== "string" || !FORMATO_ID_JUGADOR.test(id) || IDS_RESERVADOS.includes(id)) {
      throw new RangeError(`createGame: id de jugador inválido (${JSON.stringify(id)})`);
    }
    if (vistos.has(id)) throw new RangeError(`createGame: id de jugador repetido (${id})`);
    vistos.add(id);
  }
}

/**
 * Crea la partida en `LOBBY`. El primer jugador es el anfitrión; los colores se asignan en
 * el orden de `PlayerColor`. Lanza si el mapa no existe, si hay más de 6 jugadores o si
 * algún id no es válido (lo llama el servidor, no el cliente).
 */
export function createGame(
  config: GameConfig,
  players: { id: PlayerId; name: string; isBot?: boolean }[],
  seed: number,
): GameState {
  const mapa = getMap(config.mapId);
  if (!mapa) throw new Error(`createGame: mapa desconocido ${config.mapId}`);
  if (players.length > ORDEN_COLORES.length) {
    throw new RangeError(`createGame: demasiados jugadores (${players.length})`);
  }
  validarIdsJugadores(players.map((p) => p.id));

  const jugadores: GameState["players"] = {};
  players.forEach((p, i) => {
    jugadores[p.id] = {
      name: p.name,
      color: ORDEN_COLORES[i] as PlayerColor,
      isHost: i === 0,
      isBot: p.isBot ?? false,
      ready: false,
      connection: "connected",
      eliminated: false,
      armiesToPlace: 0,
    };
  });

  const semilla = seed >>> 0;
  return {
    status: "LOBBY",
    config: structuredClone(config),
    players: jugadores,
    turnOrder: [],
    currentPlayer: null,
    phase: null,
    turn: 0,
    turnDeadline: null,
    territories: territoriosVacios(mapa),
    pendingConquestMove: null,
    pendingDefense: null,
    headquarters: null,
    tradesCount: 0,
    conqueredThisTurn: false,
    spectators: 0,
    hands: {},
    deck: [],
    missions: null,
    pendingHqChoices: {},
    seed: semilla,
    rngState: createRng(semilla).getState(),
    round: 0,
    fortifiedThisTurn: false,
    tradeRequiredByElimination: false,
    pendingAttack: null,
    lastWinner: null,
    setup: null,
  };
}

// --- Vista pública ---

/** Quién ya terminó la colocación secreta o la elección de capital (null fuera de ellas). */
function terminados(state: GameState): PlayerId[] | null {
  if (state.status === "SETUP_HQ") return state.turnOrder.filter((p) => p in state.pendingHqChoices);
  if (state.status === "SETUP_PLACE" && state.config.initialPlacement === "simultaneous") {
    return state.turnOrder.filter((p) => state.setup?.confirmed.includes(p) === true);
  }
  return null;
}

/**
 * Estado público (SPEC-ARQ-002 §4): copia solo los campos listados en la spec; `cardCount`
 * sale de `hands`. Nunca incluye manos, mazo, misiones, semilla, RNG ni datos de preparación.
 */
export function toPublicState(state: GameState): PublicGameState {
  const players: PublicGameState["players"] = {};
  for (const [id, p] of Object.entries(state.players)) {
    // Lista explícita: un campo nuevo de PlayerState no se publica hasta que se agregue aquí.
    players[id] = {
      name: p.name,
      color: p.color,
      isHost: p.isHost,
      isBot: p.isBot,
      ready: p.ready,
      connection: p.connection,
      eliminated: p.eliminated,
      cardCount: state.hands[id]?.length ?? 0,
      armiesToPlace: p.armiesToPlace,
      ...(p.substitute ? { substitute: p.substitute } : {}),
    };
  }
  return structuredClone({
    status: state.status,
    config: state.config,
    players,
    turnOrder: state.turnOrder,
    currentPlayer: state.currentPlayer,
    phase: state.phase,
    turn: state.turn,
    round: state.round,
    turnDeadline: state.turnDeadline,
    territories: state.territories,
    pendingConquestMove: state.pendingConquestMove,
    pendingDefense: state.pendingDefense,
    headquarters: state.headquarters,
    tradesCount: state.tradesCount,
    conqueredThisTurn: state.conqueredThisTurn,
    spectators: state.spectators,
    ...(state.dynamics ? { dynamics: state.dynamics } : {}),
    ...(terminados(state) ? { setupDone: terminados(state) as PlayerId[] } : {}),
    ...(state.reinos ? { reinos: publicarReinos(state.reinos) } : {}),
    ...(state.absences && Object.keys(state.absences).length > 0
      ? { absences: state.absences }
      : {}),
  });
}

// --- Acciones del lobby (las llama el despachador de aplicar.ts) ---

/** Claves de `GameConfig` que acepta UPDATE_CONFIG (las demás se ignoran). */
const CLAVES_CONFIG: readonly (keyof GameConfig)[] = [
  "mapId",
  "maxPlayers",
  "mode",
  ...OPCIONES_PRESET,
  "allowSpectators",
  "fogOfWar",
  "hqChoice",
  "dynamics",
];

/** Copia limpia de un modo ya validado (sin claves extra). */
function normalizarModo(mode: GameMode): GameMode {
  switch (mode.type) {
    case "headquarters":
      return { type: "headquarters", short: mode.short };
    case "turn-limit":
      return { type: "turn-limit", rounds: mode.rounds };
    default:
      return { type: mode.type };
  }
}

/** SET_READY: el jugador se marca (o desmarca) como listo. */
export const setReady: Manejador<"SET_READY"> = (state, playerId, action) => {
  if (state.status !== "LOBBY") return { ok: false, error: "WRONG_PHASE" };
  if (typeof action.ready !== "boolean") return { ok: false, error: "INVALID_ACTION" };
  const jugador = state.players[playerId] as GameState["players"][PlayerId];
  return aceptada({
    ...state,
    players: { ...state.players, [playerId]: { ...jugador, ready: action.ready } },
  });
};

/** PICK_COLOR: elige un color libre (`COLOR_TAKEN` si lo tiene otro jugador). */
export const pickColor: Manejador<"PICK_COLOR"> = (state, playerId, action) => {
  if (state.status !== "LOBBY") return { ok: false, error: "WRONG_PHASE" };
  if (!ORDEN_COLORES.includes(action.color)) return { ok: false, error: "INVALID_ACTION" };
  const ocupado = Object.entries(state.players).some(
    ([id, p]) => id !== playerId && p.color === action.color,
  );
  if (ocupado) return { ok: false, error: "COLOR_TAKEN" };
  const jugador = state.players[playerId] as GameState["players"][PlayerId];
  return aceptada({
    ...state,
    players: { ...state.players, [playerId]: { ...jugador, color: action.color } },
  });
};

/**
 * UPDATE_CONFIG (solo el anfitrión, solo en LOBBY). Mezcla las opciones conocidas; si trae
 * `preset` con nombre, lo aplica al final; si cambia una opción de preset, el preset pasa a
 * "custom"; con "official-2016", cambiar el modo recalcula el reparto. Si cambia el mapa,
 * se rehacen los territorios. Rechaza un `maxPlayers` menor que los jugadores de la sala y,
 * si se acepta, pone `ready = false` a todos (SPEC-ARQ-002 §2).
 */
export const updateConfig: Manejador<"UPDATE_CONFIG"> = (state, playerId, action) => {
  if (state.status !== "LOBBY") return { ok: false, error: "WRONG_PHASE" };
  if (!state.players[playerId]?.isHost) return { ok: false, error: "NOT_HOST" };
  const cambios: unknown = action.config;
  if (typeof cambios !== "object" || cambios === null || Array.isArray(cambios)) {
    return { ok: false, error: "INVALID_CONFIG" };
  }
  const c = cambios as Record<string, unknown>;

  const nueva = { ...state.config } as Record<string, unknown>;
  let tocoOpcion = false;
  for (const k of CLAVES_CONFIG) {
    if (!Object.hasOwn(c, k)) continue;
    if ((OPCIONES_PRESET as readonly string[]).includes(k) && nueva[k] !== c[k]) tocoOpcion = true;
    nueva[k] = c[k];
  }
  if (Object.hasOwn(c, "preset")) nueva.preset = c.preset;
  // Reinos solo se juega en Europa: elegirlo cambia el mapa y elegir otro mapa lo deja.
  if ((nueva.mode as GameMode | undefined)?.type === "reinos" && nueva.mapId !== MAPA_REINOS) {
    if (Object.hasOwn(c, "mode")) {
      nueva.mapId = MAPA_REINOS;
      const tope = getMap(MAPA_REINOS)?.players.max ?? 6;
      nueva.maxPlayers = Math.min(nueva.maxPlayers as number, tope);
    } else nueva.mode = { type: "world-conquest" };
  }
  if (validateConfig(nueva as unknown as GameConfig) !== null) {
    return { ok: false, error: "INVALID_CONFIG" };
  }
  // El cupo no puede quedar por debajo de los jugadores que ya están en la sala.
  if ((nueva.maxPlayers as number) < Object.keys(state.players).length) {
    return { ok: false, error: "INVALID_CONFIG" };
  }

  let config = { ...(nueva as unknown as GameConfig) };
  config.mode = normalizarModo(config.mode);
  if (Object.hasOwn(c, "preset") && config.preset !== "custom") {
    config = applyPreset(config, config.preset);
  } else if (tocoOpcion) {
    config.preset = "custom";
  } else if (config.preset === "official-2016") {
    config = applyPreset(config, "official-2016"); // recalcula el reparto según el modo
  }

  const territories =
    config.mapId === state.config.mapId
      ? state.territories
      : territoriosVacios(getMap(config.mapId) as MapDefinition);
  // Toda configuración aceptada pide confirmar de nuevo: nadie queda "listo" para una config que no vio.
  const players: GameState["players"] = {};
  for (const [id, p] of Object.entries(state.players)) players[id] = { ...p, ready: false };
  return aceptada({ ...state, config, territories, players });
};

/**
 * SET_TURN_TIMER (solo el anfitrión, en vivo): cambia el tiempo por turno desde este momento y
 * reinicia el plazo del turno en curso. En la preparación el plazo lo pone el núcleo.
 */
export const setTurnTimer: Manejador<"SET_TURN_TIMER"> = (state, playerId, action, _rng, now) => {
  if (!state.players[playerId]?.isHost) return { ok: false, error: "NOT_HOST" };
  if (state.status === "LOBBY" || state.status === "GAME_OVER") {
    return { ok: false, error: "WRONG_PHASE" };
  }
  const { seconds } = action;
  if (seconds !== null && !esEnteroPositivo(seconds, MAX_TURN_TIMER_SECONDS)) {
    return { ok: false, error: "INVALID_CONFIG" };
  }
  const config = { ...state.config, turnTimerSeconds: seconds };
  const turnDeadline =
    state.status === "IN_TURN"
      ? seconds === null
        ? null
        : now + seconds * 1000
      : state.turnDeadline;
  return aceptada({ ...state, config, turnDeadline }, [
    { type: "CONFIG_CHANGED", turnTimerSeconds: seconds },
  ]);
};

/**
 * SET_DEFENDER_DICE (solo el anfitrión, en vivo): cambia cómo se eligen los dados del defensor sin tocar
 * lo demás. No se acepta con una defensa pendiente (el defensor está decidiendo) ni al terminar la partida.
 */
export const setDefenderDice: Manejador<"SET_DEFENDER_DICE"> = (state, playerId, action) => {
  if (!state.players[playerId]?.isHost) return { ok: false, error: "NOT_HOST" };
  if (state.status === "GAME_OVER") return { ok: false, error: "WRONG_PHASE" };
  if (state.pendingDefense) return { ok: false, error: "WRONG_PHASE" };
  if (!DADOS_DEFENSOR.includes(action.mode)) return { ok: false, error: "INVALID_CONFIG" };
  return aceptada({ ...state, config: { ...state.config, defenderDice: action.mode } });
};

/**
 * START_GAME (solo el anfitrión): exige que todos los demás estén listos y una configuración
 * válida para el número real de jugadores. Sortea el orden de turno, arma y baraja el mazo
 * completo (Ruling C: los comodines no se apartan) y empieza la preparación.
 */
export const startGame: Manejador<"START_GAME"> = (state, playerId, _action, rng, now) => {
  if (state.status !== "LOBBY") return { ok: false, error: "WRONG_PHASE" };
  if (!state.players[playerId]?.isHost) return { ok: false, error: "NOT_HOST" };
  const ids = Object.keys(state.players);
  if (ids.some((id) => id !== playerId && !state.players[id]?.ready)) {
    return { ok: false, error: "PLAYERS_NOT_READY" };
  }
  if (validateConfig(state.config, ids.length) !== null) {
    return { ok: false, error: "INVALID_CONFIG" };
  }

  const turnOrder = rng.shuffle(ids);
  if (state.config.mode.type === "reinos") {
    const lista = empezarReinos({ ...state, turnOrder }, rng, now);
    return aceptada(lista, [{ type: "GAME_STARTED", turnOrder }]);
  }
  const deck = rng.shuffle(crearMazo(getMap(state.config.mapId) as MapDefinition));
  const hands: GameState["hands"] = {};
  for (const id of ids) hands[id] = [];

  let listo: GameState = { ...state, turnOrder, deck, hands };
  let privateEvents: { player: PlayerId; event: PrivateEvent }[] = [];
  // La misión se conoce desde el principio, para elegir territorios sabiendo qué buscas.
  if (state.config.mode.type === "secret-missions") {
    const reparto = conMisiones(listo, rng);
    listo = reparto.state;
    privateEvents = reparto.privateEvents;
  }
  if (state.config.dynamics) listo = { ...listo, dynamics: crearDinamicas(listo, rng) };
  const prep = startSetup(listo, rng);
  const events: GameEvent[] = [{ type: "GAME_STARTED", turnOrder }, ...prep.events];
  return { ...aceptada(prep.state, events), privateEvents } as ApplyResult;
};

/** Resultado aceptado sin eventos privados. */
function aceptada(state: GameState, events: GameEvent[] = []): ApplyResult {
  return { ok: true, state, events, privateEvents: [] };
}
