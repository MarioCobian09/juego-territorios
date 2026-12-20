// Valores propuestos por defecto (SPEC-UX-003 §5): funciones puras `suggest*` que usan la
// interfaz, el tiempo agotado (applyTimeout) y, más adelante, el bot.
import type { Card, CardId, GameState, PlayerId, TerritoryId } from "../protocol/tipos";
import { neighbors } from "../maps/registro";
import { mapOf, ownedBy, threat } from "./consultas";
import { isValidSet, masAmenazado } from "./refuerzo";

/** Comparación de ids estable (sin depender de la configuración regional). */
function compararIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** ¿Tiene `t` algún vecino que no es de su dueño (neutral incluido)? */
function tieneVecinoAjeno(state: GameState, t: TerritoryId): boolean {
  const dueno = state.territories[t]?.owner;
  return neighbors(mapOf(state), t).some((v) => state.territories[v]?.owner !== dueno);
}

/** Dados del atacante desde `from`: el máximo permitido, o null si no puede atacar (< 2 ejércitos). */
export function suggestAttackDice(state: GameState, from: TerritoryId): 1 | 2 | 3 | null {
  const t = Object.hasOwn(state.territories, from) ? state.territories[from] : undefined;
  if (!t || t.armies < 2) return null;
  return Math.min(3, t.armies - 1) as 1 | 2 | 3;
}

/**
 * Movimiento tras la conquista pendiente: todos menos 1 (el máximo) si el origen ya no tiene
 * fronteras ajenas; si no, el mínimo + la mitad (hacia abajo) del resto. Null sin conquista pendiente.
 */
export function suggestConquestMove(state: GameState): number | null {
  const pendiente = state.pendingConquestMove;
  if (!pendiente) return null;
  if (!tieneVecinoAjeno(state, pendiente.from)) return pendiente.max;
  // Avanza con la mayor parte (el mínimo es 1 desde ADR-0029): deja un tercio del margen atrás.
  return pendiente.max - Math.floor((pendiente.max - pendiente.min) / 3);
}

/** Ejércitos a mover al fortificar desde `from`: todos menos 1, o null si no puede mover. */
export function suggestFortifyCount(state: GameState, from: TerritoryId): number | null {
  const t = Object.hasOwn(state.territories, from) ? state.territories[from] : undefined;
  if (!t || t.armies < 2) return null;
  return t.armies - 1;
}

/**
 * Territorio del bono de un canje: entre los territorios propios de las cartas indicadas (de
 * la mano de `p`), el más amenazado (mismo criterio que el motor). Null si ninguno es propio.
 */
export function suggestBonusTerritory(
  state: GameState,
  p: PlayerId,
  cardIds: readonly CardId[],
): TerritoryId | null {
  const mano = state.hands[p] ?? [];
  const candidatos = cardIds
    .map((id) => mano.find((c) => c.id === id)?.territory ?? null)
    .filter((t): t is TerritoryId => t !== null && state.territories[t]?.owner === p);
  return masAmenazado(state, [...new Set(candidatos)]) ?? null;
}

/**
 * Territorio sugerido en el draft: el libre que más acerca a completar un continente, es decir,
 * el que maximiza propios / total del continente tras reclamarlo. Desempate por id. Null sin libres.
 */
export function suggestDraftTerritory(state: GameState, p: PlayerId): TerritoryId | null {
  const mapa = mapOf(state);
  let mejor: TerritoryId | null = null;
  let mejorFraccion = -1;
  const libres = mapa.territories
    .filter((t) => state.territories[t.id]?.owner === null)
    .sort((a, b) => compararIds(a.id, b.id));
  for (const t of libres) {
    const continente = mapa.territories.filter((x) => x.continent === t.continent);
    const propios = continente.filter((x) => state.territories[x.id]?.owner === p).length;
    const fraccion = (propios + 1) / continente.length;
    if (fraccion > mejorFraccion) {
      mejor = t.id;
      mejorFraccion = fraccion;
    }
  }
  return mejor;
}

/**
 * Cuartel general sugerido (el más defendible, SPEC-REG-003 §4.1): el propio con más
 * ejércitos, luego con menos vecinos ajenos, luego por id. Null si `p` no tiene territorios.
 */
export function suggestHq(state: GameState, p: PlayerId): TerritoryId | null {
  const mapa = mapOf(state);
  const ajenos = (t: TerritoryId) =>
    neighbors(mapa, t).filter((v) => state.territories[v]?.owner !== p).length;
  const orden = ownedBy(state, p).sort((a, b) => {
    const ejercitos = (state.territories[b]?.armies ?? 0) - (state.territories[a]?.armies ?? 0);
    if (ejercitos !== 0) return ejercitos;
    const vecinos = ajenos(a) - ajenos(b);
    if (vecinos !== 0) return vecinos;
    return compararIds(a, b);
  });
  return orden[0] ?? null;
}

/**
 * Grupo de cartas sugerido para canjear (ids ordenados), o null si la mano no tiene ninguno
 * válido. Entre los grupos válidos prefiere, en orden: los que tienen alguna carta de
 * territorio propio, los de menos comodines y el menor por ids.
 */
export function suggestTrade(state: GameState, p: PlayerId): [CardId, CardId, CardId] | null {
  const mano = state.hands[p] ?? [];
  const propio = (c: Card) => c.territory !== null && state.territories[c.territory]?.owner === p;
  let mejor: { ids: [CardId, CardId, CardId]; clave: [number, number] } | null = null;
  for (let i = 0; i < mano.length; i++) {
    for (let j = i + 1; j < mano.length; j++) {
      for (let k = j + 1; k < mano.length; k++) {
        const grupo = [mano[i], mano[j], mano[k]] as [Card, Card, Card];
        if (!isValidSet(grupo)) continue;
        const ids = grupo.map((c) => c.id).sort(compararIds) as [CardId, CardId, CardId];
        const clave: [number, number] = [
          grupo.some(propio) ? 0 : 1,
          grupo.filter((c) => c.symbol === "wild").length,
        ];
        if (mejor === null || menorGrupo(clave, ids, mejor.clave, mejor.ids)) {
          mejor = { ids, clave };
        }
      }
    }
  }
  return mejor?.ids ?? null;
}

