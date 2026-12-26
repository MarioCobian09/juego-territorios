// Qué se puede tocar y qué jugada sale de cada toque en el modo Reinos. Funciones puras: la pantalla solo
// guarda un `Plan` (lo elegido sin confirmar) y lo cambia con estas funciones.
import type {
  Compra,
  EstadoReinos,
  JugadaReinos,
  PlayerId,
  TerritoryId,
  Tropa,
  Unidad,
} from "@territorios/shared";
import {
  ciudadDe,
  ciudadesDe,
  ciudadesLibres,
  cuantas,
  cupo,
  destinosAsalto,
  destinosExpansion,
  destinosManiobra,
  disponibles,
  dondeFortificar,
  dondeReclutar,
  esDeOro,
  movibles,
  lacayosIniciales,
  PRECIO_CORONA,
  precioDe,
  puedeComprarCorona,
  territoriosDe,
  tropaVacia,
  UNIDADES,
  valorTributo,
  vecinosIniciales,
} from "../../sesion/comun/reinos";

/** Qué parte de la carta se está jugando. */
export type ModoPlan = "ciudad" | "tropas" | "oro" | "fortificar" | "asalto" | "nada";

export interface Plan {
  /** Se eligió hacer antes la acción extra de la carta. */
  extra: boolean;
  desde: TerritoryId | null;
  envios: { a: TerritoryId; tropas: Tropa }[];
  /** Qué envío se está ajustando. */
  enfoque: number;
  /** Ciudad del tributo, de la preparación o sitio de la acción extra. */
  sitio: TerritoryId | null;
  vecino: TerritoryId | null;
  cuantos: number;
  ficha: Compra["que"] | null;
  compras: Compra[];
  corona: boolean;
}

export const planVacio = (): Plan => ({
  extra: false,
  desde: null,
  envios: [],
  enfoque: 0,
  sitio: null,
  vecino: null,
  cuantos: 0,
  ficha: null,
  compras: [],
  corona: false,
});

export function modoDe(e: EstadoReinos, plan: Plan): ModoPlan {
  if (e.fase === "ciudades") return "ciudad";
  const t = e.turno;
  if (e.fase !== "ordenes" || !t) return "nada";
  const extra = t.carta === "asalto" ? "asalto" : "fortificar";
  if (t.extra && (plan.extra || !t.orden)) {
    if (!t.maniobraGratis || plan.extra) return extra;
  }
  if (t.orden) return esDeOro(t.carta) ? "oro" : "tropas";
  return t.maniobraGratis ? "tropas" : "nada";
}

const puedeExpandir = (e: EstadoReinos): boolean => e.turno?.orden === true;
const tope = (e: EstadoReinos): number => (e.turno?.carta === "doble" && e.turno.orden ? 2 : 1);

/** Los destinos a los que se puede marchar desde `desde`, y si son conquista. */
function marchas(e: EstadoReinos, p: PlayerId, desde: TerritoryId) {
  const expansion = puedeExpandir(e) ? destinosExpansion(e, p, desde) : [];
  const yaGratis = e.turno?.maniobraGratis === true;
  const maniobra = puedeExpandir(e) || yaGratis ? destinosManiobra(e, p, desde) : [];
  return { expansion, maniobra };
}
export const esExpansion = (e: EstadoReinos, p: PlayerId, a: TerritoryId): boolean => {
  const x = e.casillas[a];
  return x !== undefined && x.dueno !== p && x.disputa?.jugador !== p;
};

export const gastado = (e: EstadoReinos, p: PlayerId, plan: Plan): number =>
  plan.compras.reduce((n, c) => n + precioDe(e, p, c.que) * c.cantidad, 0) +
  (plan.corona ? PRECIO_CORONA : 0);

/** ¿Puede añadir una compra más de ese tipo? */
export function alcanza(e: EstadoReinos, p: PlayerId, plan: Plan, que: Compra["que"]): boolean {
  const oro = (e.jugadores[p]?.oro ?? 0) - gastado(e, p, plan);
  if (precioDe(e, p, que) > oro) return false;
  const ya = plan.compras.filter((c) => c.que === que).reduce((n, c) => n + c.cantidad, 0);
  return que === "castillo" ? ya < e.castillosLibres : ya < cupo(e, p, que);
}
export function puedeCorona(e: EstadoReinos, p: PlayerId, plan: Plan): boolean {
  const oro = (e.jugadores[p]?.oro ?? 0) - gastado(e, p, plan);
  return plan.corona || puedeComprarCorona(e, p, oro);
}

