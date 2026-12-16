// Qué ve cada quien del modo «Reinos» y qué forma tiene una jugada que llega por la red.
import type { PlayerId } from "../protocol/tipos";
import { UNIDADES } from "./datos";
import type { EstadoReinos, JugadaReinos, PrivadoReinos } from "./tipos";

/** Copia sin secretos: ni manos, ni cartas elegidas sin revelar, ni pujas. */
export function publicarReinos(e: EstadoReinos): EstadoReinos {
  const copia = structuredClone(e);
  for (const [p, j] of Object.entries(copia.jugadores)) {
    // Solo siguen visibles las cartas que ya se dieron la vuelta.
    const i = copia.orden.indexOf(p);
    const vistas = copia.fase !== "ordenes" || i < 0 ? 0 : copia.paso + (i <= copia.indice ? 1 : 0);
    j.elegidas = j.elegidas.slice(0, vistas);
    j.mano = [];
    j.puja = null;
  }
  return copia;
}

export function privadoReinos(e: EstadoReinos, p: PlayerId): PrivadoReinos | null {
  const j = e.jugadores[p];
  return j ? structuredClone({ mano: j.mano, elegidas: j.elegidas, puja: j.puja }) : null;
}

/** El estado público más lo secreto de `p`: lo que usa su pantalla. */
export function mirarReinos(
  publico: EstadoReinos,
  privado: PrivadoReinos | null | undefined,
  p: PlayerId | null,
): EstadoReinos {
  const e = structuredClone(publico);
  const j = p === null ? undefined : e.jugadores[p];
  if (j && privado) Object.assign(j, structuredClone(privado));
  return e;
}

/** Lo que `p` puede ver de una partida: lo público más lo suyo. Sirve con el estado completo y con una mirada. */
export function reinosPara(e: EstadoReinos, p: PlayerId): EstadoReinos {
  return mirarReinos(publicarReinos(e), privadoReinos(e, p), p);
}

// --- Validación de forma (lo demás lo comprueba el motor) ---

const CARTAS = ["fortificar", "asalto", "doble", "tributo", "rey"];
const MAX_COMPRAS = 40;

type Objeto = Record<string, unknown>;
const objeto = (x: unknown): x is Objeto =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const claves = (o: Objeto, ...esperadas: string[]): boolean =>
  Object.keys(o).length === esperadas.length && esperadas.every((k) => Object.hasOwn(o, k));
const texto = (x: unknown): x is string => typeof x === "string" && x.length <= 64;
const entero = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x >= 0 && x <= 10_000;
const tropaValida = (x: unknown): boolean =>
  objeto(x) && claves(x, ...UNIDADES) && UNIDADES.every((u) => entero(x[u]));

export function jugadaValida(x: unknown): x is JugadaReinos {
  if (!objeto(x)) return false;
  switch (x.tipo) {
    case "PUJAR":
      return claves(x, "tipo", "oro") && entero(x.oro);
    case "CIUDAD":
      return (
        claves(x, "tipo", "territorio", "vecino", "cuantos") &&
        texto(x.territorio) &&
        (x.vecino === null || texto(x.vecino)) &&
        entero(x.cuantos)
      );
    case "CARTAS":
      return (
        claves(x, "tipo", "cartas") &&
        Array.isArray(x.cartas) &&
        x.cartas.length === 2 &&
        x.cartas.every((c) => CARTAS.includes(c as string))
      );
    case "EXPANDIR":
      return (
        claves(x, "tipo", "desde", "envios") &&
        texto(x.desde) &&
        Array.isArray(x.envios) &&
        x.envios.length >= 1 &&
        x.envios.length <= 2 &&
        x.envios.every(
          (v: unknown) =>
            objeto(v) && claves(v, "a", "tropas") && texto(v.a) && tropaValida(v.tropas),
        )
      );
    case "MANIOBRA":
      return (
        claves(x, "tipo", "desde", "a", "tropas") &&
        texto(x.desde) &&
        texto(x.a) &&
        tropaValida(x.tropas)
      );
    case "TRIBUTO":
      return claves(x, "tipo", "ciudad") && texto(x.ciudad);
    case "FORTIFICAR":
      return claves(x, "tipo", "territorio") && texto(x.territorio);
    case "ASALTO":
      return claves(x, "tipo", "desde", "a") && texto(x.desde) && texto(x.a);
    case "PASAR":
      return claves(x, "tipo");
    case "GASTAR":
      return (
        claves(x, "tipo", "compras", "corona") &&
        typeof x.corona === "boolean" &&
        Array.isArray(x.compras) &&
        x.compras.length <= MAX_COMPRAS &&
        x.compras.every(
          (v: unknown) =>
            objeto(v) &&
            claves(v, "que", "territorio", "cantidad") &&
            [...UNIDADES, "castillo"].includes(v.que as string) &&
            texto(v.territorio) &&
            entero(v.cantidad),
        )
      );
    default:
      return false;
  }
}
