// Acciones válidas (ADR-0014, SPEC-UX-003 §2): qué puede hacer un jugador ahora. Es exacta:
// toda acción listada la acepta `applyAction`. Para las cantidades se listan representantes
// (1 y el máximo, o el mínimo y el máximo), no todos los valores posibles.
import type { Action, Card, CardId, GameState, PlayerId, TerritoryId } from "../protocol/tipos";
import { neighbors } from "../maps/registro";
import { mapOf, ownedBy } from "./consultas";
import {
  blindado,
  costas,
  destinosMovimiento,
  objetivosBlindaje,
  objetivosBomba,
  porPuerto,
} from "./dinamicas";
import { colocacionPendiente } from "./preparacion";
import { bloqueoDeTurno, isValidSet } from "./refuerzo";

/** Cantidades representativas `[1, máximo]` sin repetir (vacío si el máximo es < 1). */
function unoYMaximo(maximo: number): number[] {
  if (maximo < 1) return [];
  return maximo === 1 ? [1] : [1, maximo];
}

/** Todos los grupos válidos de 3 cartas de la mano, en el orden de la mano. */
function gruposValidos(mano: readonly Card[]): [CardId, CardId, CardId][] {
  const grupos: [CardId, CardId, CardId][] = [];
  for (let i = 0; i < mano.length; i++) {
    for (let j = i + 1; j < mano.length; j++) {
      for (let k = j + 1; k < mano.length; k++) {
        const g = [mano[i], mano[j], mano[k]] as [Card, Card, Card];
        if (isValidSet(g)) grupos.push([g[0].id, g[1].id, g[2].id]);
      }
    }
  }
  return grupos;
}

/** Acciones de la preparación (SETUP_CLAIM, SETUP_PLACE, SETUP_HQ). */
function enPreparacion(state: GameState, p: PlayerId): Action[] {
  const acciones: Action[] = [];
  if (state.status === "SETUP_CLAIM") {
    if (state.currentPlayer !== p) return [];
    for (const t of Object.keys(state.territories)) {
      if (state.territories[t]?.owner === null) acciones.push({ type: "CLAIM", territory: t });
    }
    return acciones;
  }
  if (state.status === "SETUP_HQ") {
    if (!state.turnOrder.includes(p) || Object.hasOwn(state.pendingHqChoices, p)) return [];
    return ownedBy(state, p).map((t) => ({ type: "CHOOSE_HQ", territory: t }));
  }
  // SETUP_PLACE
  const { propios, neutrales } = colocacionPendiente(state, p);
  for (const t of ownedBy(state, p)) {
    for (const count of unoYMaximo(propios)) acciones.push({ type: "PLACE", territory: t, count });
  }
  if (neutrales > 0) {
    for (const t of ownedBy(state, "neutral"))
      acciones.push({ type: "PLACE_NEUTRAL", territory: t });
  }
  const simultanea = state.config.initialPlacement === "simultaneous";
  if (
    simultanea &&
    state.setup &&
    state.turnOrder.includes(p) &&
    !state.setup.confirmed.includes(p) &&
    propios <= 0 &&
    neutrales <= 0
  ) {
    acciones.push({ type: "CONFIRM_PLACEMENT" });
  }
  return acciones;
}

