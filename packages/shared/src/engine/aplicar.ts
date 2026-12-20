// Despachador del motor de reglas: applyAction(state, playerId, action, rng, now).
// Función pura: no muta `state`, nunca lanza ante entradas del cliente y escribe
// `rngState` solo cuando la acción se acepta.
import type { Action, ApplyResult, ErrorCode, GameState, PlayerId, Rng } from "../protocol/tipos";
import { pickColor, setDefenderDice, setReady, setTurnTimer, startGame, updateConfig } from "./partida";
import {
  chooseHq,
  claim,
  colocacionPendiente,
  confirmPlacement,
  placeNeutral,
  placeSetup,
  unplace,
} from "./preparacion";
import { attack, autoAttack, defend, moveAfterConquest } from "./ataque";
import { endPhase, masAmenazado, placeReinforcement, tradeCards } from "./refuerzo";
import { endFortify, fortify } from "./fortificacion";
import { bomb, shield } from "./dinamicas";
import { checkVictory } from "./victoria";
import { addBot, removePlayer } from "./sala";
import { ownedBy } from "./consultas";
import { repartirRefuerzos } from "./sugerencias";
import { aplicarReinos } from "../reinos/motor";

/**
 * Manejador de un tipo de acción. Recibe el estado (que no debe mutar), el jugador ya
 * verificado, la acción, el RNG y la hora en ms; devuelve el resultado. El despachador
 * se encarga de `rngState`.
 */
export type Manejador<T extends Action["type"]> = (
  state: GameState,
  playerId: PlayerId,
  action: Extract<Action, { type: T }>,
  rng: Rng,
  now: number,
) => ApplyResult;

function rechazo(error: ErrorCode): ApplyResult {
  return { ok: false, error };
}

/**
 * Aplica una acción del jugador. Ver SPEC-ARQ-002 §2 y §5. Con la colocación inicial `automatic`
 * el motor reparte solo, ronda a ronda, los ejércitos de todos hasta terminar la preparación.
 */
export function applyAction(
  state: GameState,
  playerId: PlayerId,
  action: Action,
  rng: Rng,
  now = 0,
): ApplyResult {
  let r = aplicarUna(state, playerId, action, rng, now);
  if (!r.ok || r.state.config.initialPlacement !== "automatic") return r;
  const events = [...r.events];
  const privateEvents = [...r.privateEvents];
  for (let guarda = 0; guarda < 10_000; guarda++) {
    const s = r.state;
    const p = s.currentPlayer;
    if (s.status !== "SETUP_PLACE" || p === null) break;
    const { propios, neutrales } = colocacionPendiente(s, p);
    const acciones: Action[] = repartirRefuerzos(s, p, propios).map((x) => ({
      type: "PLACE",
      territory: x.territory,
      count: x.count,
    }));
    for (let i = 0; i < neutrales; i++) acciones.push({ type: "PLACE_NEUTRAL", territory: "" });
    if (acciones.length === 0) break;
    let siguiente: ApplyResult = r;
    for (const a of acciones) {
      const actual = siguiente.ok ? siguiente.state : s;
      const accion: Action =
        a.type === "PLACE_NEUTRAL"
          ? {
              type: "PLACE_NEUTRAL",
              territory: masAmenazado(actual, ownedBy(actual, "neutral")) ?? "",
            }
          : a;
      siguiente = aplicarUna(actual, p, accion, rng, now);
      if (!siguiente.ok) return r.ok ? { ...r, events, privateEvents } : r;
      events.push(...siguiente.events);
      privateEvents.push(...siguiente.privateEvents);
      if (siguiente.state.status !== "SETUP_PLACE") break;
    }
    r = siguiente;
  }
  return r.ok ? { ...r, events, privateEvents } : r;
}

