// Crónica de una partida (Fase 4): a partir de sus eventos públicos, en orden, reconstruye el tablero
// paso a paso (repetición) y calcula las estadísticas de cada jugador. No necesita el estado del
// motor ni nada privado, así que sirve igual para la partida local y para la guardada en el servidor.
import type { GameEvent, PlayerId, TerritoryId } from "../protocol/tipos";

export type Tablero = Readonly<
  Record<TerritoryId, { readonly owner: PlayerId | "neutral"; readonly armies: number }>
>;

/** Aplica un evento al tablero; devuelve el mismo objeto si el evento no lo cambia. */
export function aplicarAlTablero(t: Tablero, e: GameEvent): Tablero {
  const sumar = (id: TerritoryId, n: number, owner?: PlayerId | "neutral"): Tablero => {
    const antes = t[id];
    const dueno = owner ?? antes?.owner ?? "neutral";
    return { ...t, [id]: { owner: dueno, armies: (antes?.armies ?? 0) + n } };
  };
  switch (e.type) {
    case "TERRITORIES_ASSIGNED":
      return Object.fromEntries(
        Object.entries(e.assignments).map(([id, owner]) => [id, { owner, armies: 1 }]),
      );
    case "ARMIES_PLACED":
      return sumar(e.territory, e.count, e.player);
    case "ARMIES_REMOVED":
      return sumar(e.territory, -e.count);
    case "BOMB_DROPPED":
      return sumar(e.territory, -e.removed);
    case "TROOPS_PRODUCED": {
      const suyas = e.territories.flatMap((id) => {
        const x = t[id];
        return x ? [[id, { ...x, armies: x.armies + e.count }] as const] : [];
      });
      return { ...t, ...Object.fromEntries(suyas) };
    }
    case "BATTLE_RESOLVED": {
      const a = t[e.from];
      const d = t[e.to];
      if (!a || !d) return t;
      return {
        ...t,
        [e.from]: { ...a, armies: a.armies - e.attackerLosses },
        [e.to]: { ...d, armies: d.armies - e.defenderLosses },
      };
    }
    case "TERRITORY_CONQUERED":
      return { ...t, [e.territory]: { owner: e.by, armies: 0 } };
    case "ARMIES_MOVED": {
      const de = t[e.from];
      const a = t[e.to];
      if (!de || !a) return t;
      return {
        ...t,
        [e.from]: { ...de, armies: de.armies - e.count },
        [e.to]: { ...a, armies: a.armies + e.count },
      };
    }
    default:
      return t;
  }
}

/** Un momento de la repetición: el evento que lo produjo, el tablero de después y el turno. */
export interface Cuadro {
  evento: GameEvent;
  tablero: Tablero;
  turno: number;
  jugador: PlayerId | null;
}

/** Los momentos en que cambia el tablero (o empieza un turno, o acaba la partida). */
export function cuadrosDe(eventos: readonly GameEvent[]): Cuadro[] {
  const cuadros: Cuadro[] = [];
  let tablero: Tablero = {};
  let turno = 0;
  let jugador: PlayerId | null = null;
  for (const evento of eventos) {
    const nuevo = aplicarAlTablero(tablero, evento);
    if (evento.type === "TURN_STARTED") {
      turno = evento.turn;
      jugador = evento.player;
    }
    if (nuevo === tablero && evento.type !== "TURN_STARTED" && evento.type !== "GAME_OVER")
      continue;
    tablero = nuevo;
    cuadros.push({ evento, tablero, turno, jugador });
  }
  return cuadros;
}

export interface EstadisticasJugador {
  /** Territorios quitados a otros y perdidos a manos de otros. */
  conquistas: number;
  perdidos: number;
  /** Ejércitos enemigos destruidos y propios perdidos en combate. */
  bajasCausadas: number;
  bajasSufridas: number;
  /** Tiradas en las que atacó. */
  ataques: number;
  /** Suma y número de dados tirados (atacando y defendiendo), para la media. */
  sumaDados: number;
  dados: number;
  canjes: number;
  eliminados: number;
  /** El mayor número de territorios que tuvo a la vez. */
  maximoTerritorios: number;
}

const VACIAS: EstadisticasJugador = {
  conquistas: 0,
  perdidos: 0,
  bajasCausadas: 0,
  bajasSufridas: 0,
  ataques: 0,
  sumaDados: 0,
  dados: 0,
  canjes: 0,
  eliminados: 0,
  maximoTerritorios: 0,
};

const suma = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0);

/** Estadísticas de cada jugador de `jugadores` (los demás, neutral incluido, se ignoran). */
export function estadisticasDe(
  eventos: readonly GameEvent[],
  jugadores: readonly PlayerId[],
): Record<PlayerId, EstadisticasJugador> {
  const r: Record<PlayerId, EstadisticasJugador> = Object.fromEntries(
    jugadores.map((p) => [p, { ...VACIAS }]),
  );
  let tablero: Tablero = {};
  for (const e of eventos) {
    tablero = aplicarAlTablero(tablero, e);
    if (e.type === "BATTLE_RESOLVED") {
      const a = r[e.attacker];
      const d = r[e.defender];
      if (a) {
        a.ataques++;
        a.bajasCausadas += e.defenderLosses;
        a.bajasSufridas += e.attackerLosses;
        a.sumaDados += suma(e.attackerDice);
        a.dados += e.attackerDice.length;
      }
      if (d) {
        d.bajasCausadas += e.attackerLosses;
        d.bajasSufridas += e.defenderLosses;
        d.sumaDados += suma(e.defenderDice);
        d.dados += e.defenderDice.length;
      }
    } else if (e.type === "TERRITORY_CONQUERED") {
      const por = r[e.by];
      const de = r[e.from];
      if (por) por.conquistas++;
      if (de) de.perdidos++;
    } else if (e.type === "CARDS_TRADED") {
      const j = r[e.player];
      if (j) j.canjes++;
    } else if (e.type === "PLAYER_ELIMINATED") {
      const j = r[e.by];
      if (j) j.eliminados++;
    }
    if (
      e.type === "TERRITORIES_ASSIGNED" ||
      e.type === "TERRITORY_CONQUERED" ||
      e.type === "ARMIES_PLACED"
    ) {
      const cuenta: Record<PlayerId, number> = {};
      for (const t of Object.values(tablero)) cuenta[t.owner] = (cuenta[t.owner] ?? 0) + 1;
      for (const [p, j] of Object.entries(r))
        j.maximoTerritorios = Math.max(j.maximoTerritorios, cuenta[p] ?? 0);
    }
  }
  return r;
}
