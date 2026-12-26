// Bots del modo «Reinos»: crecen hacia las ciudades, cobran, reclutan y atacan con ventaja.
import { createRng } from "../engine/rng";
import type { GameState, PlayerId, Rng, TerritoryId } from "../protocol/tipos";
import {
  casilla,
  ciudadesDe,
  ciudadesLibres,
  coronasDe,
  cupo,
  destinosAsalto,
  destinosExpansion,
  destinosManiobra,
  disponibles,
  dondeFortificar,
  dondeReclutar,
  ejercitoEnTurno,
  lacayosIniciales,
  movibles,
  precioDe,
  puedeComprarCorona,
  territoriosDe,
  valorTributo,
  vecinos,
  vecinosIniciales,
} from "./consultas";
import { ciudadDe, cuantas, esDeOro, PRECIO_CORONA, tropaVacia, UNIDADES } from "./datos";
import type { CartaReino, Casilla, Compra, EstadoReinos, JugadaReinos, Tropa } from "./tipos";

/** Fuerza aproximada de una tropa en batalla. */
const fuerza = (t: Tropa): number => t.lacayo + t.arquero * 1.6 + t.caballeria * 2.6 + t.asedio * 5;
const defensa = (x: Casilla): number => fuerza(x.tropas) * (x.castillo ? 1.35 : 1.1);

/** Fuerza enemiga que puede entrar en `t`. */
function amenaza(e: EstadoReinos, p: PlayerId, t: TerritoryId): number {
  let mayor = 0;
  for (const v of vecinos(t)) {
    const x = e.casillas[v];
    if (x && x.dueno !== null && x.dueno !== p) {
      mayor = Math.max(mayor, fuerza(x.tropas));
    }
  }
  return mayor;
}

/** Lo que vale entrar en un territorio. */
function interes(e: EstadoReinos, t: TerritoryId): number {
  const c = ciudadDe(t);
  if (c) return 10 + c.valor + (c.ventaja === "corona" ? 8 : c.ventaja ? 2 : 0);
  const cerca = vecinos(t).filter((v) => ciudadDe(v) && e.casillas[v]?.dueno === null).length;
  return 1 + cerca * 3;
}

/** Separa `n` unidades de una tropa; con `fuertes`, primero las mejores. */
function separar(t: Tropa, n: number, fuertes: boolean): Tropa {
  const salida = tropaVacia();
  let faltan = n;
  for (const u of fuertes ? [...UNIDADES].reverse() : UNIDADES) {
    salida[u] = Math.min(t[u], faltan);
    faltan -= salida[u];
  }
  return salida;
}

/** `jefe`: quien manda en `p` si son mercenarios; sus tierras no se atacan. */
function expansion(
  e: EstadoReinos,
  p: PlayerId,
  carta: CartaReino,
  jefe: PlayerId,
): JugadaReinos | null {
  let mejor: { puntos: number; jugada: JugadaReinos } | null = null;
  for (const desde of territoriosDe(e, p)) {
    const origen = e.casillas[desde] as Casilla;
    const libres = disponibles(e, p, desde);
    if (libres < 1) continue;
    const reserva = ciudadDe(desde)
      ? Math.min(libres, Math.ceil(amenaza(e, p, desde) * 0.4))
      : Math.min(libres, 0);
    const opciones = destinosExpansion(e, p, desde)
      .filter((a) => jefe === p || e.casillas[a]?.dueno !== jefe)
      .map((a) => {
        const x = e.casillas[a] as Casilla;
        if (x.dueno === null || cuantas(x.tropas) === 0) {
          const n = Math.min(libres, (ciudadDe(a) ? 3 : 1) + (amenaza(e, p, a) > 0 ? 1 : 0));
          return { a, tropas: separar(origen.tropas, n, false), puntos: interes(e, a) };
        }
        const tropas = separar(origen.tropas, Math.max(1, libres - reserva), true);
        const ventaja = fuerza(tropas) / Math.max(1, defensa(x));
        if (ventaja < 1.25) return null;
        return { a, tropas, puntos: interes(e, a) * (ciudadDe(a) ? 1.2 : 0.5) };
      })
      .filter((o) => o !== null)
      .sort((x, y) => y.puntos - x.puntos);
    const primera = opciones[0];
    if (!primera) continue;
    const envios = [primera];
    let puntos = primera.puntos;
    if (carta === "doble") {
      const queda = { ...origen.tropas };
      for (const u of UNIDADES) queda[u] -= primera.tropas[u];
      const sobra = libres - cuantas(primera.tropas);
      const otra = opciones
        .slice(1)
        .find((o) => cuantas(o.tropas) <= sobra && UNIDADES.every((u) => o.tropas[u] <= queda[u]));
      if (otra) {
        envios.push(otra);
        puntos += otra.puntos;
      }
    }
    if (mejor === null || puntos > mejor.puntos) {
      mejor = {
        puntos,
        jugada: {
          tipo: "EXPANDIR",
          desde,
          envios: envios.map(({ a, tropas }) => ({ a, tropas })),
        },
      };
    }
  }
  return mejor?.jugada ?? null;
}

