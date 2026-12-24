// Tipos públicos del mapa. El mapa solo recibe datos: no conoce reglas ni acciones.
import type { TerritoryId } from "@territorios/shared";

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

/** Zona que se perfila en el mapa, con su nombre encima (vista de misión). */
export interface ZonaMapa {
  id: string;
  nombre: string;
  color: string;
  territorios: readonly string[];
}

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
