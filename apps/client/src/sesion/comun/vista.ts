// Construcción de la Vista de un jugador a partir del estado completo (solo SesionLocal la usa).
import {
  colocacionOculta,
  colocacionPendiente,
  colocacionRetirable,
  toPublicState,
  validActions,
  missionProgress,
  reinosPara,
} from "@territorios/shared";
import type { GameState, PlayerId } from "@territorios/shared";
import type { Vista } from "../tipos";
import { crearAyudas } from "./ayudas";

/** Vista de `p`: estado público, su mano y su misión (nunca las de otros), acciones y ayudas. */
export function construirVista(state: GameState, p: PlayerId, canjeTurno: number): Vista {
  const mision =
    state.config.mode.type === "secret-missions" ? (state.missions?.[p] ?? null) : null;
  return {
    yo: p,
    publico: toPublicState(state),
    mano: structuredClone(state.hands[p] ?? []),
    mision: mision ? structuredClone(mision) : null,
    progreso: mision ? missionProgress(state, p) : null,
    acciones: validActions(state, p),
    ...(!state.headquarters && state.pendingHqChoices[p]
      ? { capital: state.pendingHqChoices[p] }
      : {}),
    colocacion:
      state.status === "SETUP_PLACE"
        ? {
            ...colocacionPendiente(state, p),
            retirables: colocacionRetirable(state, p),
            ocultos: colocacionOculta(state, p),
          }
        : null,
    ayudas: crearAyudas(state, p, canjeTurno),
    ...(state.reinos ? { reinos: reinosPara(state.reinos, p) } : {}),
  };
}
