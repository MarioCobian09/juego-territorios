// Plazos del núcleo de la sala (D8, D9, D7): funciones puras que calculan cuándo vence cada
// cosa. El planificador del núcleo (`NucleoSala`) las usa para programar un único temporizador.
import type { GameState } from "@territorios/shared";

/** D7: pausa entre las jugadas de un bot. */
export const PAUSA_BOT_MS = 700;

/** D9: espera antes de resolver lo pendiente de un jugador `away`. */
export const ESPERA_AUSENTE_MS = 5000;

/** ADR-0031: espera al decidir por un ausente cuyos turnos se saltan. */
export const ESPERA_SALTO_MS = 1000;

/**
 * Lo más que un bot espera a que atacante y defensor vean caer los dados (a velocidad normal, unos 5 s y
 * lo que tarda en acercarse la cámara). Si avisan antes de que ya los vieron, sigue antes (ADR-0048).
 */
export const ESPERA_DADOS_MS = 6500;

/**
 * ADR-0031: margen para volver (un corte, recargar) antes de abrir la votación. Es corto a propósito: si
 * vuelve, la votación se cierra sola (ADR-0048).
 */
export const GRACIA_AUSENCIA_MS = 5000;

/** ADR-0048: lo mismo para quien sigue conectado pero no mira la partida cuando le toca a él. */
export const GRACIA_SIN_MIRAR_MS = 25_000;

/** ADR-0031: cuánto dura la votación sobre un ausente. */
export const VOTACION_MS = 30_000;

/** D8: la colocación simultánea y la elección de cuartel duran 3× `turnTimerSeconds`. */
const FACTOR_SIMULTANEO = 3;

/**
 * D8: duración (ms) del plazo de la decisión de preparación en curso, o `null` si no hay
 * límite de tiempo (`turnTimerSeconds: null`) o no se está en la preparación. 1× por reclamo
 * (draft) y por ronda (uno por uno); 3× en la colocación simultánea y en la elección de cuartel.
 * El motor no fija estos plazos: el núcleo los estampa en `turnDeadline`.
 */
export function plazoPreparacion(estado: Pick<GameState, "status" | "config">): number | null {
  const segundos = estado.config.turnTimerSeconds;
  if (segundos === null || segundos === undefined) return null;
  const base = segundos * 1000;
  switch (estado.status) {
    case "SETUP_CLAIM":
      return base;
    case "SETUP_PLACE":
      return estado.config.initialPlacement !== "simultaneous" ? base : base * FACTOR_SIMULTANEO;
    case "SETUP_HQ":
      return base * FACTOR_SIMULTANEO;
    default:
      return null;
  }
}

/** ¿Está el estado en una fase de preparación? */
export function enPreparacion(estado: Pick<GameState, "status">): boolean {
  return (
    estado.status === "SETUP_CLAIM" ||
    estado.status === "SETUP_PLACE" ||
    estado.status === "SETUP_HQ"
  );
}

/**
 * Identifica la decisión de preparación en curso: mientras la clave no cambie, el plazo sigue
 * siendo el mismo. Cambia con cada reclamo (draft), cada turno de colocación (uno por uno) y
 * cada fase; la colocación simultánea y el cuartel tienen un único plazo por fase.
 */
export function clavePreparacion(estado: GameState): string | null {
  const decision = decisionPreparacion(estado);
  // Si el anfitrión cambia el tiempo en vivo, el plazo vuelve a contar desde ahora.
  return decision === null ? null : `${decision}@${estado.config.turnTimerSeconds}`;
}

function decisionPreparacion(estado: GameState): string | null {
  switch (estado.status) {
    case "SETUP_CLAIM": {
      let libres = 0;
      for (const t of Object.values(estado.territories)) if (t.owner === null) libres++;
      return `claim:${estado.currentPlayer}:${libres}`;
    }
    case "SETUP_PLACE":
      return estado.config.initialPlacement === "one-by-one"
        ? `place:${estado.setup?.placeIndex}:${estado.currentPlayer}`
        : "place:simultaneous";
    case "SETUP_HQ":
      return "hq";
    default:
      return null;
  }
}

/** Progreso de la ronda de colocación (uno por uno): baja cuando empieza una ronda nueva. */
export function progresoRonda(estado: GameState): number {
  const s = estado.setup;
  return s ? s.roundOwnPlaced + s.roundNeutralPlaced : 0;
}

/** Vencimiento más cercano entre el plazo del turno/preparación y el de la defensa, o `null`. */
export function vencimiento(
  estado: Pick<GameState, "turnDeadline" | "pendingDefense">,
): number | null {
  const candidatos = [estado.turnDeadline, estado.pendingDefense?.deadline ?? null].filter(
    (x): x is number => typeof x === "number" && Number.isFinite(x),
  );
  return candidatos.length === 0 ? null : Math.min(...candidatos);
}