const sinCastillo = (e: EstadoReinos, p: PlayerId, plan: Plan): TerritoryId[] =>
  territoriosDe(e, p).filter((t) => {
    const x = e.casillas[t];
    return (
      x?.disputa === null &&
      !x.castillo &&
      !plan.compras.some((c) => c.que === "castillo" && c.territorio === t)
    );
  });

export interface Tocables {
  /** Se puede empezar por aquí. */
  elegibles: TerritoryId[];
  /** Destinos de lo ya elegido. */
  destinos: TerritoryId[];
}

export function tocables(e: EstadoReinos, p: PlayerId, plan: Plan): Tocables {
  switch (modoDe(e, plan)) {
    case "ciudad": {
      const destinos = plan.sitio ? vecinosIniciales(e, plan.sitio) : [];
      return { elegibles: ciudadesLibres(e), destinos };
    }
    case "tropas": {
      const elegibles = territoriosDe(e, p).filter((t) => {
        const m = marchas(e, p, t);
        return m.expansion.length + m.maniobra.length > 0;
      });
      if (plan.desde === null) return { elegibles, destinos: [] };
      const m = marchas(e, p, plan.desde);
      // La segunda marcha de «Doble marcha» sale del mismo sitio y también conquista.
      const otra = plan.envios[0] !== undefined && esExpansion(e, p, plan.envios[0].a);
      return {
        elegibles,
        destinos: otra && tope(e) === 2 ? m.expansion : [...m.expansion, ...m.maniobra],
      };
    }
    case "oro":
      if (plan.ficha === null) {
        return {
          elegibles: ciudadesDe(e, p).filter((t) => valorTributo(e, p, t) > 0),
          destinos: [],
        };
      }
      if (!alcanza(e, p, plan, plan.ficha)) return { elegibles: [], destinos: [] };
      if (plan.ficha === "castillo") return { elegibles: sinCastillo(e, p, plan), destinos: [] };
      return {
        elegibles: [
          ...new Set([
            ...dondeReclutar(e, p),
            ...plan.compras.filter((c) => c.que === "castillo").map((c) => c.territorio),
          ]),
        ],
        destinos: [],
      };
    case "fortificar":
      return { elegibles: dondeFortificar(e, p), destinos: [] };
    case "asalto":
      return {
        elegibles: [...new Set(territoriosDe(e, p).flatMap((t) => destinosAsalto(e, p, t)))],
        destinos: [],
      };
    default:
      return { elegibles: [], destinos: [] };
  }
}

/** Desde dónde disparan las catapultas contra `a`: donde más haya. */
export function origenAsalto(e: EstadoReinos, p: PlayerId, a: TerritoryId): TerritoryId | null {
  const n = (t: TerritoryId) => e.casillas[t]?.tropas.asedio ?? 0;
  return (
    territoriosDe(e, p)
      .filter((t) => destinosAsalto(e, p, t).includes(a))
      .sort((x, y) => n(y) - n(x))[0] ?? null
  );
}

/** Cuántas unidades pueden salir hacia `a` contando las de los otros envíos. */
function libres(e: EstadoReinos, p: PlayerId, plan: Plan, i: number): { total: number; de: Tropa } {
  const desde = plan.desde as TerritoryId;
  const a = plan.envios[i]?.a ?? "";
  const de = { ...(e.casillas[desde]?.tropas ?? tropaVacia()) };
  let total = esExpansion(e, p, a) ? disponibles(e, p, desde) : movibles(e, p, desde);
  plan.envios.forEach((x, k) => {
    if (k === i) return;
    for (const u of UNIDADES) de[u] -= x.tropas[u];
    total -= cuantas(x.tropas);
  });
  return { total, de };
}

/** `n` unidades de las que hay, empezando por las mejores o por las más baratas. */
function separar(de: Tropa, n: number, fuertes: boolean): Tropa {
  const t = tropaVacia();
  let faltan = n;
  for (const u of fuertes ? [...UNIDADES].reverse() : UNIDADES) {
    t[u] = Math.min(de[u], Math.max(0, faltan));
    faltan -= t[u];
  }
  return t;
}

