// Qué se puede elegir al crear una partida y cómo va a empezar (ADR-0039). Puro: lo usan Preparar
// y la sala.
import type { GameConfig, GameMode } from "@territorios/shared";
import { construirConfig } from "../local/preparacion";
import { MAPA_REINOS } from "./reinos";

export type Preparacion = "recommended" | "official-2016" | "propia";

export const TEXTO_PREPARACION: Record<Preparacion, { nombre: string; detalle: string }> = {
  recommended: {
    nombre: "Rápida",
    detalle: "Territorios al azar y a colocar por turnos. El defensor tira el máximo de dados.",
  },
  "official-2016": {
    nombre: "Clásica",
    detalle: "Como en la mesa: eligen territorios y el defensor decide cuántos dados tira.",
  },
  propia: { nombre: "Personalizada", detalle: "Elegida opción por opción." },
};

export const INFO_MODO: Record<
  GameMode["type"],
  { icono: string; frase: string; jugadores: string }
> = {
  "world-conquest": {
    icono: "🌍",
    frase: "Gana quien elimina a todos los demás.",
    jugadores: "2 o más",
  },
  "secret-missions": {
    icono: "🎯",
    frase: "Gana quien cumple primero su misión secreta.",
    jugadores: "3 o más",
  },
  headquarters: {
    icono: "🏰",
    frase: "Gana quien captura las capitales rivales.",
    jugadores: "3 o más",
  },
  "turn-limit": {
    icono: "⏳",
    frase: "Al acabar las rondas gana quien tenga más territorios.",
    jugadores: "2 o más",
  },
  reinos: {
    icono: "👑",
    frase: "Otro juego: castillos, oro y cuatro tropas, en Europa.",
    jugadores: "2 a 6",
  },
};

export interface OpcionesQueAplican {
  territorios: boolean;
  colocacion: boolean;
  capital: boolean;
  dados: boolean;
}

export function opcionesQueAplican(modo: GameMode["type"], jugadores: number): OpcionesQueAplican {
  const clasico = modo !== "reinos";
  return {
    // Con 2 jugadores siempre se reparte al azar (hay un ejército neutral).
    territorios: clasico && jugadores > 2,
    colocacion: clasico,
    capital: modo === "headquarters",
    dados: clasico,
  };
}

/** Los pasos hasta el primer turno, en el orden en que ocurren. */
export function pasosDeInicio(c: GameConfig, jugadores: number): string[] {
  const modo = c.mode.type;
  if (modo === "reinos") return ["Cada quien recibe su reino", "Empieza la primera ronda"];
  const cuartel = modo === "headquarters";
  return [
    ...(modo === "secret-missions" ? ["Cada quien recibe su misión secreta"] : []),
    c.territoryDistribution === "draft" && jugadores > 2
      ? "Eligen territorios por turnos"
      : "Los territorios se reparten al azar",
    ...(cuartel
      ? [
          c.hqChoice === "automatic"
            ? "La capital de cada quien se elige sola"
            : "Cada quien elige su capital en secreto",
        ]
      : []),
    c.initialPlacement === "automatic"
      ? "Los ejércitos se ponen solos"
      : c.initialPlacement === "simultaneous"
        ? "Colocan sus ejércitos a la vez, en secreto"
        : "Colocan sus ejércitos por turnos",
    ...(cuartel ? ["Se revelan las capitales"] : []),
    ...(c.dynamics ? ["Se sortean los lugares especiales del mapa"] : []),
    "Empieza el primer turno",
  ];
}

/** Cuál de las tres preparaciones es la configuración puesta (por lo que hace, no por su nombre). */
export function preparacionDe(c: GameConfig): Preparacion {
  for (const preset of ["recommended", "official-2016"] as const) {
    const p = construirConfig({
      mapa: c.mapId,
      preset,
      modo: c.mode,
      jugadores: c.maxPlayers,
    });
    if (
      p.territoryDistribution === c.territoryDistribution &&
      p.initialPlacement === c.initialPlacement &&
      p.defenderDice === c.defenderDice &&
      (c.mode.type !== "headquarters" || c.hqChoice !== "automatic")
    ) {
      return preset;
    }
  }
  return "propia";
}

/** Por qué no se puede elegir ese mapa ahora; null si se puede. */
export function motivoMapa(
  mapa: { id: string; jugadoresMax: number },
  modo: GameMode["type"],
  jugadores: number,
): string | null {
  if (modo === "reinos" && mapa.id !== MAPA_REINOS) return "Reinos se juega en Europa.";
  if (jugadores > mapa.jugadoresMax) return `No caben ${jugadores} jugadores.`;
  return null;
}
