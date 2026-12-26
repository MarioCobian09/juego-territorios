// Bots y partidas completas (Tarea 11, criterio de salida de la Fase 0): un bot sencillo que
// elige siempre entre `validActions` y una función que juega una partida entera con él.
import type { Action, GameConfig, GameEvent, GameState, PlayerId, Rng } from "../protocol/tipos";
import { applyAction } from "../engine/aplicar";
import { masAmenazado, mustTrade } from "../engine/refuerzo";
import { applyTimeout } from "../engine/tiempo";
import { createGame } from "../engine/partida";
import { createRng } from "../engine/rng";
import { attackOdds } from "../engine/probabilidades";
import {
  repartirRefuerzos,
  suggestConquestMove,
  suggestDraftTerritory,
  suggestFortifyCount,
  suggestHq,
  suggestTrade,
} from "../engine/sugerencias";
import { validActions } from "../engine/acciones-validas";
import { jugadaBot } from "../reinos/bot";
import { actoresReinos } from "../reinos/consultas";

/**
 * Jugadores que pueden actuar ahora: el defensor si hay defensa pendiente; en la colocación
 * simultánea y en SETUP_HQ, los que aún no confirmaron o no eligieron; nadie en LOBBY ni en
 * GAME_OVER; en cualquier otro caso, el jugador actual.
 */
export function nextActors(state: GameState): PlayerId[] {
  if (state.reinos && state.status === "IN_TURN") return actoresReinos(state.reinos);
  switch (state.status) {
    case "LOBBY":
    case "GAME_OVER":
      return [];
    case "SETUP_HQ":
      return state.turnOrder.filter((p) => !Object.hasOwn(state.pendingHqChoices, p));
    case "SETUP_PLACE":
      if (state.config.initialPlacement === "simultaneous") {
        return state.turnOrder.filter((p) => !state.setup?.confirmed.includes(p));
      }
      break;
    case "IN_TURN":
      if (state.pendingDefense) {
        const defensor = state.territories[state.pendingDefense.territory]?.owner;
        return typeof defensor === "string" && defensor !== "neutral" ? [defensor] : [];
      }
      break;
  }
  return state.currentPlayer === null ? [] : [state.currentPlayer];
}

/** Elemento al azar de una lista no vacía. */
function alAzar<T>(xs: readonly T[], rng: Rng): T {
  if (xs.length === 0) throw new Error("botAction: lista vacía");
  return xs[rng.int(xs.length)] as T;
}

/** Todas las acciones del tipo indicado, con su tipo estrecho. */
function delTipo<T extends Action["type"]>(
  acciones: readonly Action[],
  tipo: T,
): Extract<Action, { type: T }>[] {
  return acciones.filter((a): a is Extract<Action, { type: T }> => a.type === tipo);
}

/**
 * PLACE repartido: del reparto sugerido (`repartirRefuerzos`) de todo lo que se puede colocar,
 * coloca la parte del territorio que más recibe. Si no está en la lista, la primera PLACE.
 */
function colocar(
  state: GameState,
  p: PlayerId,
  colocaciones: readonly Action[],
  repartir: boolean,
): Action {
  const places = delTipo(colocaciones, "PLACE");
  const maximo = Math.max(...places.map((a) => a.count));
  let destino: { territory: string; count: number } | undefined;
  for (const x of repartirRefuerzos(state, p, maximo)) {
    if (destino === undefined || x.count > destino.count) destino = x;
  }
  // Reparte: coloca solo la parte del reparto que le toca al territorio elegido; la siguiente
  // llamada recalcula con lo que queda, así el despliegue se extiende por las fronteras.
  if (repartir && destino && places.some((a) => a.territory === destino.territory)) {
    return { type: "PLACE", territory: destino.territory, count: Math.min(destino.count, maximo) };
  }
  // Sin repartir: todo en una PLACE (simulaciones con tiempo agotado frecuente).
  const elegida = places.find((a) => a.territory === destino?.territory && a.count === maximo);
  return elegida ?? (places[0] as Action);
}