/** Distancia (en pasos) de cada territorio a lo que aún no es de `p` y vale la pena. */
function frentes(e: EstadoReinos, p: PlayerId): Map<TerritoryId, number> {
  const d = new Map<TerritoryId, number>();
  let capa = Object.keys(e.casillas).filter((t) => {
    const x = e.casillas[t] as Casilla;
    return x.dueno !== p && (ciudadDe(t) !== undefined || x.dueno !== null);
  });
  for (let i = 0; capa.length > 0; i++) {
    for (const t of capa) d.set(t, i);
    capa = [...new Set(capa.flatMap(vecinos))].filter((t) => !d.has(t));
  }
  return d;
}

function maniobra(e: EstadoReinos, p: PlayerId): JugadaReinos | null {
  const lejos = frentes(e, p);
  let mejor: { puntos: number; desde: TerritoryId; a: TerritoryId; n: number } | null = null;
  for (const desde of territoriosDe(e, p)) {
    // Siempre deja a alguien: una tierra vacía deja de ser suya.
    const n = Math.min(movibles(e, p, desde), cuantas((e.casillas[desde] as Casilla).tropas) - 1);
    if (n < 1) continue;
    for (const a of destinosManiobra(e, p, desde)) {
      const x = e.casillas[a] as Casilla;
      const avance = (lejos.get(desde) ?? 9) - (lejos.get(a) ?? 9);
      const refuerza = x.disputa ? 2 : 0;
      const puntos = (avance + refuerza) * n;
      if (avance + refuerza > 0 && (mejor === null || puntos > mejor.puntos)) {
        mejor = { puntos, desde, a, n };
      }
    }
  }
  if (mejor === null) return null;
  const tropas = separar((e.casillas[mejor.desde] as Casilla).tropas, mejor.n, true);
  return { tipo: "MANIOBRA", desde: mejor.desde, a: mejor.a, tropas };
}

function gasto(e: EstadoReinos, p: PlayerId): JugadaReinos | null {
  const j = e.jugadores[p];
  if (!j) return null;
  let oro = j.oro;
  const corona =
    puedeComprarCorona(e, p, oro) &&
    (oro >= PRECIO_CORONA + 5 || coronasDe(e, p) + 1 >= e.objetivo - 1);
  if (corona) oro -= PRECIO_CORONA;
  const lejos = frentes(e, p);
  const sitio = dondeReclutar(e, p).sort(
    (a, b) => (lejos.get(a) ?? 9) - (lejos.get(b) ?? 9) || amenaza(e, p, b) - amenaza(e, p, a),
  )[0];
  const compras: Compra[] = [];
  if (sitio !== undefined) {
    const comprar = (que: "lacayo" | "arquero" | "caballeria" | "asedio", tope: number) => {
      const n = Math.min(tope, cupo(e, p, que), Math.floor(oro / precioDe(e, p, que)));
      if (n < 1) return;
      compras.push({ que, territorio: sitio, cantidad: n });
      oro -= n * precioDe(e, p, que);
    };
    const castilloCerca = Object.values(e.casillas).some(
      (x) => x.castillo && x.dueno !== p && x.dueno !== null,
    );
    if (castilloCerca && cupo(e, p, "asedio") >= 3) comprar("asedio", 1);
    comprar("caballeria", Math.max(1, Math.floor(oro / 6)));
    comprar("arquero", Math.floor(oro / 5));
    comprar("lacayo", 99);
  }
  return compras.length > 0 || corona ? { tipo: "GASTAR", compras, corona } : null;
}

function tributo(e: EstadoReinos, p: PlayerId): { ciudad: TerritoryId; oro: number } | null {
  const opciones = ciudadesDe(e, p)
    .map((ciudad) => ({ ciudad, oro: valorTributo(e, p, ciudad) }))
    .filter((x) => x.oro > 0)
    .sort((a, b) => b.oro - a.oro);
  return opciones[0] ?? null;
}

/** Qué dos cartas jugar: primero dinero (si toca) y luego la mejor de tropas. */
function cartas(mano: readonly CartaReino[], rng: Rng): [CartaReino, CartaReino] {
  const oro = mano.filter(esDeOro);
  const tropas = rng.shuffle(mano.filter((x) => !esDeOro(x)));
  tropas.sort((a, b) => Number(b === "doble") - Number(a === "doble"));
  const elegidas = [...oro.slice(0, 1), ...tropas, ...oro.slice(1)].slice(0, 2);
  // A veces ataca antes de cobrar, para no ser siempre predecible.
  if (rng.int(4) === 0) elegidas.reverse();
  return elegidas as [CartaReino, CartaReino];
}