/** Reparto de partida al elegir un destino: contra alguien van todos; a tierra vacía, uno. */
function proponer(e: EstadoReinos, p: PlayerId, plan: Plan, i: number): Plan {
  const envio = plan.envios[i];
  if (!envio) return plan;
  const l = libres(e, p, plan, i);
  const conquista = esExpansion(e, p, envio.a);
  const x = e.casillas[envio.a];
  const vacio = conquista && (x === undefined || cuantas(x.tropas) === 0);
  const tropas = separar(l.de, vacio ? 1 : l.total, !vacio);
  return cambiarEnvio(plan, i, tropas);
}
const cambiarEnvio = (plan: Plan, i: number, tropas: Tropa): Plan => ({
  ...plan,
  envios: plan.envios.map((x, k) => (k === i ? { ...x, tropas } : x)),
});

/** Suma o quita una unidad del envío que se está ajustando. */
export function ajustarEnvio(e: EstadoReinos, p: PlayerId, plan: Plan, u: Unidad, n: 1 | -1): Plan {
  const envio = plan.envios[plan.enfoque];
  if (!envio) return plan;
  const { total, de } = libres(e, p, plan, plan.enfoque);
  const tropas = { ...envio.tropas, [u]: envio.tropas[u] + n };
  if (tropas[u] < 0 || tropas[u] > de[u]) return plan;
  if (cuantas(tropas) > total || cuantas(tropas) < 1) return plan;
  return cambiarEnvio(plan, plan.enfoque, tropas);
}
/** Manda a todos los que puedan ir. */
export function todosAlEnvio(e: EstadoReinos, p: PlayerId, plan: Plan): Plan {
  if (!plan.envios[plan.enfoque]) return plan;
  const { total, de } = libres(e, p, plan, plan.enfoque);
  return cambiarEnvio(plan, plan.enfoque, separar(de, total, true));
}
export const cabeMas = (e: EstadoReinos, p: PlayerId, plan: Plan, u: Unidad): boolean =>
  ajustarEnvio(e, p, plan, u, 1) !== plan;
export const cabeMenos = (e: EstadoReinos, p: PlayerId, plan: Plan, u: Unidad): boolean =>
  ajustarEnvio(e, p, plan, u, -1) !== plan;

function sumarCompra(compras: Compra[], que: Compra["que"], territorio: TerritoryId): Compra[] {
  const i = compras.findIndex((c) => c.que === que && c.territorio === territorio);
  if (i < 0) return [...compras, { que, territorio, cantidad: 1 }];
  return compras.map((c, k) => (k === i ? { ...c, cantidad: c.cantidad + 1 } : c));
}

/** El plan después de tocar un territorio (o el mar: `null`). */
export function tocar(e: EstadoReinos, p: PlayerId, plan: Plan, t: TerritoryId | null): Plan {
  const { elegibles, destinos } = tocables(e, p, plan);
  const limpio: Plan = { ...planVacio(), extra: plan.extra };
  const modo = modoDe(e, plan);
  if (modo === "oro") {
    if (t === null || !elegibles.includes(t)) return plan.ficha === null ? limpio : plan;
    if (plan.ficha === null) return { ...limpio, sitio: t };
    return { ...plan, compras: sumarCompra(plan.compras, plan.ficha, t) };
  }
  if (t === null) return limpio;
  if (modo === "ciudad") {
    if (destinos.includes(t)) {
      return t === plan.vecino
        ? { ...plan, vecino: null, cuantos: 0 }
        : { ...plan, vecino: t, cuantos: Math.floor(lacayosIniciales(e) / 3) };
    }
    return elegibles.includes(t) ? { ...limpio, sitio: t } : limpio;
  }
  if (modo === "fortificar" || modo === "asalto") {
    return elegibles.includes(t) ? { ...limpio, sitio: t } : limpio;
  }
  if (modo !== "tropas") return limpio;
  if (plan.desde !== null && t !== plan.desde) {
    const ya = plan.envios.findIndex((x) => x.a === t);
    if (ya >= 0) return { ...plan, enfoque: ya };
    if (destinos.includes(t)) {
      const suma = plan.envios.length < tope(e) && plan.envios.length > 0 && esExpansion(e, p, t);
      const nuevo = { a: t, tropas: tropaVacia() };
      if (!suma) return proponer(e, p, { ...plan, envios: [nuevo], enfoque: 0 }, 0);
      // La primera marcha cede una unidad si se las había llevado todas.
      let base = plan;
      if (libres(e, p, { ...plan, envios: [...plan.envios, nuevo] }, 1).total < 1) {
        const primera = plan.envios[0] as Plan["envios"][number];
        const total = cuantas(primera.tropas);
        if (total < 2) return proponer(e, p, { ...plan, envios: [nuevo], enfoque: 0 }, 0);
        base = cambiarEnvio(plan, 0, separar(primera.tropas, Math.ceil(total / 2), true));
      }
      return proponer(e, p, { ...base, envios: [...base.envios, nuevo], enfoque: 1 }, 1);
    }
  }
  if (t === plan.desde) return limpio;
  return elegibles.includes(t) ? { ...limpio, desde: t } : limpio;
}

