// Lugares especiales del mapa (ADR-0043 y ADR-0049), opcionales: cuántos, cuáles y dónde se sortea en
// cada partida. Todo lo de aquí es público y puro.
import type {
  ApplyResult,
  Dinamicas,
  ErrorCode,
  GameEvent,
  GameState,
  PlaceType,
  PlayerId,
  Rng,
  TerritoryId,
} from "../protocol/tipos";
import type { Manejador } from "./aplicar";
import { neighbors } from "../maps/registro";
import { connectedOwned, isAdjacent, mapOf, ownedBy } from "./consultas";
import { bloqueoDeTurno } from "./refuerzo";

/** Ejércitos que da cada fábrica al empezar el turno de su dueño. */
export const PRODUCCION_FABRICA = 2;

/** De aquí se sacan, al azar, los lugares de cada partida: como mucho, estos de cada tipo. */
const BOLSA: readonly PlaceType[] = [
  ...(["arsenal", "arsenal", "arsenal", "arsenal"] as const),
  ...(["fortress", "fortress", "port", "port"] as const),
  ...(["factory", "factory", "airport", "airport", "radar"] as const),
];
/** Con menos costas que estas un puerto no llevaría a ninguna parte. */
const COSTAS_PARA_PUERTO = 4;

/** Territorios con alguna conexión por mar; en un mapa sin mar, todos. */
export function costas(state: GameState): Set<TerritoryId> {
  const mapa = mapOf(state);
  const conMar = mapa.adjacency.filter((a) => a[2]?.sea).flatMap((a) => [a[0], a[1]]);
  return new Set(conMar.length > 0 ? conMar : mapa.territories.map((t) => t.id));
}

/** Entre cuántos lugares se sortea, según lo grande que sea el mapa. */
export function cuantosLugares(territorios: number): { min: number; max: number } {
  const min = Math.max(3, Math.round(territorios / 9));
  return { min, max: Math.min(10, Math.max(min + 1, Math.round(territorios / 6))) };
}

/**
 * Sortea los lugares especiales: cuántos, de qué tipo y dónde. Uno por territorio, el puerto siempre en
 * la costa y, si se puede, sin que dos queden pegados.
 */
export function crearDinamicas(state: GameState, rng: Rng): Dinamicas {
  const todos = mapOf(state).territories.map((t) => t.id);
  const costeros = costas(state);
  const { min, max } = cuantosLugares(todos.length);
  const cuantos = min + rng.int(max - min + 1);
  const bolsa = BOLSA.filter((t) => t !== "port" || costeros.size >= COSTAS_PARA_PUERTO);
  const tipos = rng.shuffle(bolsa).slice(0, cuantos);
  // Un antimisiles sin misiles no sirve de nada: se cambia por un arsenal.
  if (!tipos.includes("arsenal")) {
    const i = tipos.indexOf("radar");
    if (i >= 0) tipos[i] = "arsenal";
  }
  const libres = rng.shuffle([...todos].sort());
  const places: Record<TerritoryId, PlaceType> = {};
  // Primero los puertos: son los que menos sitios tienen para elegir.
  for (const tipo of [...tipos].sort((a, b) => Number(b === "port") - Number(a === "port"))) {
    const caben = libres.filter(
      (t) => places[t] === undefined && (tipo !== "port" || costeros.has(t)),
    );
    const solo = caben.find((t) => !Object.keys(places).some((x) => isAdjacent(state, t, x)));
    const sitio = solo ?? caben[0];
    if (sitio !== undefined) places[sitio] = tipo;
  }
  return { places, loaded: [], resting: [], struck: [], shields: {}, portTargets: {} };
}

/** Los lugares de un tipo que tiene `p`, en el orden del sorteo. */
export function lugaresDe(state: GameState, p: PlayerId, tipo: PlaceType): TerritoryId[] {
  return Object.entries(state.dynamics?.places ?? {}).flatMap(([t, x]) =>
    x === tipo && state.territories[t]?.owner === p ? [t] : [],
  );
}

const sinClaves = (r: Record<string, string>, fuera: (clave: string, valor: string) => boolean) =>
  Object.fromEntries(Object.entries(r).filter(([c, v]) => !fuera(c, v)));

/** Los de un tipo que `p` puede usar ahora. */
export function listosDe(
  state: GameState,
  p: PlayerId,
  tipo: "arsenal" | "fortress",
): TerritoryId[] {
  const listos = state.dynamics?.loaded ?? [];
  return lugaresDe(state, p, tipo).filter((t) => listos.includes(t));
}

