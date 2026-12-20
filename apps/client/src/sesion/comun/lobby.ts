// Lógica pura del lobby (SPEC-UX-001 §8.1): por qué no se puede empezar y cómo pasar la
// configuración de la sala a los ajustes de la pantalla y de vuelta a un `UPDATE_CONFIG`.
import { getMap, MAX_NOMBRE } from "@territorios/shared";
import type { Action, GameConfig, GameMode, PublicGameState } from "@territorios/shared";
import { MAX_RONDAS, validarPreparacion, type PresetId } from "../local/preparacion";

/** Largo máximo del apodo (el servidor rechaza uno más largo). */
export const MAX_APODO = MAX_NOMBRE;

type Jugadores = PublicGameState["players"];

/** Une nombres: «Ana», «Ana y Beto», «Ana, Beto y Carla». */
export function unirNombres(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres[0] ?? "";
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/**
 * Por qué el anfitrión todavía no puede empezar, en español; null si puede. Orden: mínimo de
 * jugadores, humanos sin marcar «Listo» (el anfitrión no lo necesita y los bots siempre lo están)
 * y, por último, lo que diga la validación de la configuración para este número de jugadores.
 */
export function motivoNoEmpezar(publico: PublicGameState): string | null {
  const asientos = Object.values(publico.players);
  if (asientos.length < 2) return "Mínimo 2 jugadores";
  const pendientes = asientos.filter((p) => !p.isHost && !p.isBot && !p.ready).map((p) => p.name);
  if (pendientes.length === 1) return `Falta que ${pendientes[0]} esté lista`;
  if (pendientes.length > 1) return `Faltan por marcarse listos: ${unirNombres(pendientes)}`;
  const v = validarPreparacion(
    publico.config,
    asientos.map((p) => ({ nombre: p.name, color: p.color, bot: p.isBot })),
  );
  return v.ok ? null : v.motivo;
}

/** Lo que la pantalla de configuración edita (igual en Preparar y en el lobby). */
export interface AjustesPartida {
  mapa: string;
  /** `custom` cuando alguien cambió una opción suelta del preset. */
  preset: PresetId | "custom";
  modo: GameMode["type"];
  /** Texto del campo (puede estar a medias mientras se escribe). */
  rondas: string;
  cuartelCorto: boolean;
}

/** Los ajustes propios de una sala en línea. */
export interface AjustesSala {
  cupo: number;
  /** Segundos por turno; `null` = sin límite. */
  temporizador: number | null;
  espectadores: boolean;
  /** Cómo se reparten los territorios: al azar o cada quien elige los suyos. */
  reparto: GameConfig["territoryDistribution"];
  /** Cómo se colocan los ejércitos iniciales: sola, por turnos o todos a la vez. */
  colocacion: GameConfig["initialPlacement"];
  /** Si el defensor elige 1 o 2 dados, o siempre tira el máximo. */
  dadosDefensor: GameConfig["defenderDice"];
  /** Cuartel General: si la capital la elige cada quien o sola. */
  capital: NonNullable<GameConfig["hqChoice"]>;
  /** Dinámicas de mapa (ADR-0043). */
  dinamicas: boolean;
}

export const RONDAS_POR_DEFECTO = 20;

export function ajustesDeConfig(c: GameConfig): AjustesPartida {
  return {
    mapa: c.mapId,
    preset: c.preset,
    modo: c.mode.type,
    rondas: String(c.mode.type === "turn-limit" ? c.mode.rounds : RONDAS_POR_DEFECTO),
    cuartelCorto: c.mode.type === "headquarters" ? c.mode.short : false,
  };
}

export function ajustesDeSala(c: GameConfig): AjustesSala {
  return {
    cupo: c.maxPlayers,
    temporizador: c.turnTimerSeconds,
    espectadores: c.allowSpectators,
    reparto: c.territoryDistribution,
    colocacion: c.initialPlacement,
    dadosDefensor: c.defenderDice,
    capital: c.hqChoice ?? "secret",
    dinamicas: c.dynamics ?? false,
  };
}

/** El modo completo a partir de los ajustes (las rondas tal cual: `validarPreparacion` rechaza las inválidas). */
export function modoDeAjustes(
  a: Pick<AjustesPartida, "modo" | "rondas" | "cuartelCorto">,
): GameMode {
  switch (a.modo) {
    case "headquarters":
      return { type: "headquarters", short: a.cuartelCorto };
    case "turn-limit":
      return { type: "turn-limit", rounds: Number(a.rondas) };
    case "secret-missions":
      return { type: "secret-missions" };
    case "reinos":
      return { type: "reinos" };
    default:
      return { type: "world-conquest" };
  }
}

/** ¿Es el texto un número de rondas aceptable? */
export const rondasValidas = (texto: string): boolean => {
  const n = Number(texto);
  return texto.trim() !== "" && Number.isInteger(n) && n >= 1 && n <= MAX_RONDAS;
};

/**
 * La acción `UPDATE_CONFIG` de un cambio de ajustes. Al cambiar de mapa se ajusta el cupo para que
 * quepa en el mapa nuevo y no baje de los jugadores presentes. Devuelve null si el cambio no se
 * puede enviar (p. ej. rondas a medio escribir).
 */
export function accionDeCambio(
  cambio: Partial<AjustesPartida> & Partial<AjustesSala>,
  actual: GameConfig,
  limitesMapa: { min: number; max: number } | null,
  jugadoresPresentes: number,
): Action | null {
  const config: Partial<GameConfig> = {};
  if (cambio.mapa !== undefined) {
    config.mapId = cambio.mapa;
    if (limitesMapa) {
      const piso = Math.max(2, limitesMapa.min, jugadoresPresentes);
      const tope = limitesMapa.max;
      // Con el cupo lleno hasta el tope del mapa de antes, se sigue yendo al tope del nuevo.
      const alTope = actual.maxPlayers >= (getMap(actual.mapId)?.players.max ?? 6);
      config.maxPlayers = Math.min(
        tope,
        alTope ? tope : Math.max(piso, actual.maxPlayers),
      ) as GameConfig["maxPlayers"];
    }
  }
  if (cambio.preset !== undefined && cambio.preset !== "custom") {
    config.preset = cambio.preset;
    config.hqChoice = "secret";
  }
  if (cambio.capital !== undefined) config.hqChoice = cambio.capital;
  if (cambio.dinamicas !== undefined) config.dynamics = cambio.dinamicas;
  if (
    cambio.modo !== undefined ||
    cambio.rondas !== undefined ||
    cambio.cuartelCorto !== undefined
  ) {
    const base = ajustesDeConfig(actual);
    const nuevo = { ...base, ...cambio };
    if (nuevo.modo === "turn-limit" && !rondasValidas(nuevo.rondas)) return null;
    config.mode = modoDeAjustes(nuevo);
  }
  if (cambio.cupo !== undefined) config.maxPlayers = cambio.cupo as GameConfig["maxPlayers"];
  if (cambio.temporizador !== undefined) config.turnTimerSeconds = cambio.temporizador;
  if (cambio.espectadores !== undefined) config.allowSpectators = cambio.espectadores;
  if (cambio.reparto !== undefined) config.territoryDistribution = cambio.reparto;
  if (cambio.colocacion !== undefined) config.initialPlacement = cambio.colocacion;
  if (cambio.dadosDefensor !== undefined) config.defenderDice = cambio.dadosDefensor;
  return Object.keys(config).length === 0 ? null : { type: "UPDATE_CONFIG", config };
}

/** Los asientos en orden de asiento (el motor los guarda por id `j1`, `j2`…). */
export function asientosEnOrden(jugadores: Jugadores): { id: string; p: Jugadores[string] }[] {
  const num = (id: string) => Number(id.replace(/\D/g, "")) || 0;
  return Object.entries(jugadores)
    .sort(([a], [b]) => num(a) - num(b))
    .map(([id, p]) => ({ id, p }));
}
