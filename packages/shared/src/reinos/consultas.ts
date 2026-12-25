// Consultas puras del modo «Reinos»: las usan el motor, los bots y la pantalla.
import { getMap, neighbors } from "../maps/registro";
import type { MapDefinition } from "../maps/definicion";
import type { PlayerId, TerritoryId } from "../protocol/tipos";
import {
  CIUDADES,
  ciudadDe,
  cuantas,
  esMercenario,
  MAPA_REINOS,
  PRECIO,
  PRECIO_CASTILLO,
  PRECIO_CORONA,
  reparto,
  TOPE,
} from "./datos";
import type { Casilla, Compra, EstadoReinos, Tropa, Unidad } from "./tipos";

const mapa = (): MapDefinition => getMap(MAPA_REINOS) as MapDefinition;
export const vecinos = (t: TerritoryId): TerritoryId[] => [...neighbors(mapa(), t)];

/** ¿Se cruza el mar entre los dos territorios? (el asalto de asedio no puede) */
export function porMar(a: TerritoryId, b: TerritoryId): boolean {
  return mapa().adjacency.some(
    ([x, y, o]) => ((x === a && y === b) || (x === b && y === a)) && o?.sea === true,
  );
}

export const casilla = (e: EstadoReinos, t: TerritoryId): Casilla | undefined =>
  Object.hasOwn(e.casillas, t) ? e.casillas[t] : undefined;

export const territoriosDe = (e: EstadoReinos, p: PlayerId): TerritoryId[] =>
  Object.keys(e.casillas).filter((t) => e.casillas[t]?.dueno === p);

export const ciudadesDe = (e: EstadoReinos, p: PlayerId): TerritoryId[] =>
  CIUDADES.filter((c) => e.casillas[c.territorio]?.dueno === p).map((c) => c.territorio);

/** Coronas de `p`: una por ciudad (Roma, dos) y una por carta de corona. */
export function coronasDe(e: EstadoReinos, p: PlayerId): number {
  const ciudades = ciudadesDe(e, p).reduce(
    (n, t) => n + (ciudadDe(t)?.ventaja === "corona" ? 2 : 1),
    0,
  );
  return ciudades + (e.jugadores[p]?.cartasCorona ?? 0);
}

/** Tiene la ventaja de esa ciudad desde el principio de la ronda y la conserva. */
export function tieneVentaja(e: EstadoReinos, p: PlayerId, ventaja: string): boolean {
  const c = CIUDADES.find((x) => x.ventaja === ventaja);
  return (
    c !== undefined &&
    e.ventajas[c.territorio] === p &&
    e.casillas[c.territorio]?.dueno === p &&
    !e.casillas[c.territorio]?.disputa
  );
}

/** Territorios de `p` unidos a `desde` por tierras suyas; las disputas cortan el camino. */
export function conectados(e: EstadoReinos, p: PlayerId, desde: TerritoryId): TerritoryId[] {
  const propio = (t: TerritoryId) => {
    const x = casilla(e, t);
    return x?.dueno === p && x.disputa === null;
  };
  if (!propio(desde)) return [];
  const vistos = new Set([desde]);
  const cola = [desde];
  for (let t = cola.pop(); t !== undefined; t = cola.pop()) {
    for (const v of vecinos(t)) {
      if (!vistos.has(v) && propio(v)) {
        vistos.add(v);
        cola.push(v);
      }
    }
  }
  return [...vistos];
}

/** Monedas que daría cobrar el tributo desde esa ciudad. */
export function valorTributo(e: EstadoReinos, p: PlayerId, ciudad: TerritoryId): number {
  if (!ciudadDe(ciudad)) return 0;
  return conectados(e, p, ciudad).reduce((n, t) => n + (ciudadDe(t)?.valor ?? 1), 0);
}

/** Por dónde va una maniobra: el camino más corto por territorios propios sin disputa. */
export function caminoManiobra(
  e: EstadoReinos,
  p: PlayerId,
  desde: TerritoryId,
  a: TerritoryId,
): TerritoryId[] {
  const pasa = (t: TerritoryId) => {
    const x = casilla(e, t);
    return x?.dueno === p && x.disputa === null;
  };
  const previo = new Map<TerritoryId, TerritoryId | null>([[desde, null]]);
  const cola = [desde];
  for (let t = cola.shift(); t !== undefined && t !== a; t = cola.shift())
    for (const v of vecinos(t))
      if (!previo.has(v) && (v === a || pasa(v))) {
        previo.set(v, t);
        cola.push(v);
      }
  if (!previo.has(a)) return [desde, a];
  const camino: TerritoryId[] = [];
  for (let t: TerritoryId | null = a; t !== null; t = previo.get(t) ?? null) camino.unshift(t);
  return camino;
}

/** Lo que `p` puede sacar de un territorio suyo para expandirse. */
export function disponibles(e: EstadoReinos, p: PlayerId, t: TerritoryId): number {
  const x = casilla(e, t);
  if (!x || x.dueno !== p) return 0;
  return Math.max(0, cuantas(x.tropas) - Math.max(1, x.disputa ? cuantas(x.disputa.tropas) : 0));
}

/** Vecinos a los que `p` puede expandirse desde `desde`. */
export function destinosExpansion(e: EstadoReinos, p: PlayerId, desde: TerritoryId): TerritoryId[] {
  if (disponibles(e, p, desde) < 1) return [];
  const asedio = e.casillas[desde]?.tropas.asedio ?? 0;
  return vecinos(desde).filter((t) => {
    const x = casilla(e, t);
    if (!x || x.dueno === p || x.disputa) return false;
    return !x.castillo || x.dueno === null || asedio > 0;
  });
}