/**
 * Acción del bot para `p` (SPEC de la Tarea 11). Elige siempre de `validActions`:
 * - Canjea si es obligatorio (si es opcional, con probabilidad 0,5) el grupo de `suggestTrade`.
 * - Coloca todo en una sola acción en el territorio al que `suggestReinforcements` le asigna
 *   más ejércitos. Cambio respecto del brief (que colocaba el reparto territorio por
 *   territorio): con el tiempo agotado cada 20 acciones de `playGame`, repartir en muchos
 *   PLACE cortaba los turnos a mitad del ataque y algunas partidas no terminaban.
 * - Ataca el par con mejor `attackOdds` (stopAt 1) si su probabilidad es ≥ 0,5: con
 *   AUTO_ATTACK si se permite, si no con ATTACK y el máximo de dados; si no, END_PHASE.
 * - Mueve tras conquistar con `suggestConquestMove`.
 * - Fortifica con probabilidad 0,5 un par al azar (con `suggestFortifyCount`); si no, END_PHASE.
 * - En la preparación usa las sugerencias; DEFEND con el máximo de dados.
 * Lanza si `p` no tiene acciones válidas.
 */
export interface OpcionesBot {
  /** Reparte los refuerzos por las fronteras en varias PLACE (juego local); si no, concentra. */
  repartir?: boolean;
}

export function botAction(
  state: GameState,
  p: PlayerId,
  rng: Rng,
  opciones: OpcionesBot = {},
): Action {
  if (state.reinos) return { type: "REINOS", jugada: jugadaBot(state, p, rng) };
  const repartir = opciones.repartir === true;
  const acciones = validActions(state, p);
  if (acciones.length === 0) {
    throw new Error(`botAction: ${p} no tiene acciones en ${state.status}/${state.phase}`);
  }
  const hay = (tipo: Action["type"]) => acciones.some((a) => a.type === tipo);

  // Preparación.
  if (state.status === "SETUP_CLAIM") {
    // Draft: el territorio de `suggestDraftTerritory`.
    const t = suggestDraftTerritory(state, p);
    return t !== null ? { type: "CLAIM", territory: t } : (acciones[0] as Action);
  }
  if (state.status === "SETUP_HQ") {
    const t = suggestHq(state, p);
    return t !== null ? { type: "CHOOSE_HQ", territory: t } : (acciones[0] as Action);
  }
  if (state.status === "SETUP_PLACE") {
    if (hay("PLACE")) return colocar(state, p, acciones, repartir);
    if (hay("PLACE_NEUTRAL")) return alAzar(delTipo(acciones, "PLACE_NEUTRAL"), rng);
    return acciones[0] as Action; // CONFIRM_PLACEMENT
  }

  // Turno.
  const defensas = delTipo(acciones, "DEFEND");
  if (defensas.length > 0) {
    return { type: "DEFEND", dice: Math.max(...defensas.map((a) => a.dice)) as 1 | 2 };
  }
  if (hay("MOVE_AFTER_CONQUEST")) {
    const count = suggestConquestMove(state);
    return count !== null ? { type: "MOVE_AFTER_CONQUEST", count } : (acciones[0] as Action);
  }
  if (hay("TRADE_CARDS")) {
    const soloCanje = acciones.every((a) => a.type === "TRADE_CARDS");
    const obligatorio = mustTrade(state, p) || soloCanje;
    if (obligatorio || rng.int(2) === 0) {
      const grupo = suggestTrade(state, p);
      if (grupo !== null) return { type: "TRADE_CARDS", cardIds: grupo };
      if (obligatorio) return delTipo(acciones, "TRADE_CARDS")[0] as Action;
    }
  }
  // Lugares especiales: el misil, al enemigo con más ejércitos; el blindaje, donde más amenazan.
  const bombas = delTipo(acciones, "BOMB");
  if (bombas.length > 0) {
    const fuerza = (t: string) => state.territories[t]?.armies ?? 0;
    return bombas.reduce((a, b) => (fuerza(b.territory) > fuerza(a.territory) ? b : a));
  }
  if (hay("PLACE")) return colocar(state, p, acciones, repartir);
  const blindajes = delTipo(acciones, "SHIELD");
  if (blindajes.length > 0) {
    const t = masAmenazado(
      state,
      blindajes.map((a) => a.territory),
    );
    if (t !== undefined) return { type: "SHIELD", territory: t };
  }

  if (state.phase === "ATTACK") {
    const ataque = mejorAtaque(state, acciones);
    if (ataque) return ataque;
    return { type: "END_PHASE" };
  }
  if (state.phase === "FORTIFY") {
    const fortificaciones = delTipo(acciones, "FORTIFY");
    if (fortificaciones.length > 0 && rng.int(2) === 0) {
      const f = alAzar(fortificaciones, rng);
      const count = suggestFortifyCount(state, f.from) ?? f.count;
      return { type: "FORTIFY", from: f.from, to: f.to, count };
    }
  }
  if (hay("END_PHASE")) return { type: "END_PHASE" };
  return alAzar(acciones, rng);
}

