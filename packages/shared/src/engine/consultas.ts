// Consultas de solo lectura sobre el estado de la partida.
import type { GameState, PlayerId, TerritoryId } from "../protocol/tipos";
import type { MapDefinition } from "../maps/definicion";
import { getMap, neighbors } from "../maps/registro";

/** Mapa de la partida. Lanza si el mapa no existe: es un estado corrupto, no una entrada del cliente. */
export function mapOf(state: GameState): MapDefinition {
  const mapa = getMap(state.config.mapId);
  if (!mapa) throw new Error(`mapa desconocido: ${state.config.mapId}`);
  return mapa;
}

/** Territorios del jugador, en el orden del estado. */
export function ownedBy(state: GameState, p: PlayerId): TerritoryId[] {
  return Object.keys(state.territories).filter((t) => state.territories[t]?.owner === p);
}

/** Jugadores no eliminados, en orden de turno. */
export function activePlayers(state: GameState): PlayerId[] {
  return state.turnOrder.filter((p) => state.players[p] && !state.players[p].eliminated);
}

/** ¿Son adyacentes `a` y `b` en el mapa de la partida? */
export function isAdjacent(state: GameState, a: TerritoryId, b: TerritoryId): boolean {
  return neighbors(mapOf(state), a).includes(b);
}

/** Suma de los ejércitos ajenos (neutral incluido) adyacentes a `t`. */
export function threat(state: GameState, t: TerritoryId): number {
  const dueno = state.territories[t]?.owner;
  let total = 0;
  for (const v of neighbors(mapOf(state), t)) {
    const vecino = state.territories[v];
    if (vecino && vecino.owner !== null && vecino.owner !== dueno) total += vecino.armies;
  }
  return total;
}

/** ¿Controla `p` todos los territorios del continente `c`? (falso si el continente no existe o está vacío) */
export function controlsContinent(state: GameState, p: PlayerId, c: string): boolean {
  const territorios = mapOf(state).territories.filter((t) => t.continent === c);
  return territorios.length > 0 && territorios.every((t) => state.territories[t.id]?.owner === p);
}

/** Territorios del mismo dueño que `from` conectados a él por territorios propios (incluye `from`). */
export function connectedOwned(state: GameState, from: TerritoryId): Set<TerritoryId> {
  const dueno = state.territories[from]?.owner;
  const visitados = new Set<TerritoryId>();
  if (dueno === undefined || dueno === null) return visitados;
  const mapa = mapOf(state);
  const pila = [from];
  visitados.add(from);
  while (pila.length > 0) {
    const actual = pila.pop() as TerritoryId;
    for (const v of neighbors(mapa, actual)) {
      if (!visitados.has(v) && state.territories[v]?.owner === dueno) {
        visitados.add(v);
        pila.push(v);
      }
    }
  }
  return visitados;
}