/** Lo que se puede sacar con una maniobra (donde hay ciudad o castillo queda al menos una). */
export function movibles(e: EstadoReinos, p: PlayerId, t: TerritoryId): number {
  const x = casilla(e, t);
  if (!x || x.dueno !== p || x.disputa) return 0;
  return Math.max(0, cuantas(x.tropas) - (ciudadDe(t) || x.castillo ? 1 : 0));
}

/** Destinos de una maniobra: hasta 2 pasos por tierras propias. */
export function destinosManiobra(e: EstadoReinos, p: PlayerId, desde: TerritoryId): TerritoryId[] {
  if (movibles(e, p, desde) < 1) return [];
  const llega = (t: TerritoryId) => {
    const x = casilla(e, t);
    return x !== undefined && (x.dueno === p || x.disputa?.jugador === p);
  };
  const salida = new Set<TerritoryId>();
  for (const a of vecinos(desde)) {
    if (!llega(a)) continue;
    salida.add(a);
    if (e.casillas[a]?.disputa) continue; // ahí se detienen
    for (const b of vecinos(a)) if (b !== desde && llega(b)) salida.add(b);
  }
  return [...salida];
}

/** Objetivos de un asalto de asedio desde `desde`. */
export function destinosAsalto(e: EstadoReinos, p: PlayerId, desde: TerritoryId): TerritoryId[] {
  const x = casilla(e, desde);
  if (!x || x.dueno !== p || x.disputa || x.tropas.asedio < 1) return [];
  return vecinos(desde).filter((t) => {
    const y = casilla(e, t);
    return (
      y !== undefined &&
      y.dueno !== null &&
      y.dueno !== p &&
      !y.disputa &&
      cuantas(y.tropas) > 0 &&
      !porMar(desde, t)
    );
  });
}

/** Dónde puede fortificar: ciudades y castillos suyos. */
export const dondeFortificar = (e: EstadoReinos, p: PlayerId): TerritoryId[] =>
  territoriosDe(e, p).filter((t) => ciudadDe(t) !== undefined || e.casillas[t]?.castillo === true);

/** Dónde puede reclutar: ciudades y castillos sin disputa (con Kiev, también lo conectado a ella). */
export function dondeReclutar(e: EstadoReinos, p: PlayerId): TerritoryId[] {
  const sitios = new Set(dondeFortificar(e, p).filter((t) => !e.casillas[t]?.disputa));
  if (tieneVentaja(e, p, "reclutar")) {
    for (const t of conectados(e, p, "kiev")) sitios.add(t);
  }
  return [...sitios];
}

/** Unidades de cada tipo que `p` tiene en todo el mapa. */
export function tropasDe(e: EstadoReinos, p: PlayerId): Tropa {
  const suma: Tropa = { lacayo: 0, arquero: 0, caballeria: 0, asedio: 0 };
  for (const x of Object.values(e.casillas)) {
    for (const u of Object.keys(suma) as Unidad[]) {
      if (x.dueno === p) suma[u] += x.tropas[u];
      if (x.disputa?.jugador === p) suma[u] += x.disputa.tropas[u];
    }
  }
  return suma;
}

/** Cuántas unidades más de ese tipo puede tener. */
export const cupo = (e: EstadoReinos, p: PlayerId, u: Unidad): number =>
  Math.max(0, TOPE[u] - tropasDe(e, p)[u]);

export const precioDe = (e: EstadoReinos, p: PlayerId, que: Compra["que"]): number =>
  que === "castillo" ? PRECIO_CASTILLO - (tieneVentaja(e, p, "maniobra") ? 3 : 0) : PRECIO[que];

/** Quiénes tienen que decidir ahora. */
export function actoresReinos(e: EstadoReinos): PlayerId[] {
  if (e.fase === "puja" || e.fase === "cartas" || e.fase === "mando") {
    return e.orden.filter((p) => e.jugadores[p]?.listo === false);
  }
  const p = ejercitoEnTurno(e);
  return p === null ? [] : [e.mando[p] ?? p];
}

/** El ejército que juega ahora: el de un jugador o el mercenario que alguien manda esta ronda. */
export const ejercitoEnTurno = (e: EstadoReinos): PlayerId | null => e.orden[e.indice] ?? null;

/** El ejército que mueve `p` en este momento (el suyo, si no le toca con un mercenario). */
export function ejercitoDe(e: EstadoReinos, p: PlayerId): PlayerId {
  const t = e.fase === "ordenes" ? ejercitoEnTurno(e) : null;
  return t !== null && e.mando[t] === p ? t : p;
}

/** Lacayos con los que arranca cada ciudad elegida. */
export const lacayosIniciales = (e: EstadoReinos): number =>
  reparto(Object.keys(e.jugadores).filter((p) => !esMercenario(p)).length).lacayos;

/** ¿Puede comprar una carta de corona con `oro` monedas? */
export function puedeComprarCorona(e: EstadoReinos, p: PlayerId, oro: number): boolean {
  const j = e.jugadores[p];
  if (!j || esMercenario(p) || e.coronasLibres < 1 || j.comproCorona) return false;
  return oro >= PRECIO_CORONA;
}

/** Ciudades mayores que nadie ha elegido todavía (preparación). */
export const ciudadesLibres = (e: EstadoReinos): TerritoryId[] =>
  CIUDADES.filter((x) => x.ventaja !== null && e.casillas[x.territorio]?.dueno === null).map(
    (x) => x.territorio,
  );

/** Dónde puede ir parte de la tropa inicial: un vecino vacío y sin ciudad. */
export const vecinosIniciales = (e: EstadoReinos, t: TerritoryId): TerritoryId[] =>
  vecinos(t).filter((v) => e.casillas[v]?.dueno === null && !ciudadDe(v));
