// La presentación del principio (ADR-0050): qué se enseña del mapa al empezar la partida y cuánto dura
// cada cosa. Está en el motor porque los bots y el reloj del turno esperan a que se vea.
import type {
  GameEvent,
  GameState,
  PlaceType,
  PlayerId,
  PublicGameState,
} from "../protocol/tipos";
import { reinforcementsFor } from "./refuerzo";

/** Un momento de la presentación. */
export type EscenaInicio =
  | { tipo: "jugador"; jugador: PlayerId; ms: number }
  | { tipo: "capitales"; ms: number }
  | { tipo: "lugar"; lugar: PlaceType; ms: number };

/** A velocidad normal, el cliente tarda esto por cada ms base de una animación (ADR-0029). */
export const RITMO_NORMAL = 1.3;

/** Entre todos los jugadores se reparten este tiempo, sin pasar de `JUGADOR_MAX_MS` cada uno. */
const JUGADORES_MS = 1800;
const JUGADOR_MAX_MS = 450;
const CAPITALES_MS = 1100;
const LUGAR_MS = 620;
/** Lo último se queda un poco más: es cuando ya está todo a la vista. */
const REMATE_MS = 700;
/** El orden en que se enseñan. */
const ORDEN: readonly PlaceType[] = ["arsenal", "radar", "fortress", "port", "airport", "factory"];

type Tablero = Pick<PublicGameState, "turnOrder" | "territories" | "headquarters" | "dynamics">;

/** Lo que se enseña, en orden: los jugadores, las capitales (si las hay) y los lugares especiales. */
export function escenasDeInicio(s: Tablero): EscenaInicio[] {
  const juegan = s.turnOrder.filter((p) => Object.values(s.territories).some((t) => t.owner === p));
  const porJugador = Math.min(JUGADOR_MAX_MS, Math.round(JUGADORES_MS / juegan.length));
  const escenas: EscenaInicio[] = juegan.map((jugador) => ({
    tipo: "jugador",
    jugador,
    ms: porJugador,
  }));
  if (Object.keys(s.headquarters ?? {}).length > 0)
    escenas.push({ tipo: "capitales", ms: CAPITALES_MS });
  const hay = new Set(Object.values(s.dynamics?.places ?? {}));
  for (const lugar of ORDEN) if (hay.has(lugar)) escenas.push({ tipo: "lugar", lugar, ms: LUGAR_MS });
  const ultima = escenas.at(-1);
  if (ultima) ultima.ms += REMATE_MS;
  return escenas;
}

/** Cuánto dura entera (ms base). */
export const duracionInicio = (s: Tablero): number =>
  escenasDeInicio(s).reduce((n, e) => n + e.ms, 0);

/** ¿Acaba de empezar el primer turno y nadie ha hecho nada todavía? */
export function recienEmpezada(s: GameState): boolean {
  if (s.reinos || s.status !== "IN_TURN" || s.turn !== 1 || s.phase !== "REINFORCE") return false;
  const p = s.currentPlayer;
  if (p === null || s.dynamics?.struck.length) return false;
  return s.players[p]?.armiesToPlace === reinforcementsFor(s, p).total;
}

/** Lo que tarda en verse cada cosa, además de la pausa normal de un bot (ms base). */
export const ESPERA: Partial<Record<GameEvent["type"], number>> = {
  // El aviso de a quién le toca y, detrás, los misiles y ejércitos que recibe.
  TURN_STARTED: 1200,
  BOMB_GRANTED: 900,
  TROOPS_PRODUCED: 500,
  BOMB_DROPPED: 2000,
  SHIELD_RAISED: 800,
  TERRITORY_CONQUERED: 400,
};
/** Lo que tardan unas tropas en llegar a donde van. */
export const ESPERA_TRASLADO_MS = 1300;

/**
 * Lo que un bot espera de más (ms base) para que se vea lo que pasa: la presentación del principio y,
 * después de cada jugada (`ultimos`, sus eventos), a que termine de verse una cosa detrás de otra
 * (ADR-0046, ADR-0048). El modo Reinos lleva su propio ritmo.
 */
export function esperaDeBot(state: GameState, ultimos: readonly GameEvent[]): number {
  if (state.reinos) return 0;
  const deAntes = ultimos.map((e) =>
    e.type === "ARMIES_MOVED" && e.reason === "fortify" ? ESPERA_TRASLADO_MS : (ESPERA[e.type] ?? 0),
  );
  return (
    (recienEmpezada(state) ? duracionInicio(state) : 0) + deAntes.reduce((n, ms) => n + ms, 0)
  );
}
