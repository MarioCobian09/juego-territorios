// Tiempo agotado (SPEC-REG-001 §7, Rulings H e I): el sistema resuelve lo pendiente
// sintetizando acciones válidas y aplicándolas con `applyAction` en nombre del jugador que
// corresponda, así reutiliza toda la lógica del motor (victoria incluida). El motor no fija
// plazos en la preparación: el servidor decide cuándo llamar a `applyTimeout`.
import type {
  Action,
  ApplyResult,
  GameEvent,
  GameState,
  PlayerId,
  PrivateEvent,
  Rng,
  TerritoryId,
} from "../protocol/tipos";
import { applyAction } from "./aplicar";
import { ownedBy } from "./consultas";
import { colocacionPendiente } from "./preparacion";
import { jugadaSinTiempo } from "../reinos/bot";
import { actoresReinos } from "../reinos/consultas";
import { masAmenazado, mustTrade } from "./refuerzo";
import { repartirRefuerzos, suggestDraftTerritory, suggestHq, suggestTrade } from "./sugerencias";

/** Tope de acciones sintetizadas: superarlo es un bug del motor, no una entrada del cliente. */
const MAX_PASOS = 10_000;

/** Acumula las acciones sintetizadas sobre un estado. */
class Sintesis {
  state: GameState;
  events: GameEvent[] = [];
  privateEvents: { player: PlayerId; event: PrivateEvent }[] = [];
  private pasos = 0;
  private readonly rng: Rng;
  private readonly now: number;

  constructor(state: GameState, rng: Rng, now: number) {
    this.state = state;
    this.rng = rng;
    this.now = now;
  }

  /** Aplica la acción en nombre de `p`; si se rechaza es un bug y lanza con el detalle. */
  aplicar(p: PlayerId, action: Action): void {
    if (++this.pasos > MAX_PASOS) throw new Error("applyTimeout: demasiadas acciones sintetizadas");
    const r = applyAction(this.state, p, action, this.rng, this.now);
    if (!r.ok) {
      throw new Error(
        `applyTimeout: acción sintetizada rechazada (${r.error}): ${p} ${JSON.stringify(action)} en ${this.state.status}/${this.state.phase}`,
      );
    }
    this.state = r.state;
    this.events.push(...r.events);
    this.privateEvents.push(...r.privateEvents);
  }

  resultado(): ApplyResult {
    return {
      ok: true,
      state: this.state,
      events: this.events,
      privateEvents: this.privateEvents,
    };
  }
}

/** Territorio neutral más amenazado (desempate: menos ejércitos, luego id). */
function neutralMasAmenazado(state: GameState): TerritoryId {
  const t = masAmenazado(state, ownedBy(state, "neutral"));
  if (t === undefined) throw new Error("applyTimeout: no hay territorios neutrales");
  return t;
}

/** Turno: resuelve lo pendiente (conquista, canjes, refuerzos) y pasa de fase hasta terminarlo. */
function resolverTurno(s: Sintesis, p: PlayerId): void {
  const turno = s.state.turn;
  while (s.state.status === "IN_TURN" && s.state.currentPlayer === p && s.state.turn === turno) {
    const st = s.state;
    if (st.pendingConquestMove) {
      s.aplicar(p, { type: "MOVE_AFTER_CONQUEST", count: st.pendingConquestMove.min });
    } else if (mustTrade(st, p)) {
      const cardIds = suggestTrade(st, p);
      if (!cardIds) throw new Error(`applyTimeout: ${p} debe canjear y no tiene grupo válido`);
      s.aplicar(p, { type: "TRADE_CARDS", cardIds });
    } else if ((st.players[p]?.armiesToPlace ?? 0) > 0) {
      const reparto = repartirRefuerzos(st, p, st.players[p]?.armiesToPlace ?? 0);
      if (reparto.length === 0) {
        throw new Error(`applyTimeout: ${p} tiene ejércitos por colocar y ningún territorio`);
      }
      for (const x of reparto) {
        // Una colocación puede cumplir una misión y terminar la partida.
        if (s.state.status !== "IN_TURN") break;
        s.aplicar(p, { type: "PLACE", territory: x.territory, count: x.count });
      }
    } else {
      s.aplicar(p, { type: "END_PHASE" });
    }
  }
}

/** Uno por uno: completa el turno de colocación de `p` (todos sus propios y, con 2 jugadores, sus neutrales). */
function resolverRondaUnoPorUno(s: Sintesis, p: PlayerId): void {
  for (let guarda = 0; guarda < MAX_PASOS; guarda++) {
    if (s.state.status !== "SETUP_PLACE" || s.state.currentPlayer !== p) return;
    const { propios, neutrales } = colocacionPendiente(s.state, p);
    if (propios > 0) {
      for (const x of repartirRefuerzos(s.state, p, propios)) {
        if (s.state.status !== "SETUP_PLACE" || s.state.currentPlayer !== p) return;
        s.aplicar(p, { type: "PLACE", territory: x.territory, count: x.count });
      }
    } else if (neutrales > 0) {
      s.aplicar(p, { type: "PLACE_NEUTRAL", territory: neutralMasAmenazado(s.state) });
    } else {
      return;
    }
  }
}