/** El plan que daría esa jugada: así un consejo se ve en el mapa antes de confirmarlo. */
export function planDe(e: EstadoReinos, j: JugadaReinos): Plan {
  const plan = planVacio();
  switch (j.tipo) {
    case "CIUDAD":
      return { ...plan, sitio: j.territorio, vecino: j.vecino, cuantos: j.cuantos };
    case "EXPANDIR":
      return { ...plan, desde: j.desde, envios: j.envios };
    case "MANIOBRA":
      return { ...plan, desde: j.desde, envios: [{ a: j.a, tropas: j.tropas }] };
    case "TRIBUTO":
      return { ...plan, sitio: j.ciudad };
    case "GASTAR":
      return { ...plan, compras: j.compras, corona: j.corona };
    case "FORTIFICAR":
      return { ...plan, extra: e.turno?.orden === true, sitio: j.territorio };
    case "ASALTO":
      return { ...plan, extra: e.turno?.orden === true, sitio: j.a };
    default:
      return plan;
  }
}

/** La jugada lista para enviar, o `null` si aún falta algo. */
export function jugadaDe(e: EstadoReinos, p: PlayerId, plan: Plan): JugadaReinos | null {
  switch (modoDe(e, plan)) {
    case "ciudad":
      if (plan.sitio === null) return null;
      return {
        tipo: "CIUDAD",
        territorio: plan.sitio,
        vecino: plan.vecino,
        cuantos: plan.vecino === null ? 0 : plan.cuantos,
      };
    case "tropas": {
      const uno = plan.envios[0];
      if (plan.desde === null || !uno) return null;
      if (plan.envios.some((x) => cuantas(x.tropas) < 1)) return null;
      if (!esExpansion(e, p, uno.a)) {
        return { tipo: "MANIOBRA", desde: plan.desde, a: uno.a, tropas: uno.tropas };
      }
      // Un castillo defendido solo se ataca llevando catapultas.
      const sinAsedio = plan.envios.some((x) => {
        const y = e.casillas[x.a];
        return y?.castillo === true && y.dueno !== null && x.tropas.asedio < 1;
      });
      return sinAsedio ? null : { tipo: "EXPANDIR", desde: plan.desde, envios: plan.envios };
    }
    case "oro":
      if (plan.compras.length > 0 || plan.corona) {
        return { tipo: "GASTAR", compras: plan.compras, corona: plan.corona };
      }
      return plan.sitio === null ? null : { tipo: "TRIBUTO", ciudad: plan.sitio };
    case "fortificar":
      return plan.sitio === null ? null : { tipo: "FORTIFICAR", territorio: plan.sitio };
    case "asalto": {
      const desde = plan.sitio === null ? null : origenAsalto(e, p, plan.sitio);
      return desde === null ? null : { tipo: "ASALTO", desde, a: plan.sitio as TerritoryId };
    }
    default:
      return null;
  }
}

/** Territorio junto al que sale el sello de confirmar. */
export function sitioDelSello(plan: Plan): TerritoryId | null {
  return plan.envios[plan.enfoque]?.a ?? plan.vecino ?? plan.sitio;
}

export const nombreCiudad = (t: TerritoryId): string | null => ciudadDe(t)?.nombre ?? null;