/** Memoria de `attackOdds(a, d, 1).win`: con pilas grandes el cálculo es O(a·d) por par. */
const memoria = new Map<number, number>();
const LIMITE_MEMORIA = 200_000;

function probabilidad(a: number, d: number): number {
  const clave = a * 1_000_003 + d;
  let win = memoria.get(clave);
  if (win === undefined) {
    win = attackOdds(a, d, 1).win;
    if (memoria.size >= LIMITE_MEMORIA) memoria.clear();
    memoria.set(clave, win);
  }
  return win;
}

/** Probabilidad mínima de conquista para atacar. */
const UMBRAL_ATAQUE = 0.5;

/** Ataque al par con mejor probabilidad de conquista, si llega al umbral; null si no. */
function mejorAtaque(state: GameState, acciones: readonly Action[]): Action | null {
  let mejor: { from: string; to: string; win: number } | null = null;
  const vistos = new Set<string>();
  for (const a of acciones) {
    if (a.type !== "ATTACK" && a.type !== "AUTO_ATTACK") continue;
    const clave = `${a.from}>${a.to}`;
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    const atacante = state.territories[a.from]?.armies ?? 0;
    const defensor = state.territories[a.to]?.armies ?? 0;
    const win = probabilidad(atacante, defensor);
    if (mejor === null || win > mejor.win) mejor = { from: a.from, to: a.to, win };
  }
  if (mejor === null || mejor.win < UMBRAL_ATAQUE) return null;
  const { from, to } = mejor;
  const auto = acciones.find((a) => a.type === "AUTO_ATTACK" && a.from === from && a.to === to);
  if (auto) return auto;
  const dados = delTipo(acciones, "ATTACK").filter((a) => a.from === from && a.to === to);
  return { type: "ATTACK", from, to, dice: Math.max(...dados.map((a) => a.dice)) as 1 | 2 | 3 };
}

/** Resultado de `playGame`. */
export interface ResultadoPartida {
  state: GameState;
  turns: number;
  winner: PlayerId | null;
  reason: NonNullable<GameState["lastWinner"]>["reason"] | null;
}

/** Por defecto, cada cuántas acciones aceptadas del bot se aplica el tiempo agotado (para ejercitarlo). */
const CADA_TIEMPO_AGOTADO = 20;

/** Opciones de `playGame`. */
export interface OpcionesPartida {
  /** Recibe el estado y los eventos públicos tras cada acción aceptada (y cada applyTimeout). */
  alAplicar?: (state: GameState, events: readonly GameEvent[]) => void;
  /**
   * Cada cuántas acciones aceptadas del bot se aplica `applyTimeout` en lugar de una acción
   * (por defecto 20). Con `null` nunca se aplica (calibración, Ruling J).
   */
  tiempoAgotadoCada?: number | null;
  /** Los bots reparten los refuerzos (como en el juego local, `OpcionesBot.repartir`). */
  repartir?: boolean;
}