/** Acciones durante el turno (IN_TURN). */
function enTurno(state: GameState, p: PlayerId): Action[] {
  // Defensa pendiente: solo el defensor puede actuar.
  if (state.pendingDefense) {
    const ataque = state.pendingAttack;
    const destino = ataque ? state.territories[ataque.to] : undefined;
    if (!destino || destino.owner !== p) return [];
    const maximo = Math.min(2, destino.armies);
    const acciones: Action[] = [];
    for (let dice = 1; dice <= maximo; dice++) {
      acciones.push({ type: "DEFEND", dice: dice as 1 | 2 });
    }
    return acciones;
  }
  if (state.currentPlayer !== p) return [];

  const pendiente = state.pendingConquestMove;
  if (pendiente) {
    const counts =
      pendiente.min === pendiente.max ? [pendiente.min] : [pendiente.min, pendiente.max];
    return counts.map((count) => ({ type: "MOVE_AFTER_CONQUEST", count }));
  }

  const acciones: Action[] = [];
  const fase = state.phase;
  const porColocar = state.players[p]?.armiesToPlace ?? 0;

  // Canjes (sin `bonusTerritory`).
  const puedeCanjear =
    fase === "REINFORCE" || (fase === "ATTACK" && state.tradeRequiredByElimination);
  if (puedeCanjear && !bloqueoDeTurno(state, p, true, { canje: false, porColocar: false })) {
    for (const cardIds of gruposValidos(state.hands[p] ?? [])) {
      acciones.push({ type: "TRADE_CARDS", cardIds });
    }
  }

  // Colocación de refuerzos.
  const puedeColocar = fase === "REINFORCE" || (fase === "ATTACK" && porColocar > 0);
  if (puedeColocar && !bloqueoDeTurno(state, p, true, { canje: true, porColocar: false })) {
    for (const t of ownedBy(state, p)) {
      for (const count of unoYMaximo(porColocar))
        acciones.push({ type: "PLACE", territory: t, count });
    }
  }

  // Lugares especiales.
  if (state.dynamics && !bloqueoDeTurno(state, p, true, { canje: true, porColocar: false })) {
    if (fase === "REINFORCE" || fase === "ATTACK") {
      for (const territory of objetivosBomba(state, p))
        acciones.push({ type: "BOMB", territory });
    }
    for (const territory of objetivosBlindaje(state, p))
      acciones.push({ type: "SHIELD", territory });
  }

  // Lo demás exige no tener canje obligatorio ni ejércitos por colocar.
  if (bloqueoDeTurno(state, p, true, { canje: true, porColocar: true })) return acciones;

  if (fase === "ATTACK") {
    const mapa = mapOf(state);
    for (const from of ownedBy(state, p)) {
      const ejercitos = state.territories[from]?.armies ?? 0;
      if (ejercitos < 2) continue;
      const destinos = new Set(neighbors(mapa, from));
      if (state.dynamics?.places[from] === "port") {
        for (const t of costas(state)) if (porPuerto(state, p, from, t)) destinos.add(t);
      }
      for (const to of destinos) {
        const dueno = state.territories[to]?.owner;
        if (dueno === undefined || dueno === null || dueno === p || blindado(state, to)) continue;
        for (let dice = 1; dice <= Math.min(3, ejercitos - 1); dice++) {
          acciones.push({ type: "ATTACK", from, to, dice: dice as 1 | 2 | 3 });
        }
        if (state.config.allowAutoAttack) {
          acciones.push({ type: "AUTO_ATTACK", from, to, stopAt: 1 });
        }
      }
    }
  }

  if (fase === "ATTACK" || fase === "FORTIFY") {
    for (const from of ownedBy(state, p)) {
      const ejercitos = state.territories[from]?.armies ?? 0;
      if (ejercitos < 2) continue;
      const alcanzables: TerritoryId[] = [...destinosMovimiento(state, from)].filter((t) => t !== from);
      for (const to of alcanzables.sort()) {
        for (const count of unoYMaximo(ejercitos - 1)) {
          acciones.push({ type: "FORTIFY", from, to, count });
        }
      }
    }
  }

  acciones.push({ type: "END_PHASE" });
  return acciones;
}

/**
 * Acciones que `p` puede hacer ahora. Vacío en LOBBY, GAME_OVER y para jugadores que no
 * están en la partida. Representantes: `PLACE` con 1 y con todo lo que se puede colocar por
 * territorio propio; `ATTACK` cada par válido × cada número de dados; `AUTO_ATTACK` con
 * `stopAt` 1 si se permite; `MOVE_AFTER_CONQUEST` mínimo y máximo; `FORTIFY` cada par
 * alcanzable con 1 y el máximo; `BOMB` sin decir desde qué arsenal; cada grupo de cartas válido (sin `bonusTerritory`);
 * `END_PHASE` si se acepta; `CLAIM`, `PLACE_NEUTRAL`, `CONFIRM_PLACEMENT`, `CHOOSE_HQ` y
 * `DEFEND` según el estado.
 */
export function validActions(state: GameState, p: PlayerId): Action[] {
  if (typeof p !== "string" || !Object.hasOwn(state.players, p)) return [];
  if (state.reinos) return []; // ese modo tiene sus propias consultas
  switch (state.status) {
    case "SETUP_CLAIM":
    case "SETUP_PLACE":
    case "SETUP_HQ":
      return enPreparacion(state, p);
    case "IN_TURN":
      return enTurno(state, p);
    default:
      return []; // LOBBY y GAME_OVER
  }
}
