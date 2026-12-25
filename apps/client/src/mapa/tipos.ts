// Tipos públicos del mapa. El mapa solo recibe datos: no conoce reglas ni acciones.
import type { TerritoryId } from "@territorios/shared";
import type { EstampaCiudad, Miniatura } from "./base3d";

/** Resaltado de un territorio (SPEC-UX-001 §5). */
/** `objetivo`: se puede atacar (más claro, sin contorno). */
export type ResaltadoMapa = "elegible" | "destino" | "seleccionado" | "atenuado" | "objetivo";

/** Lo que el mapa dibuja de un territorio. */
export interface EstadoTerritorio {
  /** Color CSS del dueño (relleno del territorio e insignia). */
  color: string;
  /** Relleno del territorio si no es el del dueño (vista de zonas); la insignia conserva `color`. */
  relleno?: string;
  ejercitos: number;
  /** Emblema del dueño (un carácter) para no depender solo del color. */
  emblema: string;
  resaltado?: ResaltadoMapa;
  /** Cambio pendiente de refuerzo: la insignia muestra el total (5 + 3 = 8). */
  cambio?: number;
  /** Todos los refuerzos van a este territorio: la insignia se pinta de amarillo intenso. */
  todoAqui?: boolean;
  /** Aquí está el cuartel general de alguien: color CSS de su dueño original (modo Cuartel General). */
  cuartel?: string;
  /** Lugar de las dinámicas de mapa construido aquí (ADR-0046). */
  lugar?: "arsenal" | "puerto";
  /** Ciudad o castillo levantado aquí (modo Reinos, ADR-0047). */
  construido?: Construido;
  /** Blindado: el número va sobre una placa de acero (ADR-0046). */
  blindado?: boolean;
  /** Marca pequeña sobre el círculo (✓: ya cuenta para la misión). */
  marca?: string;
  /** Filo del círculo, si el blanco de siempre no se vería sobre su color. */
  filo?: string;
  /** Dibujo SVG propio bajo la insignia (modo Reinos: ciudades, castillos, disputas). */
  adorno?: string;
  /** Sin círculo de ejércitos (territorio vacío): solo se ve el adorno. */
  sinInsignia?: boolean;
}

export interface Construido {
  que: EstampaCiudad;
  /** Color CSS de quien manda; vacío, si no es de nadie. */
  color: string;
  /** Dibujo SVG (px de pantalla) al pie: siempre del mismo tamaño, como las insignias. */
  rotulo: string;
  /** Dónde está de verdad (unidades del mapa): se construye lo más cerca que se pueda. */
  cerca?: readonly [number, number] | undefined;
  /** Lo que ocupa a lo ancho (px). */
  anchoRotulo: number;
  /** Dibujo SVG mientras no hay 3D, centrado en (0, 0) y en unidades del mapa. */
  plano: string;
}

/** Zona que se perfila en el mapa, con su nombre encima (vista de misión). */
export interface ZonaMapa {
  id: string;
  nombre: string;
  color: string;
  territorios: readonly string[];
}

/** Lo que pasa en el mapa de Reinos (ADR-0047): cada `clave` nueva se ve una sola vez. */
export type GestaMapa = { clave: number; color: string; ms: number } & (
  | {
      /** Tropa que va por esos territorios (los extremos y los de paso). */
      tipo: "marcha";
      por: readonly TerritoryId[];
      tropa: readonly Miniatura[];
      /** El dibujo plano que marcha si no hay 3D. */
      glifo: string;
    }
  | {
      /** Una catapulta apedrea a un vecino: una piedra por dado, y cuáles hicieron blanco. */
      tipo: "asedio";
      desde: TerritoryId;
      a: TerritoryId;
      piedras: readonly boolean[];
    }
  /** Se levantan las murallas de unos castillos. */
  | { tipo: "obra"; en: readonly TerritoryId[] }
);

export type EstadoMapa = Record<TerritoryId, EstadoTerritorio>;

/** Control imperativo de la cámara, para los botones externos y las pruebas. */
export interface CamaraControl {
  vistaGeneral(): void;
  acercar(): void;
  alejar(): void;
  /** Zoom actual (1 = vista general). */
  zoom(): number;
}

/** Algo que pasa en el mapa con las dinámicas (ADR-0046): cada `clave` nueva se ve una sola vez. */
export interface DinamicaMapa {
  clave: string;
  /** Se recibe la bomba en el arsenal, cae sobre un territorio, o uno queda blindado. */
  tipo: "bomba-lista" | "bomba" | "escudo";
  territorio: string;
  /** Bomba: de dónde sale el misil y cuántos ejércitos quita. */
  desde?: string | undefined;
  quitados?: number | undefined;
  /** Aún no toca verlo (hay algo delante): el número de la víctima ya espera al misil. */
  enEspera?: boolean;
}
