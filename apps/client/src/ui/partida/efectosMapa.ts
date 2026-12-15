// Efectos del mapa que se deducen del registro de eventos (SPEC-UX-002 §2): desde dónde se pinta una
// conquista, qué ejércitos viajan de un territorio a otro y qué cartas se acaban de canjear. Es puro.
import type { CardSymbol, GameEvent, PlayerId, TerritoryId } from "@territorios/shared";
import { idDe } from "./ataqueBot";

/** Por cada territorio atacado, desde dónde fue el último ataque (la pintura entra por ese lado). */
export function origenesDeAtaque(
  eventos: readonly GameEvent[],
): Readonly<Record<TerritoryId, TerritoryId>> {
  const r: Record<TerritoryId, TerritoryId> = {};
  for (const e of eventos) if (e.type === "BATTLE_RESOLVED") r[e.to] = e.from;
  return r;
}

/** Ejércitos que pasan de un territorio a otro (tras conquistar o al mover tropas). */
export interface Viaje {
  clave: number;
  desde: TerritoryId;
  hasta: TerritoryId;
  n: number;
}

/** El último movimiento de tropas, si es reciente (detrás suele venir el cambio de turno). */
export function ultimoViaje(eventos: readonly GameEvent[]): Viaje | null {
  for (let i = eventos.length - 1; i >= Math.max(0, eventos.length - 8); i--) {
    const e = eventos[i];
    if (e?.type === "ARMIES_MOVED")
      return { clave: idDe(e), desde: e.from, hasta: e.to, n: e.count };
  }
  return null;
}

export interface Canje {
  clave: number;
  jugador: PlayerId;
  simbolos: readonly CardSymbol[];
  ejercitos: number;
}

/** El último canje del turno en curso (null si no hubo ninguno). */
export function ultimoCanje(eventos: readonly GameEvent[]): Canje | null {
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i];
    if (e?.type === "TURN_STARTED") return null;
    if (e?.type === "CARDS_TRADED")
      return { clave: idDe(e), jugador: e.player, simbolos: e.symbols, ejercitos: e.armies };
  }
  return null;
}