/** Jugada del bot `p`. Siempre devuelve una que el motor acepta. */
export function jugadaBot(state: GameState, yo: PlayerId, rng: Rng): JugadaReinos {
  const e = state.reinos as EstadoReinos;
  // Al mando de los mercenarios juega con las tropas de ellos.
  const p = e.fase === "ordenes" ? (ejercitoEnTurno(e) ?? yo) : yo;
  const j = e.jugadores[p];
  if (!j) return { tipo: "PASAR" };
  if (e.fase === "puja") return { tipo: "PUJAR", oro: rng.int(3) };
  if (e.fase === "mando") return { tipo: "PUJAR", oro: Math.min(j.oro, rng.int(4)) };
  if (e.fase === "ciudades") return ciudadInicial(state, p, rng);
  if (e.fase === "cartas") return { tipo: "CARTAS", cartas: cartas(j.mano, rng) };

  const t = e.turno;
  if (!t) return { tipo: "PASAR" };
  if (t.extra && t.carta === "asalto") {
    const opciones = territoriosDe(e, p).flatMap((desde) =>
      destinosAsalto(e, p, desde)
        .filter((a) => yo === p || e.casillas[a]?.dueno !== yo)
        .map((a) => ({ desde, a })),
    );
    opciones.sort((x, y) => interes(e, y.a) - interes(e, x.a));
    if (opciones[0]) return { tipo: "ASALTO", ...opciones[0] };
  }
  if (t.orden && esDeOro(t.carta)) {
    const cobro = tributo(e, p);
    if (j.oro >= 9 || (cobro !== null && j.oro >= 5 && j.oro > cobro.oro)) {
      const g = gasto(e, p);
      if (g) return g;
    }
    if (cobro) return { tipo: "TRIBUTO", ciudad: cobro.ciudad };
  } else if (t.orden) {
    const jugada = expansion(e, p, t.carta, yo) ?? maniobra(e, p);
    if (jugada) return jugada;
  } else if (t.maniobraGratis) {
    const m = maniobra(e, p);
    if (m) return m;
  }
  if (t.extra && t.carta === "fortificar") {
    const sitio = dondeFortificar(e, p).sort(
      (a, b) =>
        amenaza(e, p, b) +
        (e.casillas[b]?.disputa ? 20 : 0) -
        (amenaza(e, p, a) + (e.casillas[a]?.disputa ? 20 : 0)),
    )[0];
    if (sitio !== undefined) return { tipo: "FORTIFICAR", territorio: sitio };
  }
  return { tipo: "PASAR" };
}

function ciudadInicial(state: GameState, p: PlayerId, rng: Rng): JugadaReinos {
  const e = state.reinos as EstadoReinos;
  const mias = ciudadesDe(e, p);
  const opciones = rng.shuffle(ciudadesLibres(e)).sort((a, b) => {
    const puntos = (t: TerritoryId) => {
      const cerca = mias.some((m) => vecinos(m).some((v) => v === t || vecinos(v).includes(t)));
      const rival = vecinos(t).some((v) => {
        const d = casilla(e, v)?.dueno;
        return d !== null && d !== p;
      });
      return (ciudadDe(t)?.valor ?? 0) + (cerca ? 2 : 0) - (rival ? 2 : 0);
    };
    return puntos(b) - puntos(a);
  });
  // Entre las dos mejores, al azar: que no empiecen todas las partidas igual.
  const territorio = opciones[rng.int(Math.min(2, opciones.length))] as TerritoryId;
  const vecino =
    rng.shuffle(vecinosIniciales(e, territorio)).sort((a, b) => interes(e, b) - interes(e, a))[0] ??
    null;
  return {
    tipo: "CIUDAD",
    territorio,
    vecino,
    cuantos: vecino === null ? 0 : Math.floor(lacayosIniciales(e) * 0.4),
  };
}

/** Lo que haría un bot en su lugar, para proponérselo a quien está aprendiendo: solo mira lo público. */
export const consejoReinos = (e: EstadoReinos, p: PlayerId): JugadaReinos =>
  jugadaBot({ reinos: e } as GameState, p, createRng(e.ronda * 100 + e.indice));

/** Lo mínimo cuando a alguien se le acaba el tiempo: elige por él y pasa sus órdenes. */
export function jugadaSinTiempo(state: GameState, p: PlayerId, rng: Rng): JugadaReinos {
  const fase = state.reinos?.fase;
  if (fase === "puja" || fase === "mando") return { tipo: "PUJAR", oro: 0 };
  if (fase === "ordenes") return { tipo: "PASAR" };
  return jugadaBot(state, p, rng);
}