/** ¿Va el grupo (clave, ids) antes que el otro? */
function menorGrupo(
  clave: [number, number],
  ids: readonly CardId[],
  otraClave: [number, number],
  otrosIds: readonly CardId[],
): boolean {
  for (let i = 0; i < clave.length; i++) {
    if (clave[i] !== otraClave[i]) return (clave[i] as number) < (otraClave[i] as number);
  }
  for (let i = 0; i < ids.length; i++) {
    const c = compararIds(ids[i] as string, otrosIds[i] as string);
    if (c !== 0) return c < 0;
  }
  return false;
}

/**
 * Reparte `n` ejércitos de `p` uno a uno: cada uno va al territorio fronterizo (propio con
 * algún vecino ajeno; si no hay ninguno, cualquier propio) con mayor amenaza − ejércitos
 * propios, recalculando tras cada uno. Desempate por id. Devuelve las cantidades por
 * territorio en el orden de la primera colocación. Uso interno (también applyTimeout).
 */
/**
 * Reparto parejo para la preparación: cada territorio recibe ejércitos en proporción a su peso (1 si es
 * interior; hasta 2,5 si es de frontera, según cuánta amenaza tiene). Sin esto, todo el montón caía en el
 * territorio más amenazado (17 ejércitos en uno y 1 en los demás).
 */
function repartirInicial(
  state: GameState,
  propios: TerritoryId[],
  n: number,
): { territory: TerritoryId; count: number }[] {
  const amenazas = propios.map((t) => threat(state, t));
  const maxima = Math.max(1, ...amenazas);
  const peso = new Map(propios.map((t, i) => [t, 1 + 1.5 * ((amenazas[i] as number) / maxima)]));
  const ejercitos = new Map(propios.map((t) => [t, state.territories[t]?.armies ?? 0]));
  const reparto = new Map<TerritoryId, number>();
  for (let i = 0; i < n; i++) {
    let mejor = propios[0] as TerritoryId;
    let mejorValor = Infinity;
    for (const t of propios) {
      const valor = (ejercitos.get(t) as number) / (peso.get(t) as number);
      if (valor < mejorValor) {
        mejor = t;
        mejorValor = valor;
      }
    }
    ejercitos.set(mejor, (ejercitos.get(mejor) as number) + 1);
    reparto.set(mejor, (reparto.get(mejor) ?? 0) + 1);
  }
  return [...reparto].map(([territory, count]) => ({ territory, count }));
}

export function repartirRefuerzos(
  state: GameState,
  p: PlayerId,
  n: number,
): { territory: TerritoryId; count: number }[] {
  const propios = ownedBy(state, p).sort(compararIds);
  if (n <= 0 || propios.length === 0) return [];
  if (state.status.startsWith("SETUP")) {
    // La capital se elige antes de colocar (ADR-0039): primero se le da lo suyo, o caería enseguida.
    const capital = state.status === "SETUP_PLACE" ? state.pendingHqChoices[p] : undefined;
    if (capital === undefined || !propios.includes(capital)) {
      return repartirInicial(state, propios, n);
    }
    const tiene =
      (state.territories[capital]?.armies ?? 0) + (state.setup?.hidden[p]?.[capital] ?? 0);
    const inicial = propios.reduce((s, t) => s + (state.territories[t]?.armies ?? 0), 0);
    const meta = Math.ceil((inicial + (state.players[p]?.armiesToPlace ?? 0)) / 4);
    const suyos = Math.max(0, Math.min(n, meta - tiene));
    if (suyos === 0) return repartirInicial(state, propios, n);
    const resto = n > suyos ? repartirInicial(state, propios, n - suyos) : [];
    const otros = resto.filter((x) => x.territory !== capital);
    const extra = resto.find((x) => x.territory === capital)?.count ?? 0;
    return [{ territory: capital, count: suyos + extra }, ...otros];
  }
  const fronterizos = propios.filter((t) => tieneVecinoAjeno(state, t));
  const candidatos = fronterizos.length > 0 ? fronterizos : propios;
  const amenaza = new Map(candidatos.map((t) => [t, threat(state, t)]));
  const ejercitos = new Map(candidatos.map((t) => [t, state.territories[t]?.armies ?? 0]));
  const reparto = new Map<TerritoryId, number>();
  for (let i = 0; i < n; i++) {
    let mejor = candidatos[0] as TerritoryId;
    let mejorValor = -Infinity;
    for (const t of candidatos) {
      const valor = (amenaza.get(t) as number) - (ejercitos.get(t) as number);
      if (valor > mejorValor) {
        mejor = t;
        mejorValor = valor;
      }
    }
    ejercitos.set(mejor, (ejercitos.get(mejor) as number) + 1);
    reparto.set(mejor, (reparto.get(mejor) ?? 0) + 1);
  }
  return [...reparto].map(([territory, count]) => ({ territory, count }));
}

/** Reparto sugerido de todos los ejércitos por colocar de `p` (`armiesToPlace`). */
export function suggestReinforcements(
  state: GameState,
  p: PlayerId,
): { territory: TerritoryId; count: number }[] {
  return repartirRefuerzos(state, p, state.players[p]?.armiesToPlace ?? 0);
}
