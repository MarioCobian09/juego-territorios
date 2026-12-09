// Encuadres del fondo animado: zonas del mapa por las que pasa la cámara, con un aumento suave.
// Coordenadas del `viewBox` del mapa «mundo» (1600 × 937).

export interface Encuadre {
  /** Centro del encuadre. */
  x: number;
  y: number;
  /** Aumento (1 = el mundo entero). */
  zoom: number;
}

export type PantallaConFondo = "inicio" | "enlinea" | "preparar" | "unirse" | "sala" | "resultados";

const ZOOM = 1.6;

/** Zonas por las que rota el fondo, una tras otra con un fundido. */
export const REGIONES: readonly Encuadre[] = [
  { x: 800, y: 300, zoom: ZOOM }, // Europa
  { x: 1250, y: 320, zoom: ZOOM }, // Asia
  { x: 300, y: 300, zoom: ZOOM }, // Norteamérica
  { x: 780, y: 540, zoom: ZOOM }, // África
  { x: 340, y: 640, zoom: ZOOM }, // Sudamérica
  { x: 1320, y: 690, zoom: ZOOM }, // Oceanía
];

/** Zona con la que empieza cada pantalla (así cada una se ve distinta de la anterior). */
export const REGION_INICIAL: Record<PantallaConFondo, number> = {
  inicio: 0,
  enlinea: 2,
  preparar: 1,
  unirse: 4,
  sala: 3,
  resultados: 5,
};

/** Transformación CSS (en unidades del viewBox) que lleva el centro del encuadre al del mapa. */
export function transformacion(e: Encuadre): string {
  return `translate(800px, 468px) scale(${e.zoom}) translate(${-e.x}px, ${-e.y}px)`;
}
