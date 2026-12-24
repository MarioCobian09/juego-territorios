// Lo que se construye en el mapa: la base militar de cada capital (ADR-0045) y el arsenal y el puerto
// de las dinámicas, además de la placa del blindaje (ADR-0046). Aquí, sus medidas; el 3D está en
// `tres/` y se carga solo cuando hace falta.

/** Lado del dibujo en unidades del mapa, y dónde queda en él el centro del suelo. */
export const LADO_BASE = 64;
export const SUELO_BASE = { x: 30, y: 43 };
export const SUELO_PLACA = { x: 31, y: 34 };
/** Medio ancho de lo construido: lo que ocupa en el suelo (unidades del mapa). */
export const RADIO_BASE = 19;
/** Dónde está en el suelo la plataforma del misil, respecto al centro del arsenal. */
export const PLATAFORMA_BASE = { x: -6.9, y: 4.2 };
/** Dónde se ve el misil en pie: a media altura. */
export const MISIL_BASE = { x: -8, y: -10 };

/** Parte de su caída (0 a 1) en la que la placa del blindaje toca el suelo. */
export const GOLPE_PLACA = 0.62;

/** Lo que puede haber construido en un territorio. */
export type Construccion = "capital" | "arsenal" | "puerto";
/** Lo que se guarda como imagen. */
export type Estampa = Construccion | "placa";

const hechas = new Map<string, Promise<string | null>>();

/** ¿Hay 3D? En pruebas o equipos sin WebGL se queda la estrella de siempre. */
export const hayWebGL = (): boolean =>
  typeof WebGL2RenderingContext !== "undefined" && typeof document !== "undefined";

/** La imagen de lo construido, o `null` si aquí no se puede dibujar en 3D. */
export function imagenDe(tipo: Estampa, fundador = "", dueno = ""): Promise<string | null> {
  if (!hayWebGL()) return Promise.resolve(null);
  const clave = `${tipo}|${fundador}|${dueno}`;
  let hecha = hechas.get(clave);
  if (!hecha) {
    hecha = import("./tres/estampa")
      .then((m) => m.estampar(tipo, fundador, dueno))
      .catch(() => null);
    hechas.set(clave, hecha);
  }
  return hecha;
}
