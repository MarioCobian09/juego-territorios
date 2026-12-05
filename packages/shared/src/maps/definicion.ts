// Formato de los mapas (SPEC-MAP-001 §3).
import type { CardSymbol, MissionDefinition, TerritoryId } from "../protocol/tipos";

export type { MissionDefinition };

/** Símbolo de la carta de un territorio (los comodines no tienen territorio). */
export type MapCardSymbol = Exclude<CardSymbol, "wild">;

export interface MapTerritory {
  id: TerritoryId; // coincide con el id del <path> en el SVG
  name: string;
  continent: string;
  labelPos: [number, number]; // dónde se dibuja la insignia de ejércitos
  cardSymbol?: MapCardSymbol;
}

export interface MapContinent {
  id: string;
  name: string;
  bonus: number;
  color?: string;
}

/** Par de territorios adyacentes; cada par se declara una sola vez. */
export type MapAdjacency = [TerritoryId, TerritoryId, { sea?: boolean }?];

export interface MapDefinition {
  id: string;
  name: string;
  version: number;
  players: { min: number; max: number };
  viewBox: [number, number, number, number];
  territories: MapTerritory[];
  adjacency: MapAdjacency[];
  continents: MapContinent[];
  continentLabel?: string; // "Continente" por defecto; "Región" en Europa
  initialArmies?: Record<number, number>; // reemplaza SPEC-REG-001 §3.3
  missions: MissionDefinition[]; // SPEC-REG-003 §3.2
  defaultOccupyMission: { count: number }; // reemplazo de "eliminar" (SPEC-REG-003 §3.3)
  camera: { initialZoom: number; maxZoom: number; overviewBox?: [number, number, number, number] };
  thumbnail: string; // miniatura para el lobby
}

/** Orden en que rotan los símbolos de las cartas. */
export const ROTACION_SIMBOLOS: readonly MapCardSymbol[] = ["infantry", "cavalry", "artillery"];
