// Preparación de la partida local: envuelve las funciones del motor que la interfaz necesita
// (validar la configuración, aplicar presets, listar mapas) para que `ui/` no importe el motor.
import {
  applyPreset,
  getMap,
  MAPA_REINOS,
  MAX_JUGADORES,
  validateConfig,
} from "@territorios/shared";
import type { GameConfig, GameMode, PlayerColor } from "@territorios/shared";
import type { MapId } from "../tipos";

export type PresetId = "recommended" | "official-2016";

export interface OpcionMapa {
  id: MapId;
  nombre: string;
  territorios: number;
  jugadoresMin: number;
  jugadoresMax: number;
}

export interface OpcionPreset {
  id: PresetId;
  nombre: string;
  descripcion: string;
}

export type ResultadoValidacion = { ok: true } | { ok: false; motivo: string };

/** Mapas que se ofrecen al jugar (el mapa de pruebas queda fuera). */
const MAPAS_OFRECIDOS: readonly MapId[] = [
  "clasico",
  "mundo",
  "europa",
  "mexico",
  "japon",
  "norteamerica",
  "britanicas",
  "archipielago",
  "pangea",
  "corona",
];

export const MAX_RONDAS = 500;

/** Mapas disponibles con los datos que muestra la tarjeta. */
export function opcionesDeMapa(): OpcionMapa[] {
  const lista: OpcionMapa[] = [];
  for (const id of MAPAS_OFRECIDOS) {
    const m = getMap(id);
    if (m) {
      lista.push({
        id,
        nombre: m.name,
        territorios: m.territories.length,
        jugadoresMin: m.players.min,
        jugadoresMax: m.players.max,
      });
    }
  }
  return lista;
}

/** Presets de reglas que se ofrecen. */
export function presets(): OpcionPreset[] {
  return [
    {
      id: "recommended",
      nombre: "Recomendado",
      descripcion:
        "Los territorios se reparten al azar y cada quien coloca sus ejércitos por turnos. El defensor tira el máximo de dados.",
    },
    {
      id: "official-2016",
      nombre: "Oficial 2016",
      descripcion:
        "Como el juego de mesa: cada quien elige sus territorios por turnos, después coloca sus ejércitos y el defensor elige cuántos dados tira.",
    },
  ];
}

export interface AjustesPreparacion {
  mapa: MapId;
  preset: PresetId;
  modo: GameMode;
  /** Número de jugadores (2 a 10). */
  jugadores: number;
  /** Cómo se reparten los territorios; sin valor, lo que diga el preset. */
  reparto?: GameConfig["territoryDistribution"];
  /** Cómo se ponen los ejércitos iniciales; sin valor, lo que diga el preset. */
  colocacion?: GameConfig["initialPlacement"];
  dados?: GameConfig["defenderDice"];
  /** Cuartel General: si la capital la elige cada quien o sola. */
  capital?: NonNullable<GameConfig["hqChoice"]>;
  dinamicas?: boolean;
}

/**
 * Configuración completa a partir de los ajustes de la pantalla. En juego local el
 * temporizador de turno no aplica: siempre `null`.
 */
export function construirConfig(a: AjustesPreparacion): GameConfig {
  const base: GameConfig = {
    preset: a.preset,
    mapId: a.mapa,
    maxPlayers: Math.min(MAX_JUGADORES, Math.max(2, a.jugadores)) as GameConfig["maxPlayers"],
    mode: a.modo,
    territoryDistribution: "random",
    initialPlacement: "one-by-one",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: false,
    fogOfWar: false,
  };
  const config = { ...applyPreset(base, a.preset), turnTimerSeconds: null };
  if (a.reparto !== undefined) config.territoryDistribution = a.reparto;
  if (a.colocacion !== undefined) config.initialPlacement = a.colocacion;
  if (a.dados !== undefined) config.defenderDice = a.dados;
  if (a.capital !== undefined) config.hqChoice = a.capital;
  if (a.dinamicas) config.dynamics = true;
  return config;
}

const NOMBRE_MODO: Record<GameMode["type"], string> = {
  "world-conquest": "Conquista del mundo",
  "secret-missions": "Misiones secretas",
  headquarters: "Cuartel General",
  "turn-limit": "Límite de rondas",
  reinos: "Reinos (Europa medieval)",
};

/** Nombre en español de un modo de victoria. */
export function nombreDeModo(tipo: GameMode["type"]): string {
  return NOMBRE_MODO[tipo];
}

/** Comprueba la configuración y los jugadores; si no vale, dice por qué en español. */
export function validarPreparacion(
  config: GameConfig,
  jugadores: readonly { nombre: string; color: PlayerColor; bot?: boolean }[],
): ResultadoValidacion {
  const n = jugadores.length;
  const no = (motivo: string): ResultadoValidacion => ({ ok: false, motivo });
  if (n < 2 || n > MAX_JUGADORES) return no(`Se necesitan entre 2 y ${MAX_JUGADORES} jugadores.`);
  const mapa = getMap(config.mapId);
  if (!mapa) return no("El mapa elegido no existe.");
  if (n < mapa.players.min || n > mapa.players.max) {
    return no(
      `El mapa «${mapa.name}» admite de ${mapa.players.min} a ${mapa.players.max} jugadores.`,
    );
  }
  const nombres = jugadores.map((j) => j.nombre.trim().toLocaleLowerCase("es"));
  if (nombres.some((x) => x === "")) return no("Todos los jugadores necesitan un nombre.");
  if (new Set(nombres).size !== n) return no("Dos jugadores tienen el mismo nombre.");
  if (new Set(jugadores.map((j) => j.color)).size !== n) {
    return no("Dos jugadores tienen el mismo color.");
  }
  // Una partida local sin ningún humano no tendría quién la juegue.
  if (jugadores.every((j) => j.bot === true)) return no("Al menos un jugador debe ser humano.");
  const modo = config.mode;
  if ((modo.type === "secret-missions" || modo.type === "headquarters") && n === 2) {
    return no(`El modo «${NOMBRE_MODO[modo.type]}» necesita al menos 3 jugadores.`);
  }
  if (
    modo.type === "turn-limit" &&
    (!Number.isInteger(modo.rounds) || modo.rounds < 1 || modo.rounds > MAX_RONDAS)
  ) {
    return no(`El límite de rondas debe ser un número entero de 1 a ${MAX_RONDAS}.`);
  }
  if (modo.type === "reinos" && config.mapId !== MAPA_REINOS) {
    return no("«Reinos» se juega en el mapa de Europa.");
  }
  if (validateConfig(config, n) !== null) return no("La configuración de la partida no es válida.");
  return { ok: true };
}