/**
 * Al empezar el turno de `p`: caen sus blindajes, sus arsenales y fortalezas quedan listos (salvo los que
 * usó en su turno anterior: van un turno sí y otro no) y sus fábricas dan ejércitos.
 */
export function alEmpezarTurno(
  state: GameState,
  p: PlayerId,
): { state: GameState; events: GameEvent[] } {
  const d = state.dynamics;
  if (!d) return { state, events: [] };
  const mio = (t: TerritoryId) => state.territories[t]?.owner === p;
  const porCargar = (tipo: PlaceType) =>
    lugaresDe(state, p, tipo).filter((t) => !d.resting.includes(t) && !d.loaded.includes(t));
  const nuevos = porCargar("arsenal");
  const fabricas = lugaresDe(state, p, "factory");
  const territories = { ...state.territories };
  for (const t of fabricas) {
    const x = territories[t] as GameState["territories"][TerritoryId];
    territories[t] = { ...x, armies: x.armies + PRODUCCION_FABRICA };
  }
  const events: GameEvent[] = [];
  if (nuevos.length > 0) events.push({ type: "BOMB_GRANTED", player: p, territories: nuevos });
  if (fabricas.length > 0)
    events.push({
      type: "TROOPS_PRODUCED",
      player: p,
      territories: fabricas,
      count: PRODUCCION_FABRICA,
    });
  return {
    state: {
      ...state,
      territories,
      dynamics: {
        ...d,
        loaded: [...d.loaded, ...nuevos, ...porCargar("fortress")],
        resting: d.resting.filter((t) => !mio(t)),
        struck: [],
        shields: sinClaves(d.shields, (_, t) => mio(t)),
        portTargets: {},
      },
    },
    events,
  };
}

/**
 * Cae el territorio `t`: lo que hubiera en él queda sin usar hasta el próximo turno del nuevo dueño y, si
 * era una fortaleza, lo que protegía deja de estarlo.
 */
export function alConquistar(state: GameState, t: TerritoryId): GameState {
  const d = state.dynamics;
  if (!d) return state;
  return {
    ...state,
    dynamics: {
      ...d,
      loaded: d.loaded.filter((x) => x !== t),
      resting: d.resting.filter((x) => x !== t),
      shields: sinClaves(d.shields, (fortaleza, x) => fortaleza === t || x === t),
    },
  };
}

/** ¿Está `t` protegido por una fortaleza? Nadie puede atacarlo ni lanzarle misiles. */
export function blindado(state: GameState, t: TerritoryId): boolean {
  return Object.values(state.dynamics?.shields ?? {}).includes(t);
}

/** ¿Puede `p` atacar `to` desde `from` por el puerto, sin ser vecinos? */
export function porPuerto(
  state: GameState,
  p: PlayerId,
  from: TerritoryId,
  to: TerritoryId,
): boolean {
  const d = state.dynamics;
  if (d?.places[from] !== "port" || from === to || state.territories[from]?.owner !== p)
    return false;
  const elegida = d.portTargets[from];
  return (elegida === undefined || elegida === to) && costas(state).has(to);
}

/** A dónde puede mover tropas `from`: lo unido por tierra propia y, con un aeropuerto en juego, más. */
export function destinosMovimiento(state: GameState, from: TerritoryId): Set<TerritoryId> {
  const unidos = connectedOwned(state, from);
  const dueno = state.territories[from]?.owner;
  if (!state.dynamics || dueno === null || dueno === undefined) return unidos;
  const porAire =
    state.dynamics.places[from] === "airport"
      ? ownedBy(state, dueno)
      : lugaresDe(state, dueno, "airport");
  return new Set([...unidos, ...porAire]);
}

/** ¿Está `t` a salvo de los misiles? Lo están el antimisiles y los vecinos de su mismo dueño. */
export function aSalvoDeMisiles(state: GameState, t: TerritoryId): boolean {
  const dueno = state.territories[t]?.owner;
  if (!state.dynamics || dueno === null || dueno === undefined) return false;
  return lugaresDe(state, dueno, "radar").some((r) => r === t || isAdjacent(state, r, t));
}

