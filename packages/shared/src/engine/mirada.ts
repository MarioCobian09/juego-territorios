// Mirada de un jugador (Fase 2, ADR-0027): lo privado que el servidor le envía a su dueño
// (`snapshotPrivado`) y la reconstrucción en el cliente de un `GameState` con solo lo que ese
// jugador puede ver (`estadoDeMirada`), para usar `validActions` y las sugerencias sin red.
import type { PrivateSnapshot } from "../protocol/mensajes";
import { mirarReinos, privadoReinos } from "../reinos/publico";
import type { GameState, PlayerId, PublicGameState } from "../protocol/tipos";

/**
 * Lo del estado completo que `p` puede ver y no está en el estado público: su mano, su misión,
 * su elección de cuartel, sus colocaciones ocultas y los indicadores internos del motor.
 * Nunca incluye datos de otros jugadores, el mazo, la semilla ni el RNG. Un id desconocido
 * produce un snapshot vacío.
 */
export function snapshotPrivado(state: GameState, p: PlayerId): PrivateSnapshot {
  const setup = state.setup;
  return structuredClone({
    hand: state.hands[p] ?? [],
    mission: state.missions?.[p] ?? null,
    hqChoice: state.pendingHqChoices[p] ?? null,
    setupHidden: setup?.hidden[p] ?? {},
    round: state.round,
    fortifiedThisTurn: state.fortifiedThisTurn,
    tradeRequiredByElimination: state.tradeRequiredByElimination,
    pendingAttack: state.pendingAttack,
    ...(state.reinos ? { reinos: privadoReinos(state.reinos, p) } : {}),
    setup: setup
      ? {
          placeIndex: setup.placeIndex,
          roundOwnPlaced: setup.roundOwnPlaced,
          roundNeutralPlaced: setup.roundNeutralPlaced,
          neutralToPlace: setup.neutralToPlace,
          confirmed: setup.confirmed.includes(p),
          neutralShare: setup.neutralShare[p] ?? 0,
        }
      : null,
  });
}

/**
 * Reconstruye un `GameState` con solo lo visible para `yo`: mazo vacío, `seed` 0, `rngState`
 * en ceros, y mano, misión, cuartel elegido y colocaciones ocultas únicamente de `yo`. Con
 * `snapshot` o `yo` en `null` produce la mirada de un espectador (sin nada privado). Con ese
 * estado, `validActions(estado, yo)` y las sugerencias dan lo mismo que con el estado completo.
 */
export function estadoDeMirada(
  publico: PublicGameState,
  snapshot: PrivateSnapshot | null,
  yo: PlayerId | null,
): GameState {
  const pub = structuredClone(publico);
  const snap = snapshot !== null && yo !== null ? structuredClone(snapshot) : null;

  const players: GameState["players"] = {};
  const hands: GameState["hands"] = {};
  for (const [id, jugador] of Object.entries(pub.players)) {
    const resto: Partial<typeof jugador> = { ...jugador };
    delete resto.cardCount;
    players[id] = resto as GameState["players"][PlayerId];
    hands[id] = id === yo && snap ? snap.hand : [];
  }

  const s = snap?.setup ?? null;
  const setup: GameState["setup"] =
    snap && s && yo !== null
      ? {
          placeIndex: s.placeIndex,
          roundOwnPlaced: s.roundOwnPlaced,
          roundNeutralPlaced: s.roundNeutralPlaced,
          neutralToPlace: s.neutralToPlace,
          hidden: { [yo]: snap.setupHidden },
          confirmed: s.confirmed ? [yo] : [],
          neutralShare: { [yo]: s.neutralShare },
        }
      : null;

  return {
    ...pub,
    players,
    hands,
    deck: [],
    missions: snap && yo !== null && snap.mission ? { [yo]: snap.mission } : null,
    pendingHqChoices: snap && yo !== null && snap.hqChoice ? { [yo]: snap.hqChoice } : {},
    seed: 0,
    rngState: [0, 0, 0, 0],
    round: snap?.round ?? 0,
    fortifiedThisTurn: snap?.fortifiedThisTurn ?? false,
    tradeRequiredByElimination: snap?.tradeRequiredByElimination ?? false,
    pendingAttack: snap?.pendingAttack ?? null,
    lastWinner: null,
    ...(pub.reinos ? { reinos: mirarReinos(pub.reinos, snap?.reinos, yo) } : {}),
    setup,
  };
}
