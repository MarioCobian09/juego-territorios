// Lo que se construye en el mapa: la base militar de cada capital (ADR-0045), los lugares especiales
// (ADR-0049) con la placa del blindaje (ADR-0046) y, en Reinos, las ciudades, la tropa y las naves
// (ADR-0047). Aquí, sus medidas; el 3D está en `tres/` y se carga solo cuando hace falta.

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
/** La muralla ocupa más: su propio marco. */
const LADO_CASTILLO = 84;
const SUELO_CASTILLO = { x: 36, y: 52 };
/** Lo mismo para una figura de la tropa (sus pies en `SUELO_MINI`) y para lo que navega. */
export const LADO_MINI = 56;
export const SUELO_MINI = { x: 20, y: 43 };
export const LADO_BOSQUE = 48;
export const SUELO_BOSQUE = { x: 19, y: 33 };
export const LADO_NAO = 88;
export const SUELO_NAO = { x: 40, y: 56 };

/** Parte de su caída (0 a 1) en la que la placa del blindaje toca el suelo. */
export const GOLPE_PLACA = 0.62;

/** Un lugar especial del mapa (ADR-0049). */
export type Lugar = "arsenal" | "puerto" | "fortaleza" | "fabrica" | "aeropuerto" | "radar";
/** Lo que puede haber construido en un territorio. */
export type Construccion = "capital" | Lugar;
export type Miniatura = "lacayo" | "arquero" | "caballeria" | "asedio";
/** Una ciudad de Reinos (`ciudad-roma`), o amurallada (`castillo-roma`; `castillo-` a secas, en el campo). */
export type EstampaCiudad = `ciudad-${string}` | `castillo-${string}`;
/** Un grupo de árboles; hay tres de cada para que no se repitan. */
export type EstampaBosque = `${"abetos" | "robles" | "palmeras"}-${0 | 1 | 2}`;
/** Lo que se guarda como imagen. */
export type Estampa =
  | Construccion
  | "arsenal-vacio"
  | "placa"
  | EstampaCiudad
  | EstampaBosque
  | Miniatura
  | "nao"
  | "serpiente";

/** El marco de cada imagen: su lado, dónde queda el suelo y con cuántos puntos se dibuja. */
export function marcoDe(tipo: Estampa): {
  lado: number;
  suelo: { x: number; y: number };
  puntos: number;
} {
  switch (tipo) {
    case "placa":
      return { lado: LADO_BASE, suelo: SUELO_PLACA, puntos: 448 };
    case "lacayo":
    case "arquero":
    case "caballeria":
    case "asedio":
      return { lado: LADO_MINI, suelo: SUELO_MINI, puntos: 256 };
    case "abetos-0":
    case "abetos-1":
    case "abetos-2":
    case "robles-0":
    case "robles-1":
    case "robles-2":
    case "palmeras-0":
    case "palmeras-1":
    case "palmeras-2":
      return { lado: LADO_BOSQUE, suelo: SUELO_BOSQUE, puntos: 224 };
    case "nao":
    case "serpiente":
      return { lado: LADO_NAO, suelo: SUELO_NAO, puntos: 320 };
    default:
      if (tipo.startsWith("castillo"))
        return { lado: LADO_CASTILLO, suelo: SUELO_CASTILLO, puntos: 512 };
      return { lado: LADO_BASE, suelo: SUELO_BASE, puntos: 448 };
  }
}

const hechas = new Map<string, Promise<string | null>>();
/** Una por vez y dejando respirar a la pantalla: al empezar una partida se piden muchas de golpe. */
let cola: Promise<unknown> = Promise.resolve();

/** ¿Hay 3D? En pruebas o equipos sin WebGL se queda la estrella de siempre. */
export const hayWebGL = (): boolean =>
  typeof WebGL2RenderingContext !== "undefined" && typeof document !== "undefined";

/** La imagen de lo construido, o `null` si aquí no se puede dibujar en 3D. */
export function imagenDe(tipo: Estampa, fundador = "", dueno = ""): Promise<string | null> {
  if (!hayWebGL()) return Promise.resolve(null);
  const clave = `${tipo}|${fundador}|${dueno}`;
  let hecha = hechas.get(clave);
  if (!hecha) {
    hecha = cola
      .then(() => new Promise((r) => setTimeout(r, 0)))
      .then(() => import("./tres/estampa"))
      .then((m) => m.estampar(tipo, fundador, dueno))
      .catch(() => null);
    cola = hecha;
    hechas.set(clave, hecha);
  }
  return hecha;
}
