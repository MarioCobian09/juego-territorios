// Vistas fabricadas a mano para las pruebas puntuales del flujo: imitan lo que `validActions`
// listaría en cada situación (los representantes de cantidades) sin necesitar una partida.
import type { Action, Card, GameConfig, PlayerId, PublicGameState } from "@territorios/shared";
import type { Ayudas, Vista } from "../../src/sesion/tipos";

export const CONFIG: GameConfig = {
  preset: "recommended",
  mapId: "prueba",
  maxPlayers: 6,
  mode: { type: "world-conquest" },
  territoryDistribution: "random",
  initialPlacement: "simultaneous",
  defenderDice: "auto-max",
  turnTimerSeconds: null,
  allowAutoAttack: true,
  showOdds: true,
  allowSpectators: false,
  fogOfWar: false,
};

export const AYUDAS_VACIAS: Ayudas = {
  refuerzos: () => null,
  canje: () => null,
  valorCanje: (n: number) => 4 + 2 * n,
  dados: () => null,
  desgloseRefuerzos: () => null,
  minimoConquista: () => null,
  moverTropas: () => null,
  probabilidad: () => 0.5,
};

export interface OpcionesVista {
  yo?: PlayerId;
  status?: PublicGameState["status"];
  phase?: PublicGameState["phase"];
  turn?: number;
  /** id → [dueño, ejércitos] */
  territorios: Record<string, [PlayerId | "neutral" | null, number]>;
  acciones: Action[];
  ayudas?: Partial<Ayudas>;
  mano?: Card[];
  porColocar?: number;
  config?: Partial<GameConfig>;
  colocacion?: { propios: number; neutrales: number };
  conquista?: { from: string; to: string; min: number; max: number };
}

export function crearVista(o: OpcionesVista): Vista {
  const yo = o.yo ?? "p1";
  const territories: PublicGameState["territories"] = {};
  for (const [id, [owner, armies]] of Object.entries(o.territorios)) {
    territories[id] = { owner, armies };
  }
  const jugador = (name: string, armiesToPlace: number): PublicGameState["players"][string] => ({
    name,
    color: "red",
    isHost: false,
    isBot: false,
    ready: true,
    connection: "connected",
    eliminated: false,
    cardCount: 0,
    armiesToPlace,
  });
  return {
    yo,
    publico: {
      status: o.status ?? "IN_TURN",
      config: { ...CONFIG, ...o.config },
      players: {
        p1: jugador("Ana", yo === "p1" ? (o.porColocar ?? 0) : 0),
        p2: jugador("Luis", 0),
      },
      turnOrder: ["p1", "p2"],
      currentPlayer: yo,
      phase: o.phase === undefined ? "ATTACK" : o.phase,
      turn: o.turn ?? 3,
      turnDeadline: null,
      territories,
      pendingConquestMove: o.conquista ?? null,
      pendingDefense: null,
      headquarters: null,
      tradesCount: 0,
      conqueredThisTurn: false,
      spectators: 0,
    },
    mano: o.mano ?? [],
    mision: null,
    progreso: null,
    acciones: o.acciones,
    colocacion: o.colocacion ?? null,
    ayudas: { ...AYUDAS_VACIAS, ...o.ayudas },
  };
}

/** Los ATTACK que listaría el motor para un par (un ATTACK por número de dados posible). */
export function ataques(from: string, to: string, armiesOrigen: number): Action[] {
  const acciones: Action[] = [];
  for (let dice = 1; dice <= Math.min(3, armiesOrigen - 1); dice++) {
    acciones.push({ type: "ATTACK", from, to, dice: dice as 1 | 2 | 3 });
  }
  acciones.push({ type: "AUTO_ATTACK", from, to, stopAt: 1 });
  return acciones;
}

/** Congela un objeto a fondo (para comprobar que el reductor no muta nada). */
export function congelar<T>(x: T): T {
  if (typeof x === "object" && x !== null && !Object.isFrozen(x)) {
    Object.freeze(x);
    for (const v of Object.values(x)) congelar(v);
  }
  return x;
}