function aplicarUna(
  state: GameState,
  playerId: PlayerId,
  action: Action,
  rng: Rng,
  now = 0,
): ApplyResult {
  if (state.status === "GAME_OVER") return rechazo("INVALID_ACTION");
  if (typeof playerId !== "string" || !Object.hasOwn(state.players, playerId)) {
    return rechazo("INVALID_ACTION");
  }
  if (typeof action !== "object" || action === null) return rechazo("INVALID_ACTION");

  // Con el modo Reinos en marcha solo valen sus jugadas (los dados del defensor no se eligen).
  if (state.reinos && action.type !== "REINOS") return rechazo("INVALID_ACTION");

  let r: ApplyResult;
  switch (action.type) {
    // Lobby
    case "SET_READY":
      r = setReady(state, playerId, action, rng, now);
      break;
    case "PICK_COLOR":
      r = pickColor(state, playerId, action, rng, now);
      break;
    case "UPDATE_CONFIG":
      r = updateConfig(state, playerId, action, rng, now);
      break;
    case "SET_DEFENDER_DICE":
      r = setDefenderDice(state, playerId, action, rng, now);
      break;
    case "ADD_BOT":
      r = addBot(state, playerId, action, rng, now);
      break;
    case "REMOVE_PLAYER":
      r = removePlayer(state, playerId, action, rng, now);
      break;
    case "START_GAME":
      r = startGame(state, playerId, action, rng, now);
      break;
    // Preparación
    case "CLAIM":
      r = claim(state, playerId, action, rng, now);
      break;
    case "PLACE":
      // En SETUP_PLACE es la colocación inicial; en IN_TURN, el refuerzo.
      if (state.status === "SETUP_PLACE") r = placeSetup(state, playerId, action, rng, now);
      else if (state.status === "IN_TURN")
        r = placeReinforcement(state, playerId, action, rng, now);
      else r = rechazo("WRONG_PHASE");
      break;
    case "PLACE_NEUTRAL":
      r = placeNeutral(state, playerId, action, rng, now);
      break;
    case "UNPLACE":
      r = unplace(state, playerId, action, rng, now);
      break;
    case "CONFIRM_PLACEMENT":
      r = confirmPlacement(state, playerId, action, rng, now);
      break;
    // Turno
    case "TRADE_CARDS":
      r = tradeCards(state, playerId, action, rng, now);
      break;
    case "END_PHASE":
      // Desde FORTIFY termina el turno; desde REINFORCE y ATTACK pasa a la fase siguiente.
      if (state.phase === "FORTIFY") r = endFortify(state, playerId, action, rng, now);
      else r = endPhase(state, playerId, action, rng, now);
      break;
    case "ATTACK":
      r = attack(state, playerId, action, rng, now);
      break;
    case "DEFEND":
      r = defend(state, playerId, action, rng, now);
      break;
    case "AUTO_ATTACK":
      r = autoAttack(state, playerId, action, rng, now);
      break;
    case "MOVE_AFTER_CONQUEST":
      r = moveAfterConquest(state, playerId, action, rng, now);
      break;
    case "REINOS":
      r = aplicarReinos(state, playerId, action.jugada, rng, now);
      break;
    case "FORTIFY":
      r = fortify(state, playerId, action, rng, now);
      break;
    case "BOMB":
      r = bomb(state, playerId, action, rng, now);
      break;
    case "SHIELD":
      r = shield(state, playerId, action, rng, now);
      break;
    // Cuartel General
    case "SET_TURN_TIMER":
      r = setTurnTimer(state, playerId, action, rng, now);
      break;
    case "CHOOSE_HQ":
      r = chooseHq(state, playerId, action, rng, now);
      break;
    default:
      r = rechazo("INVALID_ACTION"); // tipo desconocido
  }

  if (!r.ok) return r;
  // Comprobación de victoria centralizada tras cada acción aceptada durante el turno (incluye
  // la que cierra la preparación o SETUP_HQ y deja la partida en IN_TURN). En SETUP_HQ no
  // cambia ningún dueño, así que no hace falta comprobar ahí.
  if (r.state.status === "IN_TURN" && !r.state.reinos) {
    const v = checkVictory(r.state);
    r = { ...r, state: v.state, events: [...r.events, ...v.events] };
  }
  return { ...r, state: { ...r.state, rngState: rng.getState() } };
}
