// Modos de juego y condiciones de victoria (SPEC-REG-003): regla común (conquista mundial),
// misiones secretas, cuartel general y límite de rondas.
import type {
  GameEvent,
  GameState,
  Mission,
  MissionProgress,
  PlayerId,
  Rng,
} from "../protocol/tipos";
import { applyConquestMove } from "./ataque";
import { activePlayers, controlsContinent, mapOf, ownedBy } from "./consultas";

type Razon = NonNullable<GameState["lastWinner"]>["reason"];
type Resultado = { state: GameState; events: GameEvent[] };

// --- Cuartel general ---

/** Objetivo corto de SPEC-REG-003 §4.2 (cuarteles enemigos), por número de jugadores. */
const OBJETIVO_CORTO: Readonly<Record<number, number>> = {
  3: 2,
  4: 2,
  5: 3,
  6: 3,
  // ADR-0034: sigue el mismo patrón, la mitad de los jugadores.
  7: 4,
  8: 4,
  9: 5,
  10: 5,
};

/**
 * Cuarteles enemigos que hay que controlar (además del propio) para ganar, según la tabla de
 * SPEC-REG-003 §4.2. Normal: todos los rivales (n − 1). Corto: la mitad de los jugadores.
 */
export function hqTarget(playerCount: number, short: boolean): number {
  const todos = Math.max(0, playerCount - 1);
  if (!short) return todos;
  return OBJETIVO_CORTO[playerCount] ?? todos;
}

/** ¿Cumple `p` el objetivo del cuartel general? (controla el suyo y al menos hqTarget ajenos) */
function cumpleCuartel(state: GameState, p: PlayerId): boolean {
  const modo = state.config.mode;
  const cuarteles = state.headquarters;
  if (modo.type !== "headquarters" || !cuarteles) return false;
  const propio = cuarteles[p];
  if (propio === undefined || state.territories[propio]?.owner !== p) return false;
  let ajenos = 0;
  for (const [q, t] of Object.entries(cuarteles)) {
    if (q !== p && state.territories[t]?.owner === p) ajenos++;
  }
  return ajenos >= hqTarget(state.turnOrder.length, modo.short);
}

// --- Misiones ---

/**
 * Progreso de la misión `m` de `p` sobre `state`. Es la única evaluación de misiones: la
 * usan `missionProgress` y `checkVictory`. `complete` = todas las partes con current ≥ target.
 */
function progresoDe(state: GameState, p: PlayerId, m: Mission): MissionProgress {
  const parts: MissionProgress["parts"] = [];
  const propios = ownedBy(state, p);
  switch (m.type) {
    case "conquer-continents": {
      const mapa = mapOf(state);
      for (const c of m.continents) {
        const territorios = mapa.territories.filter((t) => t.continent === c);
        parts.push({
          label: mapa.continents.find((x) => x.id === c)?.name ?? c,
          current: territorios.filter((t) => state.territories[t.id]?.owner === p).length,
          target: territorios.length,
        });
      }
      if (m.plusAny !== undefined && m.plusAny > 0) {
        // Solo cuentan los continentes completos que no están en la lista.
        const adicionales = mapa.continents.filter(
          (c) => !m.continents.includes(c.id) && controlsContinent(state, p, c.id),
        ).length;
        parts.push({ label: "Continentes adicionales", current: adicionales, target: m.plusAny });
      }
      break;
    }
    case "occupy-territories":
      parts.push({ label: "Territorios", current: propios.length, target: m.count });
      break;
    case "occupy-fortified":
      parts.push({
        label: `Territorios con ${m.minArmies}+ ejércitos`,
        current: propios.filter((t) => (state.territories[t]?.armies ?? 0) >= m.minArmies).length,
        target: m.count,
      });
      break;
    case "eliminate-player": {
      const objetivo = state.players[m.target];
      parts.push({
        label: `Eliminar a ${objetivo?.name ?? m.target}`,
        current: objetivo?.eliminated ? 1 : 0,
        target: 1,
      });
      break;
    }
  }
  return {
    missionId: m.id,
    complete: parts.length > 0 && parts.every((x) => x.current >= x.target),
    parts,
  };
}

/**
 * Estado sobre el que se evalúan las condiciones: si hay un movimiento de conquista pendiente,
 * con el mínimo ya movido (así queda el tablero si la partida termina ahí).
 */
function estadoEvaluable(state: GameState): GameState {
  const pendiente = state.pendingConquestMove;
  return pendiente ? applyConquestMove(state, pendiente.min).state : state;
}

/**
 * Progreso de la misión secreta de `p` (SPEC-REG-003 §3.4), o null si la partida no es de
 * misiones o el jugador no tiene misión. `complete` coincide con la evaluación de checkVictory.
 */
export function missionProgress(state: GameState, p: PlayerId): MissionProgress | null {
  if (state.config.mode.type !== "secret-missions") return null;
  const m = state.missions?.[p];
  if (!m) return null;
  return progresoDe(estadoEvaluable(state), p, m);
}

/**
 * Pozo de misiones de la partida (decisión 7): las del mapa (copiadas) + un
 * `eliminate-player` por jugador, en orden de turno.
 */
export function pozoDeMisiones(state: GameState): Mission[] {
  return [
    ...structuredClone(mapOf(state).missions),
    ...state.turnOrder.map((p): Mission => ({
      id: `eliminar-${p}`,
      type: "eliminate-player",
      target: p,
    })),
  ];
}

/** ¿Es `m` la misión de eliminarse a sí mismo para `p`? */
function esPropia(m: Mission, p: PlayerId): boolean {
  return m.type === "eliminate-player" && m.target === p;
}

