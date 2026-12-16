// Tipos del modo «Reinos» (SPEC-REG-004). El estado viaja dentro de `GameState.reinos`.
import type { PlayerId, TerritoryId } from "../protocol/tipos";

export type Unidad = "lacayo" | "arquero" | "caballeria" | "asedio";
export type Tropa = Record<Unidad, number>;
/** Un jugador, un ejército mercenario (`MERCENARIOS`, solo con 2 o 3 jugadores) o nadie. */
export type DuenoReino = PlayerId | null;

/** Cartas de orden. `asalto`, `fortificar` y `rey` llevan además una acción extra. */
export type CartaReino = "fortificar" | "asalto" | "doble" | "tributo" | "rey";

export interface Casilla {
  dueno: DuenoReino;
  tropas: Tropa;
  castillo: boolean;
  /** Quien entró a conquistarla; la batalla se resuelve al final de la ronda. */
  disputa: { jugador: PlayerId; desde: TerritoryId; tropas: Tropa } | null;
}

export interface JugadorReino {
  oro: number;
  /** Cartas de corona compradas (1 corona cada una). */
  cartasCorona: number;
  /** Secreto: cartas que le quedan en la mano. */
  mano: CartaReino[];
  /** Secreto hasta revelarse: las dos cartas de la ronda, en orden. */
  elegidas: CartaReino[];
  /** Secreto hasta que todos pujan. */
  puja: number | null;
  /** Ya hizo su elección secreta de esta fase. */
  listo: boolean;
  /** Se quedó sin ciudades y lo salva una carta de corona durante una ronda. */
  gracia: boolean;
  comproCorona: boolean;
}

export type FaseReino = "puja" | "ciudades" | "cartas" | "mando" | "ordenes";

export interface EstadoReinos {
  fase: FaseReino;
  ronda: number;
  objetivo: number;
  casillas: Record<TerritoryId, Casilla>;
  /** Los jugadores y también los ejércitos mercenarios que haya. */
  jugadores: Record<PlayerId, JugadorReino>;
  /** Mercenarios en pie (2 jugadores: dos; 3 jugadores: uno). */
  mercenarios: PlayerId[];
  /** Qué ejército mercenario se está subastando (fase `mando`). */
  subasta: PlayerId | null;
  /** Quién manda esta ronda en cada ejército mercenario. */
  mando: Record<PlayerId, PlayerId>;
  /** Quien empieza esta ronda y quien empezará la siguiente. */
  primero: PlayerId | null;
  siguientePrimero: PlayerId | null;
  /** Orden de juego de la ronda y por dónde va. */
  orden: PlayerId[];
  indice: number;
  /** 0: primera carta; 1: segunda. */
  paso: 0 | 1;
  /** Lo que le falta por hacer a quien juega su carta. */
  turno: { carta: CartaReino; orden: boolean; extra: boolean; maniobraGratis: boolean } | null;
  /** Dueño de cada ventaja de ciudad al empezar la ronda. */
  ventajas: Record<TerritoryId, PlayerId>;
  castillosLibres: number;
  coronasLibres: number;
  /** Lo que tarda en verse la última jugada (ms): los bots y los plazos esperan ese tiempo. */
  espera: number;
}

export interface Compra {
  que: Unidad | "castillo";
  territorio: TerritoryId;
  cantidad: number;
}

export type JugadaReinos =
  | { tipo: "PUJAR"; oro: number }
  | { tipo: "CIUDAD"; territorio: TerritoryId; vecino: TerritoryId | null; cuantos: number }
  | { tipo: "CARTAS"; cartas: [CartaReino, CartaReino] }
  | { tipo: "EXPANDIR"; desde: TerritoryId; envios: { a: TerritoryId; tropas: Tropa }[] }
  | { tipo: "MANIOBRA"; desde: TerritoryId; a: TerritoryId; tropas: Tropa }
  | { tipo: "TRIBUTO"; ciudad: TerritoryId }
  | { tipo: "GASTAR"; compras: Compra[]; corona: boolean }
  | { tipo: "FORTIFICAR"; territorio: TerritoryId }
  | { tipo: "ASALTO"; desde: TerritoryId; a: TerritoryId }
  | { tipo: "PASAR" };

export type Rango = "asedio" | "arquero" | "caballeria" | "general";

/** Una tirada de la batalla: lo que sacó cada bando y cómo queda. */
export interface TiradaReino {
  rango: Rango;
  atacante: number[];
  defensor: number[];
  bajasAtacante: number;
  bajasDefensor: number;
  quedaAtacante: Tropa;
  quedaDefensor: Tropa;
  /** El castillo hizo repetir los dados del defensor. */
  repite: boolean;
}

export type SucesoReinos =
  | { tipo: "PUJAS"; pujas: Record<PlayerId, number>; primero: PlayerId }
  | { tipo: "MANDO"; ejercito: PlayerId; pujas: Record<PlayerId, number>; gana: PlayerId }
  | {
      tipo: "CIUDAD";
      jugador: PlayerId;
      territorio: TerritoryId;
      vecino: TerritoryId | null;
      cuantos: number;
      oro: number;
    }
  | { tipo: "RONDA"; ronda: number; primero: PlayerId }
  | { tipo: "LISTO"; jugador: PlayerId }
  | { tipo: "CARTA"; jugador: PlayerId; carta: CartaReino; paso: 0 | 1 }
  | {
      tipo: "EXPANSION";
      jugador: PlayerId;
      desde: TerritoryId;
      a: TerritoryId;
      tropas: Tropa;
      disputa: boolean;
      oro: number;
    }
  | { tipo: "MANIOBRA"; jugador: PlayerId; desde: TerritoryId; a: TerritoryId; tropas: Tropa }
  | {
      tipo: "TRIBUTO";
      jugador: PlayerId;
      ciudad: TerritoryId;
      territorios: TerritoryId[];
      oro: number;
      regalos: { territorio: TerritoryId; tropas: Tropa }[];
    }
  | { tipo: "COMPRA"; jugador: PlayerId; compras: Compra[]; corona: boolean; gasto: number }
  | { tipo: "FORTIFICA"; jugador: PlayerId; territorio: TerritoryId; cuantos: number }
  | {
      tipo: "ASALTO";
      jugador: PlayerId;
      desde: TerritoryId;
      a: TerritoryId;
      dados: number[];
      bajas: number;
      vacio: boolean;
    }
  | { tipo: "REY"; jugador: PlayerId }
  | {
      tipo: "BATALLA";
      territorio: TerritoryId;
      desde: TerritoryId;
      atacante: PlayerId;
      defensor: PlayerId;
      tropasAtacante: Tropa;
      tropasDefensor: Tropa;
      castillo: boolean;
      tiradas: TiradaReino[];
      ganador: PlayerId | null;
      oro: number;
    }
  | { tipo: "CORONAS"; coronas: Record<PlayerId, number> }
  | { tipo: "ELIMINADO"; jugador: PlayerId };

/** Lo secreto de un jugador, que solo se le envía a él. */
export type PrivadoReinos = Pick<JugadorReino, "mano" | "elegidas" | "puja">;