/** Enemigos (neutral incluido) a los que `p` puede lanzar un misil ahora. */
export function objetivosBomba(state: GameState, p: PlayerId): TerritoryId[] {
  if (listosDe(state, p, "arsenal").length === 0) return [];
  const mapa = mapOf(state);
  const alcance = new Set(ownedBy(state, p).flatMap((t) => neighbors(mapa, t)));
  return [...alcance].sort().filter((t) => {
    const x = state.territories[t];
    if (!x || x.owner === null || x.owner === p || x.armies < 2) return false;
    return (
      !state.dynamics?.struck.includes(t) && !blindado(state, t) && !aSalvoDeMisiles(state, t)
    );
  });
}

/** Propios que `p` puede proteger ahora (necesita una fortaleza lista). */
export function objetivosBlindaje(state: GameState, p: PlayerId): TerritoryId[] {
  if (listosDe(state, p, "fortress").length === 0) return [];
  return ownedBy(state, p).filter((t) => !blindado(state, t));
}

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

export const bomb: Manejador<"BOMB"> = (state, playerId, action) => {
  if (!state.dynamics) return rechazo("INVALID_ACTION");
  const fase = state.phase === "REINFORCE" || state.phase === "ATTACK";
  const bloqueo = bloqueoDeTurno(state, playerId, fase, { canje: true, porColocar: false });
  if (bloqueo) return rechazo(bloqueo);
  const listos = listosDe(state, playerId, "arsenal");
  if (listos.length === 0) return rechazo("INVALID_ACTION");
  const from = action.from ?? (listos[0] as TerritoryId);
  const t: unknown = action.territory;
  if (typeof t !== "string" || !objetivosBomba(state, playerId).includes(t)) {
    return rechazo("INVALID_TERRITORY");
  }
  if (!listos.includes(from)) return rechazo("INVALID_TERRITORY");
  const x = state.territories[t] as GameState["territories"][TerritoryId];
  const removed = Math.floor(x.armies / 2);
  const d = state.dynamics;
  return {
    ok: true,
    state: {
      ...state,
      territories: { ...state.territories, [t]: { ...x, armies: x.armies - removed } },
      dynamics: {
        ...d,
        loaded: d.loaded.filter((a) => a !== from),
        resting: [...d.resting, from],
        struck: [...d.struck, t],
      },
    },
    events: [{ type: "BOMB_DROPPED", player: playerId, territory: t, removed, from }],
    privateEvents: [],
  };
};

export const shield: Manejador<"SHIELD"> = (state, playerId, action) => {
  if (!state.dynamics) return rechazo("INVALID_ACTION");
  const bloqueo = bloqueoDeTurno(state, playerId, true, { canje: true, porColocar: false });
  if (bloqueo) return rechazo(bloqueo);
  const t: unknown = action.territory;
  const [from] = listosDe(state, playerId, "fortress");
  if (from === undefined) return rechazo("INVALID_ACTION");
  if (typeof t !== "string" || !objetivosBlindaje(state, playerId).includes(t)) {
    return rechazo("INVALID_TERRITORY");
  }
  const d = state.dynamics;
  return {
    ok: true,
    state: {
      ...state,
      dynamics: {
        ...d,
        loaded: d.loaded.filter((x) => x !== from),
        resting: [...d.resting, from],
        shields: { ...d.shields, [from]: t },
      },
    },
    events: [{ type: "SHIELD_RAISED", player: playerId, territory: t, from }],
    privateEvents: [],
  };
};

/** Como se guardaban antes de haber varios lugares (hasta el 2026-12-25). */
interface DinamicasAntiguas {
  arsenal: TerritoryId;
  port: TerritoryId;
  bombs: PlayerId[];
  resting: PlayerId[];
  shields: Record<PlayerId, TerritoryId>;
  portTarget: TerritoryId | null;
}

/** Una partida guardada con la forma antigua de los lugares especiales, puesta al día. */
export function actualizarEstado(state: GameState): GameState {
  const d = state.dynamics as Dinamicas | DinamicasAntiguas | undefined;
  if (!d || "places" in d) return state;
  const dueno = state.territories[d.arsenal]?.owner ?? "";
  return {
    ...state,
    dynamics: {
      places: { [d.port]: "port", [d.arsenal]: "arsenal" },
      loaded: d.bombs.includes(dueno) ? [d.arsenal] : [],
      resting: d.resting.includes(dueno) ? [d.arsenal] : [],
      struck: [],
      // Aquellos blindajes no salían de una fortaleza: cada uno se sostiene solo hasta que acabe.
      shields: Object.fromEntries(Object.values(d.shields).map((t) => [t, t])),
      portTargets: d.portTarget === null ? {} : { [d.port]: d.portTarget },
    },
  };
}