/**
 * Reparte el pozo (decisión 7): lo baraja con `rng.shuffle` y, en el orden de `orden`, cada
 * jugador toma la primera misión restante que no sea eliminarse a sí mismo. Si al último solo
 * le queda la suya, la intercambia con la del jugador anterior.
 */
export function repartirMisiones(
  pozo: readonly Mission[],
  orden: readonly PlayerId[],
  rng: Rng,
): Record<PlayerId, Mission> {
  const restantes = rng.shuffle(pozo);
  const reparto: Record<PlayerId, Mission> = {};
  orden.forEach((p, i) => {
    const j = restantes.findIndex((m) => !esPropia(m, p));
    if (j >= 0) {
      reparto[p] = restantes.splice(j, 1)[0] as Mission;
      return;
    }
    // Solo queda la suya: cambia con el anterior (que nunca tiene la de este jugador).
    const anterior = orden[i - 1];
    const suya = restantes.shift();
    if (anterior === undefined || suya === undefined) return;
    reparto[p] = reparto[anterior] as Mission;
    reparto[anterior] = suya;
  });
  return reparto;
}

// --- Fin de la partida ---

/** Entre varios ganadores: el jugador actual si está entre ellos; si no, el primero en turnOrder. */
function elegirGanador(state: GameState, ganadores: PlayerId[]): PlayerId | undefined {
  const actual = state.currentPlayer;
  if (actual !== null && ganadores.includes(actual)) return actual;
  return ganadores[0];
}

/**
 * Termina la partida: mueve el mínimo pendiente (ningún territorio queda con 0 ejércitos),
 * limpia lo pendiente, `status` GAME_OVER, `lastWinner` y evento GAME_OVER (con las misiones
 * en el modo de misiones secretas).
 */
function terminar(state: GameState, winner: PlayerId, reason: Razon): Resultado {
  const movido = applyConquestMove(state, state.pendingConquestMove?.min ?? 0);
  const fin: GameEvent =
    state.config.mode.type === "secret-missions" && state.missions
      ? { type: "GAME_OVER", winner, reason, missions: structuredClone(state.missions) }
      : { type: "GAME_OVER", winner, reason };
  return {
    state: {
      ...movido.state,
      status: "GAME_OVER",
      lastWinner: { winner, reason },
      pendingConquestMove: null,
      pendingAttack: null,
      pendingDefense: null,
    },
    events: [...movido.events, fin],
  };
}

/** ¿Controla `p` todos los territorios que no son neutrales? */
function controlaTodo(state: GameState, p: PlayerId): boolean {
  return Object.values(state.territories).every((t) => t.owner === "neutral" || t.owner === p);
}

/**
 * Comprueba la victoria de todos los jugadores activos (SPEC-REG-003 §1) tras una acción
 * aceptada. Orden: 1) regla común (queda un solo activo o uno controla todo lo no neutral);
 * 2) la condición del modo (misión cumplida o cuartel general). Si ganan varios, gana el
 * jugador actual si está entre ellos; si no, el primero en turnOrder. Si nadie gana, devuelve
 * el mismo estado y ningún evento.
 */
export function checkVictory(state: GameState): Resultado {
  const evaluable = estadoEvaluable(state);
  const activos = activePlayers(evaluable);

  const mundiales =
    activos.length === 1 ? activos : activos.filter((p) => controlaTodo(evaluable, p));
  const mundial = elegirGanador(state, mundiales);
  if (mundial !== undefined) return terminar(state, mundial, "world-conquest");

  const modo = state.config.mode.type;
  let ganadores: PlayerId[] = [];
  let razon: Razon | null = null;
  if (modo === "secret-missions") {
    razon = "mission";
    ganadores = activos.filter((p) => {
      const m = evaluable.missions?.[p];
      return m !== undefined && progresoDe(evaluable, p, m).complete;
    });
  } else if (modo === "headquarters") {
    razon = "headquarters";
    ganadores = activos.filter((p) => cumpleCuartel(evaluable, p));
  }
  const ganador = elegirGanador(state, ganadores);
  if (ganador === undefined || razon === null) return { state, events: [] };
  return terminar(state, ganador, razon);
}

// --- Límite de rondas ---

/** Suma de los bonos de los continentes que controla `p`. */
function bonoContinentes(state: GameState, p: PlayerId): number {
  return mapOf(state)
    .continents.filter((c) => controlsContinent(state, p, c.id))
    .reduce((s, c) => s + c.bonus, 0);
}

/**
 * Fin de ronda (lo llama `endTurn` al completar una vuelta, con `round` ya incrementado).
 * En el modo `turn-limit`, cuando `round >= rounds`, gana el activo con más territorios;
 * desempates: más ejércitos, más bonos de continente, antes en turnOrder (SPEC-REG-003 §5).
 */
export function checkRoundEnd(state: GameState): Resultado {
  const modo = state.config.mode;
  if (modo.type !== "turn-limit" || state.round < modo.rounds) return { state, events: [] };
  const puntaje = (p: PlayerId): number[] => {
    const propios = ownedBy(state, p);
    const ejercitos = propios.reduce((s, t) => s + (state.territories[t]?.armies ?? 0), 0);
    return [propios.length, ejercitos, bonoContinentes(state, p)];
  };
  let ganador: PlayerId | undefined;
  let mejor: number[] = [];
  for (const p of activePlayers(state)) {
    const actual = puntaje(p);
    // Solo un puntaje estrictamente mayor desplaza al anterior: el empate total lo gana
    // quien va antes en turnOrder.
    const supera = ganador === undefined || mayor(actual, mejor);
    if (supera) {
      ganador = p;
      mejor = actual;
    }
  }
  if (ganador === undefined) return { state, events: [] };
  return terminar(state, ganador, "turn-limit");
}

/** Comparación lexicográfica estricta: ¿a > b? */
function mayor(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}
