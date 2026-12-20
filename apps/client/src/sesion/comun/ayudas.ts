// Ayudas de la Vista: sugerencias y probabilidades calculadas con el motor sobre una
// instantánea del estado (no cambian aunque la sesión avance después).
import {
  attackOdds,
  reinforcementsFor,
  suggestAttackDice,
  suggestBonusTerritory,
  suggestConquestMove,
  suggestFortifyCount,
  suggestReinforcements,
  suggestTrade,
  tradeValue,
} from "@territorios/shared";
import type { GameState, PlayerId } from "@territorios/shared";
import type { Ayudas } from "../tipos";

/**
 * `canjeTurno`: ejércitos que `p` ganó por canjes en este turno (la sesión lo lleva, porque
 * el estado no distingue refuerzos de canje).
 */
export function crearAyudas(state: GameState, p: PlayerId, canjeTurno: number): Ayudas {
  const enTurno = state.status === "IN_TURN" && state.currentPlayer === p;
  return {
    refuerzos() {
      if ((state.players[p]?.armiesToPlace ?? 0) <= 0) return null;
      const reparto: Record<string, number> = {};
      for (const x of suggestReinforcements(state, p)) reparto[x.territory] = x.count;
      return reparto;
    },
    canje() {
      const cartas = suggestTrade(state, p);
      if (cartas === null) return null;
      const bono = suggestBonusTerritory(state, p, cartas);
      return bono === null ? { cartas } : { cartas, territorioBono: bono };
    },
    valorCanje: tradeValue,
    dados(origen) {
      return suggestAttackDice(state, origen);
    },
    desgloseRefuerzos() {
      if (!enTurno) return null;
      const r = reinforcementsFor(state, p);
      const continentes = r.continents.map((c) => ({ id: c.id, bono: c.bonus }));
      return {
        territorios: r.base,
        continentes,
        capitales: r.capitals,
        canje: canjeTurno,
        total: r.total + canjeTurno,
      };
    },
    minimoConquista() {
      const c = state.pendingConquestMove;
      return c ? { minimo: c.min, maximo: c.max, sugerido: suggestConquestMove(state) } : null;
    },
    moverTropas(origen) {
      return suggestFortifyCount(state, origen);
    },
    probabilidad(origen, destino, parar = 1) {
      const a = state.territories[origen]?.armies ?? 0;
      const d = state.territories[destino]?.armies ?? 0;
      return attackOdds(a, d, parar).win;
    },
  };
}
