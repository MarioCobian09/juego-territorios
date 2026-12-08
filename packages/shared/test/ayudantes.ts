// Ayudantes comunes de las pruebas del motor.
import { expect } from "vitest";
import type {
  Action,
  ApplyResult,
  CardId,
  GameConfig,
  GameState,
  Phase,
  PlayerColor,
  PlayerId,
  Rng,
  TerritoryId,
} from "../src/index";
import { applyAction } from "../src/engine/aplicar";
import { crearMazo } from "../src/engine/partida";
import { createRng } from "../src/engine/rng";
import { getMap } from "../src/maps/registro";

/**
 * RNG fijo para pruebas: die() devuelve `dados` en orden y lanza si se agotan;
 * int(n) devuelve `resto % n`; shuffle devuelve una copia sin cambiar el orden.
 */
export function rngFijo(dados: number[], resto = 0): Rng {
  let i = 0;
  return {
    int: (n: number) => resto % n,
    die: () => {
      const valor = dados[i];
      if (valor === undefined) {
        throw new Error(`rngFijo: se agotaron los dados (se pidieron más de ${dados.length})`);
      }
      i++;
      return valor;
    },
    shuffle: <T>(xs: readonly T[]): T[] => [...xs],
    getState: () => [0, 0, 0, 0],
  };
}

/** RNG que falla la prueba si se consume (Ruling D: un rechazo no consume azar). */
export function rngProhibido(): Rng {
  const falla = () => {
    throw new Error("el rechazo consumió el RNG");
  };
  return { int: falla, die: falla, shuffle: falla, getState: () => [0, 0, 0, 0] };
}

/** Congela un objeto en profundidad (Object.freeze recursivo) y lo devuelve. */
export function congelar<T>(obj: T): T {
  if (obj !== null && typeof obj === "object" && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const valor of Object.values(obj)) congelar(valor);
  }
  return obj;
}

/** Configuración base de las pruebas: preset recomendado, mapa de prueba, conquista mundial. */
export function configBase(cambios: Partial<GameConfig> = {}): GameConfig {
  return {
    preset: "recommended",
    mapId: "prueba",
    maxPlayers: 6,
    mode: { type: "world-conquest" },
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: 120,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
    ...cambios,
  };
}

const COLORES: PlayerColor[] = ["red", "blue", "green", "yellow", "purple", "orange"];

/**
 * Arma un estado `IN_TURN` válido sin pasar por la preparación.
 * - Jugadores `p1…pN` (3 por defecto), en ese orden de turno; `p1` es el anfitrión.
 * - Los territorios que no aparecen en `duenos` se reparten en rueda entre los jugadores,
 *   en el orden del mapa, para que el estado siga siendo válido.
 * - Ejércitos por defecto 1; mazo = las cartas que no están en las manos, sin barajar.
 * - Fase `REINFORCE` y jugador actual `p1` por defecto; turno 1.
 */
export function estadoEnTurno(opts: {
  mapa?: string;
  jugadores?: number;
  duenos: Record<TerritoryId, PlayerId | "neutral">;
  ejercitos?: Record<TerritoryId, number>;
  manos?: Record<PlayerId, CardId[]>;
  fase?: Phase;
  actual?: PlayerId;
  config?: Partial<GameConfig>;
}): GameState {
  const mapId = opts.mapa ?? "prueba";
  const mapa = getMap(mapId);
  if (!mapa) throw new Error(`estadoEnTurno: mapa desconocido ${mapId}`);
  const n = opts.jugadores ?? 3;
  const ids = Array.from({ length: n }, (_, i) => `p${i + 1}`);

  const players: GameState["players"] = {};
  ids.forEach((id, i) => {
    players[id] = {
      name: `Jugador ${i + 1}`,
      color: COLORES[i] as PlayerColor,
      isHost: i === 0,
      isBot: false,
      ready: true,
      connection: "connected",
      eliminated: false,
      armiesToPlace: 0,
    };
  });

  const territories: GameState["territories"] = {};
  let rueda = 0;
  for (const t of mapa.territories) {
    const dueno = opts.duenos[t.id] ?? (ids[rueda++ % n] as PlayerId);
    territories[t.id] = { owner: dueno, armies: opts.ejercitos?.[t.id] ?? 1 };
  }

  const mazoCompleto = crearMazo(mapa);
  const hands: GameState["hands"] = {};
  for (const id of ids) {
    hands[id] = (opts.manos?.[id] ?? []).map((cid) => {
      const carta = mazoCompleto.find((c) => c.id === cid);
      if (!carta) throw new Error(`estadoEnTurno: carta desconocida ${cid}`);
      return carta;
    });
  }
  const enManos = new Set(Object.values(hands).flatMap((m) => m.map((c) => c.id)));

  return {
    status: "IN_TURN",
    config: configBase({ mapId, maxPlayers: n as GameConfig["maxPlayers"], ...opts.config }),
    players,
    turnOrder: ids,
    currentPlayer: opts.actual ?? "p1",
    phase: opts.fase ?? "REINFORCE",
    turn: 1,
    turnDeadline: null,
    territories,
    pendingConquestMove: null,
    pendingDefense: null,
    headquarters: null,
    tradesCount: 0,
    conqueredThisTurn: false,
    spectators: 0,
    hands,
    deck: mazoCompleto.filter((c) => !enManos.has(c.id)),
    missions: null,
    pendingHqChoices: {},
    seed: 1,
    rngState: createRng(1).getState(),
    round: 0,
    fortifiedThisTurn: false,
    tradeRequiredByElimination: false,
    pendingAttack: null,
    lastWinner: null,
    setup: null,
  };
}

/**
 * Aplica una acción sobre el estado congelado en profundidad. Falla la prueba si la acción
 * se rechaza o si la entrada cambió; devuelve el resultado aceptado.
 */
export function aplicarOk(
  state: GameState,
  p: PlayerId,
  a: Action,
  rng: Rng,
  now = 0,
): Extract<ApplyResult, { ok: true }> {
  const antes = structuredClone(state);
  congelar(state);
  const r = applyAction(state, p, a, rng, now);
  if (!r.ok) expect.fail(`aplicarOk: ${a.type} de ${p} rechazada con ${r.error}`);
  expect(state).toEqual(antes);
  return r;
}
