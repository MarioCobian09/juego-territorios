// Dinámicas de mapa (ADR-0043), opcionales: Arsenal (bomba), Puerto (ataque a una costa lejana) y
// Fortaleza (blindaje). Todo lo de aquí es público y puro.
import type {
  Action,
  ApplyResult,
  ErrorCode,
  GameEvent,
  GameState,
  PlayerId,
  Rng,
  TerritoryId,
} from "../protocol/tipos";
import type { Manejador } from "./aplicar";
import { neighbors } from "../maps/registro";
import { controlsContinent, mapOf, ownedBy } from "./consultas";
import { bloqueoDeTurno } from "./refuerzo";

/** Lo que suma el blindaje a cada dado del defensor (tope 6). */
export const BONO_BLINDAJE = 1;

/** Territorios con alguna conexión por mar; en un mapa sin mar, todos. */
export function costas(state: GameState): Set<TerritoryId> {
  const mapa = mapOf(state);
  const conMar = mapa.adjacency.filter((a) => a[2]?.sea).flatMap((a) => [a[0], a[1]]);
  return new Set(conMar.length > 0 ? conMar : mapa.territories.map((t) => t.id));
}

/** Sortea dónde quedan el arsenal y el puerto (nunca en el mismo sitio). */
export function crearDinamicas(state: GameState, rng: Rng): NonNullable<GameState["dynamics"]> {
  const costeros = [...costas(state)].sort();
  const port = costeros[rng.int(costeros.length)] as TerritoryId;
  const resto = mapOf(state)
    .territories.map((t) => t.id)
    .filter((t) => t !== port);
  const arsenal = resto[rng.int(resto.length)] as TerritoryId;
  return { arsenal, port, bombs: [], resting: [], shields: {}, portTarget: null };
}

/** Al empezar el turno de `p`: cae su blindaje, se libera el puerto y el arsenal da la bomba. */
export function alEmpezarTurno(
  state: GameState,
  p: PlayerId,
): { state: GameState; events: GameEvent[] } {
  const d = state.dynamics;
  if (!d) return { state, events: [] };
  const shields = { ...d.shields };
  delete shields[p];
  const descansa = d.resting.includes(p);
  const gana = !descansa && !d.bombs.includes(p) && state.territories[d.arsenal]?.owner === p;
  return {
    state: {
      ...state,
      dynamics: {
        ...d,
        shields,
        portTarget: null,
        resting: d.resting.filter((x) => x !== p),
        bombs: gana ? [...d.bombs, p] : d.bombs,
      },
    },
    events: gana ? [{ type: "BOMB_GRANTED", player: p }] : [],
  };
}

/** ¿Puede `p` atacar `to` desde `from` por el puerto, sin ser vecinos? */
export function porPuerto(
  state: GameState,
  p: PlayerId,
  from: TerritoryId,
  to: TerritoryId,
): boolean {
  const d = state.dynamics;
  if (!d || from !== d.port || from === to || state.territories[from]?.owner !== p) return false;
  return (d.portTarget === null || d.portTarget === to) && costas(state).has(to);
}

/** Enemigos (neutral incluido) a los que `p` puede tirar su bomba ahora. */
export function objetivosBomba(state: GameState, p: PlayerId): TerritoryId[] {
  if (!state.dynamics?.bombs.includes(p)) return [];
  const mapa = mapOf(state);
  const alcance = new Set(ownedBy(state, p).flatMap((t) => neighbors(mapa, t)));
  return [...alcance].sort().filter((t) => {
    const x = state.territories[t];
    return !!x && x.owner !== null && x.owner !== p && x.armies >= 2;
  });
}

/** Propios que `p` puede blindar ahora (necesita un continente completo y no tener blindaje). */
export function objetivosBlindaje(state: GameState, p: PlayerId): TerritoryId[] {
  const d = state.dynamics;
  if (!d || d.shields[p] !== undefined) return [];
  if (!mapOf(state).continents.some((c) => controlsContinent(state, p, c.id))) return [];
  return ownedBy(state, p);
}

/** Lo que tarda en verse caer una bomba, además de la pausa normal de un bot (ms). */
export const ESPERA_BOMBA_MS = 2000;

/**
 * Lo que un bot espera de más para que la bomba se vea (ADR-0046): antes de tirarla, a que pase el aviso
 * de su turno; después, a que caiga el misil.
 */
export function esperaBomba(state: GameState, ultima: Action["type"] | null): number {
  const p = state.currentPlayer;
  const lista = p !== null && state.phase === "REINFORCE" && objetivosBomba(state, p).length > 0;
  return lista || ultima === "BOMB" ? ESPERA_BOMBA_MS : 0;
}

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

export const bomb: Manejador<"BOMB"> = (state, playerId, action) => {
  if (!state.dynamics) return rechazo("INVALID_ACTION");
  const fase = state.phase === "REINFORCE" || state.phase === "ATTACK";
  const bloqueo = bloqueoDeTurno(state, playerId, fase, { canje: true, porColocar: false });
  if (bloqueo) return rechazo(bloqueo);
  if (!state.dynamics.bombs.includes(playerId)) return rechazo("INVALID_ACTION");
  const t: unknown = action.territory;
  if (typeof t !== "string" || !objetivosBomba(state, playerId).includes(t)) {
    return rechazo("INVALID_TERRITORY");
  }
  const x = state.territories[t] as GameState["territories"][TerritoryId];
  const removed = Math.floor(x.armies / 2);
  return {
    ok: true,
    state: {
      ...state,
      territories: { ...state.territories, [t]: { ...x, armies: x.armies - removed } },
      dynamics: {
        ...state.dynamics,
        bombs: state.dynamics.bombs.filter((p) => p !== playerId),
        resting: [...state.dynamics.resting, playerId],
      },
    },
    events: [{ type: "BOMB_DROPPED", player: playerId, territory: t, removed }],
    privateEvents: [],
  };
};

export const shield: Manejador<"SHIELD"> = (state, playerId, action) => {
  if (!state.dynamics) return rechazo("INVALID_ACTION");
  const bloqueo = bloqueoDeTurno(state, playerId, true, { canje: true, porColocar: false });
  if (bloqueo) return rechazo(bloqueo);
  const t: unknown = action.territory;
  if (typeof t !== "string" || !objetivosBlindaje(state, playerId).includes(t)) {
    return rechazo("INVALID_TERRITORY");
  }
  return {
    ok: true,
    state: {
      ...state,
      dynamics: {
        ...state.dynamics,
        shields: { ...state.dynamics.shields, [playerId]: t },
      },
    },
    events: [{ type: "SHIELD_RAISED", player: playerId, territory: t }],
    privateEvents: [],
  };
};
