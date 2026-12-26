// Resúmenes de eventos públicos para el panel de acciones y el registro: resultado de una
// tirada, eliminación de un jugador, ataque recibido y líneas del registro. Todo es puro y solo
// usa eventos públicos (nunca cartas ni misiones de nadie).
import type { GameEvent, PlayerId, TerritoryId } from "@territorios/shared";

/** Resultado de lo que produjo un envío de ataque (una tirada o un auto-ataque con varias). */
export interface ResumenTirada {
  origen: TerritoryId;
  destino: TerritoryId;
  /** Cuántas tiradas hubo (más de una con «Hasta ganar» / «Hasta quedarme con»). */
  tiradas: number;
  /** Dados de la última tirada. */
  dadosAtacante: number[];
  dadosDefensor: number[];
  /** Bajas de todo el envío. */
  bajasAtacante: number;
  bajasDefensor: number;
  conquistado: boolean;
  eliminado: Eliminacion | null;
}

export interface Eliminacion {
  jugador: PlayerId;
  cartas: number;
}

/** Resume los eventos de un envío de ataque; null si no hubo ninguna tirada. */
export function resumirTirada(eventos: readonly GameEvent[]): ResumenTirada | null {
  let r = null as ResumenTirada | null;
  for (const e of eventos) {
    if (e.type === "BATTLE_RESOLVED") {
      r = {
        origen: e.from,
        destino: e.to,
        tiradas: (r?.tiradas ?? 0) + 1,
        dadosAtacante: e.attackerDice,
        dadosDefensor: e.defenderDice,
        bajasAtacante: (r?.bajasAtacante ?? 0) + e.attackerLosses,
        bajasDefensor: (r?.bajasDefensor ?? 0) + e.defenderLosses,
        conquistado: r?.conquistado ?? false,
        eliminado: r?.eliminado ?? null,
      };
    } else if (r !== null && e.type === "TERRITORY_CONQUERED") {
      r = { ...r, conquistado: true };
    } else if (r !== null && e.type === "PLAYER_ELIMINATED") {
      r = { ...r, eliminado: { jugador: e.player, cartas: e.cardsTransferred } };
    }
  }
  return r;
}

/** ¿Hay en estos eventos una carta robada por `jugador`? (solo el hecho, nunca cuál) */
export function robaCarta(eventos: readonly GameEvent[], jugador: PlayerId): boolean {
  return eventos.some((e) => e.type === "CARD_AWARDED" && e.player === jugador);
}

/**
 * Eliminación hecha por `jugador` en el turno en curso: la última después del último
 * `TURN_STARTED` (o, con `desdeConquista`, después de la última conquista).
 */
export function eliminacionDelTurno(
  registro: readonly GameEvent[],
  jugador: PlayerId,
  desdeConquista = false,
): Eliminacion | null {
  for (let i = registro.length - 1; i >= 0; i--) {
    const e = registro[i] as GameEvent;
    if (e.type === "PLAYER_ELIMINATED" && e.by === jugador) {
      return { jugador: e.player, cartas: e.cardsTransferred };
    }
    if (e.type === "TURN_STARTED") return null;
    if (desdeConquista && e.type === "TERRITORY_CONQUERED") return null;
  }
  return null;
}

/** El último ataque declarado (para decirle al defensor quién lo ataca y con cuántos dados). */
export interface AtaqueRecibido {
  desde: TerritoryId;
  hasta: TerritoryId;
  dados: number;
}

export function ataqueRecibido(registro: readonly GameEvent[]): AtaqueRecibido | null {
  for (let i = registro.length - 1; i >= 0; i--) {
    const e = registro[i] as GameEvent;
    if (e.type === "ATTACK_DECLARED") return { desde: e.from, hasta: e.to, dados: e.dice };
  }
  return null;
}

// --- Registro ---

export interface Nombrador {
  jugador(id: PlayerId | "neutral"): string;
  territorio(id: TerritoryId): string;
  /**
   * El asiento de quien mira (solo en una partida en línea: cada dispositivo es un jugador). Con
   * él, el registro le dice «Robaste una carta» al dueño de la mano y «Beto robó una carta» a los demás.
   */
  yo?: PlayerId;
}

/** Dados de mayor a menor, separados por comas («6, 4, 3»). */
const dados = (xs: readonly number[]): string => [...xs].sort((a, b) => b - a).join(", ");

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Una línea del registro para un evento; null si no merece mostrarse. */
export function lineaRegistro(e: GameEvent, n: Nombrador): string | null {
  switch (e.type) {
    case "TURN_STARTED":
      return `Empieza el turno de ${n.jugador(e.player)}.`;
    case "CARDS_TRADED":
      return `${n.jugador(e.player)} canjeó cartas por ${plural(e.armies, "ejército", "ejércitos")}.`;
    case "BATTLE_RESOLVED":
      return `${n.jugador(e.attacker)} atacó a ${e.defender === "neutral" ? "los neutrales" : n.jugador(e.defender)}: ${dados(e.attackerDice)} – ${dados(e.defenderDice)} (bajas: ${e.attackerLosses} y ${e.defenderLosses})`;
    case "TERRITORY_CONQUERED":
      return `${n.jugador(e.by)} conquistó ${n.territorio(e.territory)}.`;
    case "ARMIES_MOVED":
      return `${e.reason === "conquest" ? "Tras conquistar, pasan" : "Pasan"} ${plural(e.count, "ejército", "ejércitos")} de ${n.territorio(e.from)} a ${n.territorio(e.to)}.`;
    case "CARD_AWARDED":
      return e.player === n.yo ? "Robaste una carta." : `${n.jugador(e.player)} robó una carta.`;
    case "PLAYER_ELIMINATED":
      return `${n.jugador(e.by)} eliminó a ${n.jugador(e.player)} y heredó ${plural(e.cardsTransferred, "carta", "cartas")}.`;
    case "PLAYER_SUBSTITUTED":
      return e.by === "bot"
        ? `Un bot juega por ${n.jugador(e.player)} hasta que vuelva.`
        : `Se saltan los turnos de ${n.jugador(e.player)} hasta que vuelva.`;
    case "BOMB_GRANTED":
      return `${n.jugador(e.player)} recibió ${e.territories.length === 1 ? "un misil" : `${e.territories.length} misiles`}.`;
    case "TROOPS_PRODUCED":
      return `Las fábricas de ${n.jugador(e.player)} dieron ${e.count * e.territories.length} ejércitos.`;
    case "BOMB_DROPPED":
      return `${n.jugador(e.player)} lanzó un misil a ${n.territorio(e.territory)}: ${plural(e.removed, "baja", "bajas")}.`;
    case "SHIELD_RAISED":
      return `${n.jugador(e.player)} protegió ${n.territorio(e.territory)}.`;
    case "TURN_TIMED_OUT":
      return `Se acabó el tiempo de ${n.jugador(e.player)}.`;
    case "GAME_OVER":
      return `Fin de la partida: gana ${n.jugador(e.winner)}.`;
    default:
      return null;
  }
}

/** Las últimas `max` líneas del registro, de la más reciente a la más antigua. */
export function lineasRegistro(eventos: readonly GameEvent[], n: Nombrador, max = 8): string[] {
  const lineas: string[] = [];
  for (let i = eventos.length - 1; i >= 0 && lineas.length < max; i--) {
    const l = lineaRegistro(eventos[i] as GameEvent, n);
    if (l !== null) lineas.push(l);
  }
  return lineas;
}