/** Resumen corto del estado para los mensajes de error. */
function resumir(s: GameState): string {
  return `${s.status}/${s.phase} turno ${s.turn} actual ${s.currentPlayer} defensa ${JSON.stringify(
    s.pendingDefense,
  )} conquista ${JSON.stringify(s.pendingConquestMove)}`;
}

/**
 * Juega una partida completa con bots: crea la partida con `p1…pN` y la semilla, marca listos
 * a todos menos el anfitrión, la empieza y aplica la acción del bot del primero de
 * `nextActors` hasta GAME_OVER o hasta que `turn > maxTurns`. Cada `opciones.tiempoAgotadoCada`
 * acciones aceptadas del bot (20 por defecto; nunca con `null`) aplica `applyTimeout` en su
 * lugar. El motor usa `createRng(seed)` y el bot `createRng(seed ^ 0x9e3779b9)`; `now` es
 * simulado (+1000 ms por paso). `opciones.alAplicar`, si se da, recibe el estado y los eventos
 * tras cada acción aceptada (para revisar invariantes). Lanza un Error con el detalle si una
 * acción del bot se rechaza.
 */
export function playGame(
  config: GameConfig,
  nPlayers: number,
  seed: number,
  maxTurns = 600,
  opciones: OpcionesPartida = {},
): ResultadoPartida {
  const { alAplicar } = opciones;
  const cada =
    opciones.tiempoAgotadoCada === undefined ? CADA_TIEMPO_AGOTADO : opciones.tiempoAgotadoCada;
  if (cada !== null && (!Number.isInteger(cada) || cada < 1)) {
    throw new RangeError(`playGame: tiempoAgotadoCada inválido (${cada})`);
  }
  const rngMotor = createRng(seed);
  const rngBot = createRng((seed ^ 0x9e3779b9) >>> 0);
  const ids = Array.from({ length: nPlayers }, (_, i) => `p${i + 1}`);
  let state = createGame(
    config,
    ids.map((id) => ({ id, name: id })),
    seed,
  );
  let now = 0;

  const aplicar = (p: PlayerId, a: Action): void => {
    now += 1000;
    const r = applyAction(state, p, a, rngMotor, now);
    if (!r.ok) {
      throw new Error(
        `playGame: acción rechazada con ${r.error}: ${p} ${JSON.stringify(a)} en ${resumir(state)} (semilla ${seed})`,
      );
    }
    state = r.state;
    alAplicar?.(state, r.events);
  };

  for (const p of ids.slice(1)) aplicar(p, { type: "SET_READY", ready: true });
  aplicar(ids[0] as PlayerId, { type: "START_GAME" });

  let aceptadas = 0;
  while (state.status !== "GAME_OVER" && state.turn <= maxTurns) {
    if (cada !== null && aceptadas >= cada) {
      aceptadas = 0;
      now += 1000;
      const r = applyTimeout(state, rngMotor, now);
      if (!r.ok) {
        throw new Error(`playGame: applyTimeout rechazado con ${r.error} en ${resumir(state)}`);
      }
      state = r.state;
      alAplicar?.(state, r.events);
      continue;
    }
    const actor = nextActors(state)[0];
    if (actor === undefined) throw new Error(`playGame: nadie puede actuar en ${resumir(state)}`);
    aplicar(actor, botAction(state, actor, rngBot, { repartir: opciones.repartir === true }));
    aceptadas++;
  }

  const fin = state.status === "GAME_OVER" ? state.lastWinner : null;
  return { state, turns: state.turn, winner: fin?.winner ?? null, reason: fin?.reason ?? null };
}