/** Simultánea: coloca todo lo que le falta a `p` (propios y su parte de neutrales) y confirma. */
function resolverSimultanea(s: Sintesis, p: PlayerId): void {
  const { propios, neutrales } = colocacionPendiente(s.state, p);
  for (const x of repartirRefuerzos(s.state, p, propios)) {
    s.aplicar(p, { type: "PLACE", territory: x.territory, count: x.count });
  }
  // Los neutrales van uno a uno al más amenazado, contando los que ya se pusieron aquí
  // (la colocación es oculta: el tablero no cambia hasta la revelación).
  let tablero = s.state;
  for (let i = 0; i < neutrales; i++) {
    const t = neutralMasAmenazado(tablero);
    const actual = tablero.territories[t] as GameState["territories"][TerritoryId];
    tablero = {
      ...tablero,
      territories: { ...tablero.territories, [t]: { ...actual, armies: actual.armies + 1 } },
    };
    s.aplicar(p, { type: "PLACE_NEUTRAL", territory: t });
  }
  s.aplicar(p, { type: "CONFIRM_PLACEMENT" });
}

/**
 * Tiempo agotado: resuelve lo pendiente con acciones sintetizadas (SPEC-REG-001 §7).
 * - Defensa pendiente: solo DEFEND con el máximo, en nombre del defensor.
 * - Turno: movimiento de conquista mínimo, canjes obligatorios (`suggestTrade`), refuerzos
 *   (`suggestReinforcements`) y END_PHASE hasta que cambia el jugador o termina la partida.
 * - Draft: CLAIM con `suggestDraftTerritory`.
 * - Uno por uno: completa la ronda del jugador en turno en el más amenazado.
 * - Simultánea: coloca lo pendiente de cada jugador no confirmado y confirma (revela).
 * - SETUP_HQ: CHOOSE_HQ con `suggestHq` a cada jugador que falte.
 * Emite primero un TURN_TIMED_OUT por cada jugador al que se le agotó el tiempo (en la
 * preparación, `phase` es la actual, null). LOBBY o nada pendiente → WRONG_PHASE;
 * GAME_OVER → INVALID_ACTION. No muta `state`; si una acción sintetizada se rechaza, lanza.
 */
export function applyTimeout(state: GameState, rng: Rng, now = 0): ApplyResult {
  if (state.status === "GAME_OVER") return { ok: false, error: "INVALID_ACTION" };
  const s = new Sintesis(state, rng, now);
  const agotado = (p: PlayerId): GameEvent => ({
    type: "TURN_TIMED_OUT",
    player: p,
    phase: state.phase,
  });

  if (state.reinos) {
    // Cada quien se resuelve una vez: si falta la elección secreta de varios, la de todos.
    const faltan = actoresReinos(state.reinos);
    for (const p of faltan) s.events.push(agotado(p));
    for (const p of faltan) {
      s.aplicar(p, { type: "REINOS", jugada: jugadaSinTiempo(s.state, p, rng) });
    }
    return s.resultado();
  }

  switch (state.status) {
    case "IN_TURN": {
      if (state.pendingDefense) {
        const ataque = state.pendingAttack;
        const destino = ataque ? state.territories[ataque.to] : undefined;
        const defensor = destino?.owner;
        if (!destino || typeof defensor !== "string" || defensor === "neutral") {
          throw new Error("applyTimeout: defensa pendiente sin defensor");
        }
        s.events.push(agotado(defensor));
        s.aplicar(defensor, { type: "DEFEND", dice: Math.min(2, destino.armies) as 1 | 2 });
        return s.resultado();
      }
      const p = state.currentPlayer;
      if (p === null) return { ok: false, error: "WRONG_PHASE" };
      s.events.push(agotado(p));
      resolverTurno(s, p);
      return s.resultado();
    }
    case "SETUP_CLAIM": {
      const p = state.currentPlayer;
      const t = p === null ? null : suggestDraftTerritory(state, p);
      if (p === null || t === null) return { ok: false, error: "WRONG_PHASE" };
      s.events.push(agotado(p));
      s.aplicar(p, { type: "CLAIM", territory: t });
      return s.resultado();
    }
    case "SETUP_PLACE": {
      if (state.config.initialPlacement !== "simultaneous") {
        const p = state.currentPlayer;
        if (p === null) return { ok: false, error: "WRONG_PHASE" };
        s.events.push(agotado(p));
        resolverRondaUnoPorUno(s, p);
        return s.resultado();
      }
      const faltan = state.turnOrder.filter((p) => !state.setup?.confirmed.includes(p));
      if (faltan.length === 0) return { ok: false, error: "WRONG_PHASE" };
      for (const p of faltan) s.events.push(agotado(p));
      for (const p of faltan) resolverSimultanea(s, p);
      return s.resultado();
    }
    case "SETUP_HQ": {
      const faltan = state.turnOrder.filter((p) => !Object.hasOwn(state.pendingHqChoices, p));
      if (faltan.length === 0) return { ok: false, error: "WRONG_PHASE" };
      for (const p of faltan) s.events.push(agotado(p));
      for (const p of faltan) {
        const t = suggestHq(s.state, p);
        if (t === null) throw new Error(`applyTimeout: ${p} no tiene territorios para el cuartel`);
        s.aplicar(p, { type: "CHOOSE_HQ", territory: t });
      }
      return s.resultado();
    }
    default:
      return { ok: false, error: "WRONG_PHASE" }; // LOBBY
  }
}
