// Motor del modo «Reinos» (SPEC-REG-004): preparación, cartas, órdenes y cierre de ronda.
// Función pura como `applyAction`: trabaja sobre una copia y nunca lanza con entradas del cliente.
import type {
  ApplyResult,
  ErrorCode,
  GameEvent,
  GameState,
  PlayerId,
  Rng,
  TerritoryId,
} from "../protocol/tipos";
import { aciertos, pelear, quitarBajas, tirar } from "./batalla";
import {
  actoresReinos,
  casilla,
  ciudadesDe,
  ciudadesLibres,
  conectados,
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
  tieneVentaja,
  valorTributo,
  vecinosIniciales,
} from "./consultas";
import {
  BARAJA,
  CIUDADES,
  ciudadDe,
  cuantas,
  esDeOro,
  esMercenario,
  MERCENARIOS,
  ORO_INICIAL,
  PRECIO_CORONA,
  reparto,
  tropa,
  tropaVacia,
  UNIDADES,
  type Ventaja,
} from "./datos";
import { duracionSuceso } from "./duracion";
import type {
  Casilla,
  Compra,
  EstadoReinos,
  JugadaReinos,
  JugadorReino,
  SucesoReinos,
  Tropa,
} from "./tipos";

/** Rechazo de una jugada: se convierte en un `ApplyResult` de error. */
class Rechazo extends Error {
  readonly codigo: ErrorCode;
  constructor(codigo: ErrorCode) {
    super(codigo);
    this.codigo = codigo;
  }
}
function exigir(condicion: unknown, codigo: ErrorCode = "INVALID_ACTION"): asserts condicion {
  if (!condicion) throw new Rechazo(codigo);
}

interface Contexto {
  s: GameState;
  e: EstadoReinos;
  now: number;
  sucesos: GameEvent[];
}
const contar = (c: Contexto, suceso: SucesoReinos): void => {
  c.sucesos.push({ type: "REINOS", suceso });
};

const sumar = (a: Tropa, b: Tropa): void => {
  for (const u of UNIDADES) a[u] += b[u];
};
const restar = (a: Tropa, b: Tropa): void => {
  for (const u of UNIDADES) a[u] -= b[u];
};
const cabe = (b: Tropa, a: Tropa): boolean =>
  UNIDADES.every((u) => Number.isInteger(b[u]) && b[u] >= 0 && b[u] <= a[u]);
const en = (e: EstadoReinos, t: TerritoryId): Casilla => e.casillas[t] as Casilla;

/** Copia dueño y tropas a `territories`, que es lo que leen el mapa y la lista de jugadores. */
function reflejar(s: GameState, e: EstadoReinos): void {
  for (const [t, x] of Object.entries(e.casillas)) {
    s.territories[t] = {
      owner: esMercenario(x.dueno) ? "neutral" : x.dueno,
      armies: cuantas(x.tropas),
    };
  }
  const aLaVez =
    e.fase === "puja" || e.fase === "cartas" || e.fase === "mando" || s.status === "GAME_OVER";
  s.currentPlayer = aLaVez ? null : (actoresReinos(e)[0] ?? null);
  s.round = e.ronda;
}

/** Da un plazo nuevo a quien le toca decidir. */
function ponerPlazo(c: Contexto): void {
  const seg = c.s.config.turnTimerSeconds;
  c.s.turnDeadline = seg === null ? null : c.now + seg * 1000;
  c.s.turn++;
}

/** Queda sin reclamar; los castillos no se derriban: son de quien entre después. */
function vaciar(x: Casilla): void {
  x.dueno = null;
  x.tropas = tropaVacia();
}

const jugadorNuevo = (): JugadorReino => ({
  oro: ORO_INICIAL,
  cartasCorona: 0,
  mano: [...BARAJA],
  elegidas: [],
  puja: null,
  listo: false,
  gracia: false,
  comproCorona: false,
});

/** Con 2 o 3 jugadores, los mercenarios ocupan ciudades mayores al azar (SPEC-REG-004 §3.10). */
function ponerMercenarios(e: EstadoReinos, jugadores: number, rng: Rng): void {
  const { mercenarios, suyas } = reparto(jugadores);
  const sitios = rng.shuffle(ciudadesLibres(e));
  for (const m of MERCENARIOS.slice(0, mercenarios)) {
    const j = { ...jugadorNuevo(), mano: rng.shuffle([...BARAJA]), listo: true };
    sitios.splice(0, suyas).forEach((t, i) => {
      Object.assign(en(e, t), { dueno: m, tropas: tropa({ lacayo: 10 }), castillo: i === 0 });
      if (i === 0) e.castillosLibres--;
      j.oro += ciudadDe(t)?.valor ?? 0;
    });
    e.jugadores[m] = j;
    e.mercenarios.push(m);
  }
}

/** Deja la partida lista para la puja inicial (la llama START_GAME con el orden ya sorteado). */
export function empezarReinos(state: GameState, rng: Rng, now: number): GameState {
  const n = state.turnOrder.length;
  const e: EstadoReinos = {
    fase: "puja",
    ronda: 0,
    objetivo: reparto(n).objetivo,
    casillas: {},
    jugadores: {},
    mercenarios: [],
    subasta: null,
    mando: {},
    primero: null,
    siguientePrimero: null,
    orden: [...state.turnOrder],
    indice: 0,
    paso: 0,
    turno: null,
    ventajas: {},
    castillosLibres: 8 + Math.max(0, n - 4) * 2,
    coronasLibres: 8,
    espera: 0,
  };
  for (const t of Object.keys(state.territories)) {
    e.casillas[t] = { dueno: null, tropas: tropaVacia(), castillo: false, disputa: null };
  }
  for (const p of state.turnOrder) e.jugadores[p] = jugadorNuevo();
  ponerMercenarios(e, n, rng);
  const s: GameState = {
    ...state,
    status: "IN_TURN",
    phase: null,
    setup: null,
    deck: [],
    reinos: e,
    territories: {},
  };
  reflejar(s, e);
  ponerPlazo({ s, e, now, sucesos: [] });
  return s;
}

const vivosDe = (s: GameState): PlayerId[] => s.turnOrder.filter((p) => !s.players[p]?.eliminated);

/** Orden de los jugadores a partir del primero. */
function ordenDesde(s: GameState, primero: PlayerId): PlayerId[] {
  const vivos = vivosDe(s);
  const i = Math.max(0, vivos.indexOf(primero));
  return [...vivos.slice(i), ...vivos.slice(0, i)];
}

/**
 * Orden de la ronda con los mercenarios: con 3 jugadores van siempre los últimos; con 2, cada ejército va
 * detrás del mismo jugador toda la partida.
 */
function ordenConMercenarios(s: GameState, e: EstadoReinos, primero: PlayerId): PlayerId[] {
  const orden = ordenDesde(s, primero);
  if (s.turnOrder.length !== 2) return [...orden, ...e.mercenarios];
  return orden.flatMap((p) => {
    const suyo = MERCENARIOS[s.turnOrder.indexOf(p)] ?? "";
    return e.mercenarios.includes(suyo) ? [p, suyo] : [p];
  });
}

function empezarRonda(c: Contexto, primero: PlayerId, rng: Rng): void {
  const { e } = c;
  e.fase = "cartas";
  e.ronda++;
  e.primero = primero;
  e.siguientePrimero = primero;
  e.orden = ordenConMercenarios(c.s, e, primero);
  e.mando = {};
  e.subasta = null;
  e.indice = 0;
  e.paso = 0;
  e.turno = null;
  e.ventajas = {};
  for (const x of CIUDADES) {
    const d = e.casillas[x.territorio]?.dueno;
    if (x.ventaja && d) e.ventajas[x.territorio] = d;
  }
  for (const [p, j] of Object.entries(e.jugadores)) {
    const suelto = esMercenario(p);
    if (j.mano.length < 2) j.mano = suelto ? rng.shuffle([...BARAJA]) : [...BARAJA];
    // Las cartas de los mercenarios salen de su montón barajado, sin que nadie las vea.
    j.elegidas = suelto ? j.mano.splice(0, 2) : [];
    j.puja = null;
    j.listo = suelto;
    j.comproCorona = false;
  }
  contar(c, { tipo: "RONDA", ronda: e.ronda, primero });
  ponerPlazo(c);
}

/** Da la vuelta a la carta de quien juega ahora. */
function revelar(c: Contexto): void {
  const { e } = c;
  const p = e.orden[e.indice] as PlayerId;
  const carta = e.jugadores[p]?.elegidas[e.paso];
  if (carta === undefined) throw new Error("reinos: falta la carta elegida");
  e.turno = {
    carta,
    orden: true,
    extra: carta === "fortificar" || carta === "asalto",
    maniobraGratis: false,
  };
  contar(c, { tipo: "CARTA", jugador: p, carta, paso: e.paso });
  if (carta === "rey" && !esMercenario(p)) {
    e.siguientePrimero = p;
    contar(c, { tipo: "REY", jugador: p });
  }
  ponerPlazo(c);
}

/** Pasa al jugador siguiente, a la segunda carta o al cierre de la ronda. */
function siguiente(c: Contexto, rng: Rng): void {
  const { e } = c;
  e.turno = null;
  e.indice++;
  if (e.indice >= e.orden.length) {
    e.indice = 0;
    if (e.paso === 1) {
      cerrarRonda(c, rng);
      return;
    }
    e.paso = 1;
  }
  revelar(c);
}

/** ¿Le queda algo que pueda hacer con su carta? Si no, el turno pasa solo. */
function comprobarTurno(c: Contexto, p: PlayerId, rng: Rng): void {
  const { e } = c;
  const t = e.turno;
  if (!t || t.orden) return;
  const mios = territoriosDe(e, p);
  const asalto = t.carta === "asalto" && mios.some((x) => destinosAsalto(e, p, x).length > 0);
  const fortificar = t.carta === "fortificar" && dondeFortificar(e, p).length > 0;
  const gratis = t.maniobraGratis && mios.some((x) => destinosManiobra(e, p, x).length > 0);
  if (!(t.extra && (asalto || fortificar)) && !gratis) siguiente(c, rng);
}

function resolverBatallas(c: Contexto, rng: Rng): void {
  const { e } = c;
  for (const [t, x] of Object.entries(e.casillas)) {
    const d = x.disputa;
    if (!d || x.dueno === null) continue;
    const defensor = x.dueno;
    const r = pelear(d.tropas, x.tropas, x.castillo, rng);
    const vivoA = cuantas(r.atacante) > 0;
    const vivoD = cuantas(r.defensor) > 0;
    const j = e.jugadores[d.jugador];
    const oro = vivoA && tieneVentaja(e, d.jugador, "botin") ? 4 : 0;
    if (j) j.oro += oro;
    contar(c, {
      tipo: "BATALLA",
      territorio: t,
      desde: d.desde,
      atacante: d.jugador,
      defensor,
      tropasAtacante: { ...d.tropas },
      tropasDefensor: { ...x.tropas },
      castillo: x.castillo,
      tiradas: r.tiradas,
      ganador: vivoA ? d.jugador : vivoD ? defensor : null,
      oro,
    });
    x.disputa = null;
    if (vivoA) {
      x.dueno = d.jugador;
      x.tropas = r.atacante;
    } else if (vivoD) x.tropas = r.defensor;
    else vaciar(x);
  }
}

/** Batallas, coronas, eliminados y ronda nueva (SPEC-REG-004 §3.4 y §3.9). */
function cerrarRonda(c: Contexto, rng: Rng): void {
  const { s, e } = c;
  resolverBatallas(c, rng);
  const vivos = vivosDe(s);
  const coronas = Object.fromEntries(vivos.map((p) => [p, coronasDe(e, p)]));
  contar(c, { tipo: "CORONAS", coronas });

  const puntos = (p: PlayerId) =>
    (coronas[p] ?? 0) * 1e6 +
    territoriosDe(e, p).length * 1e4 +
    (e.jugadores[p]?.oro ?? 0) +
    (e.siguientePrimero === p ? 10 : 0);
  const mejor = (ps: PlayerId[]) => [...ps].sort((a, b) => puntos(b) - puntos(a))[0];
  let ganador = mejor(vivos.filter((p) => (coronas[p] ?? 0) >= e.objetivo));

  if (ganador === undefined) {
    for (const p of vivos) {
      const j = e.jugadores[p];
      const jugador = s.players[p];
      if (!j || !jugador) continue;
      if (ciudadesDe(e, p).length > 0) j.gracia = false;
      else if (j.cartasCorona > 0 && !j.gracia) j.gracia = true;
      else {
        s.players[p] = { ...jugador, eliminated: true };
        for (const t of territoriosDe(e, p)) vaciar(en(e, t));
        contar(c, { tipo: "ELIMINADO", jugador: p });
      }
    }
    for (const m of [...e.mercenarios]) {
      if (ciudadesDe(e, m).length > 0) continue;
      for (const t of territoriosDe(e, m)) vaciar(en(e, t));
      e.mercenarios = e.mercenarios.filter((x) => x !== m);
      contar(c, { tipo: "ELIMINADO", jugador: m });
    }
    const quedan = vivosDe(s);
    if (quedan.length <= 1) ganador = quedan[0] ?? mejor(vivos);
  }
  if (ganador !== undefined) {
    s.status = "GAME_OVER";
    s.turnDeadline = null;
    s.lastWinner = { winner: ganador, reason: "reinos" };
    c.sucesos.push({ type: "GAME_OVER", winner: ganador, reason: "reinos" });
    return;
  }
  // Si el primer jugador cayó, empieza el que iba detrás.
  const i = s.turnOrder.indexOf(e.siguientePrimero ?? "");
  const vuelta = [...s.turnOrder.slice(i), ...s.turnOrder.slice(0, i)];
  empezarRonda(c, vuelta.find((p) => !s.players[p]?.eliminated) as PlayerId, rng);
}

/** Todos pujaron: gana la puja más alta (los empates, a suertes) y solo paga quien gana. */
function resolverPujas(c: Contexto, rng: Rng): { pujas: Record<PlayerId, number>; gana: PlayerId } {
  const { s, e } = c;
  const todos = vivosDe(s);
  const pujas = Object.fromEntries(todos.map((x) => [x, e.jugadores[x]?.puja ?? 0]));
  const tope = Math.max(...Object.values(pujas));
  const empatados = todos.filter((x) => pujas[x] === tope);
  const gana = empatados[rng.int(empatados.length)] as PlayerId;
  for (const p of todos) {
    const j = e.jugadores[p];
    if (!j) continue;
    if (p === gana) j.oro -= tope;
    j.puja = null;
    j.listo = false;
  }
  return { pujas, gana };
}

/** Saca a puja el mando del siguiente ejército mercenario; si ya no quedan, empiezan las órdenes. */
function subastar(c: Contexto): void {
  const { s, e } = c;
  const ejercito = e.mercenarios.find((m) => e.mando[m] === undefined);
  e.subasta = ejercito ?? null;
  if (ejercito === undefined) {
    e.fase = "ordenes";
    revelar(c);
    return;
  }
  e.fase = "mando";
  for (const p of vivosDe(s)) (e.jugadores[p] as JugadorReino).listo = false;
  ponerPlazo(c);
}

function adjudicarMando(c: Contexto, rng: Rng): void {
  const { e } = c;
  const ejercito = e.subasta as PlayerId;
  const { pujas, gana } = resolverPujas(c, rng);
  // Lo pagado va a las arcas de los mercenarios, no a la reserva.
  (e.jugadores[ejercito] as JugadorReino).oro += pujas[gana] ?? 0;
  e.mando[ejercito] = gana;
  contar(c, { tipo: "MANDO", ejercito, pujas, gana });
  subastar(c);
}

/** Abierta la puja inicial, quien la gana empieza a elegir ciudades. */
function abrirPujas(c: Contexto, rng: Rng): void {
  const { s, e } = c;
  const { pujas, gana: primero } = resolverPujas(c, rng);
  contar(c, { tipo: "PUJAS", pujas, primero });
  e.primero = primero;
  const vuelta = ordenDesde(s, primero);
  // Cada vuelta la empieza quien cerró la anterior, para que nadie elija siempre el último.
  e.orden = Array.from({ length: reparto(vuelta.length).ciudades }, (_, i) =>
    i % 2 === 0 ? vuelta : [...vuelta].reverse(),
  ).flat();
  e.indice = 0;
  e.fase = "ciudades";
  ponerPlazo(c);
}

function elegirCiudad(
  c: Contexto,
  p: PlayerId,
  a: Extract<JugadaReinos, { tipo: "CIUDAD" }>,
  rng: Rng,
): void {
  const { s, e } = c;
  const ciudad = ciudadDe(a.territorio);
  exigir(ciudad && ciudadesLibres(e).includes(a.territorio), "INVALID_TERRITORY");
  const lacayos = lacayosIniciales(e);
  let fuera = 0;
  if (a.vecino !== null) {
    exigir(vecinosIniciales(e, a.territorio).includes(a.vecino), "INVALID_TERRITORY");
    exigir(Number.isInteger(a.cuantos) && a.cuantos >= 1 && a.cuantos < lacayos, "INVALID_COUNT");
    fuera = a.cuantos;
    Object.assign(en(e, a.vecino), { dueno: p, tropas: tropa({ lacayo: fuera }) });
  }
  const x = en(e, a.territorio);
  if (ciudadesDe(e, p).length < reparto(s.turnOrder.length).castillos && e.castillosLibres > 0) {
    x.castillo = true;
    e.castillosLibres--;
  }
  x.dueno = p;
  x.tropas = tropa({ lacayo: lacayos - fuera });
  const j = e.jugadores[p];
  if (j) j.oro += ciudad.valor;
  contar(c, {
    tipo: "CIUDAD",
    jugador: p,
    territorio: a.territorio,
    vecino: a.vecino,
    cuantos: fuera,
    oro: ciudad.valor,
  });
  e.indice++;
  if (e.indice < e.orden.length) {
    ponerPlazo(c);
    return;
  }
  empezarRonda(c, e.primero as PlayerId, rng);
}

/** Las órdenes y acciones extra de la carta que está en juego. */
function ordenar(c: Contexto, p: PlayerId, a: JugadaReinos, rng: Rng): void {
  const { e } = c;
  const t = e.turno;
  const j = e.jugadores[p];
  if (!t || !j) throw new Error("reinos: turno sin carta");
  const deTropas = !esDeOro(t.carta);
  switch (a.tipo) {
    case "PASAR":
      siguiente(c, rng);
      return;
    case "EXPANDIR": {
      exigir(t.orden && deTropas, "WRONG_PHASE");
      const origen = casilla(e, a.desde);
      exigir(origen && origen.dueno === p, "NOT_OWNER");
      exigir(a.envios.length >= 1 && a.envios.length <= (t.carta === "doble" ? 2 : 1));
      exigir(new Set(a.envios.map((x) => x.a)).size === a.envios.length);
      const posibles = destinosExpansion(e, p, a.desde);
      const total = tropaVacia();
      for (const x of a.envios) {
        exigir(posibles.includes(x.a), "INVALID_TERRITORY");
        exigir(cabe(x.tropas, origen.tropas) && cuantas(x.tropas) >= 1, "INVALID_COUNT");
        const y = en(e, x.a);
        exigir(y.dueno === null || !y.castillo || x.tropas.asedio >= 1, "INSUFFICIENT_ARMIES");
        sumar(total, x.tropas);
      }
      exigir(
        cabe(total, origen.tropas) && cuantas(total) <= disponibles(e, p, a.desde),
        "INSUFFICIENT_ARMIES",
      );
      restar(origen.tropas, total);
      for (const x of a.envios) {
        const y = en(e, x.a);
        const disputa = y.dueno !== null && cuantas(y.tropas) > 0;
        const oro = y.dueno === null ? (ciudadDe(x.a)?.valor ?? 0) : 0;
        if (disputa) y.disputa = { jugador: p, desde: a.desde, tropas: { ...x.tropas } };
        else {
          y.dueno = p;
          y.tropas = { ...x.tropas };
          j.oro += oro;
        }
        contar(c, {
          tipo: "EXPANSION",
          jugador: p,
          desde: a.desde,
          a: x.a,
          tropas: { ...x.tropas },
          disputa,
          oro,
        });
      }
      t.orden = false;
      t.maniobraGratis = tieneVentaja(e, p, "maniobra");
      break;
    }
    case "MANIOBRA": {
      exigir((t.orden && deTropas) || t.maniobraGratis, "WRONG_PHASE");
      const origen = casilla(e, a.desde);
      exigir(origen && origen.dueno === p, "NOT_OWNER");
      exigir(destinosManiobra(e, p, a.desde).includes(a.a), "NOT_CONNECTED");
      exigir(cabe(a.tropas, origen.tropas) && cuantas(a.tropas) >= 1, "INVALID_COUNT");
      exigir(cuantas(a.tropas) <= movibles(e, p, a.desde), "INSUFFICIENT_ARMIES");
      const destino = en(e, a.a);
      restar(origen.tropas, a.tropas);
      // Una tierra es de quien la ocupa: si se van todos, queda sin reclamar.
      if (cuantas(origen.tropas) === 0) vaciar(origen);
      sumar(destino.dueno === p ? destino.tropas : (destino.disputa?.tropas as Tropa), a.tropas);
      contar(c, { tipo: "MANIOBRA", jugador: p, desde: a.desde, a: a.a, tropas: { ...a.tropas } });
      if (t.maniobraGratis) t.maniobraGratis = false;
      else t.orden = false;
      break;
    }
    case "TRIBUTO": {
      exigir(t.orden && !deTropas, "WRONG_PHASE");
      const oro = valorTributo(e, p, a.ciudad);
      exigir(oro > 0, "INVALID_TERRITORY");
      const territorios = conectados(e, p, a.ciudad);
      const regalos: { territorio: TerritoryId; tropas: Tropa }[] = [];
      const dar = (ventaja: Ventaja, regalo: Tropa) => {
        const x = CIUDADES.find((y) => y.ventaja === ventaja)?.territorio as TerritoryId;
        if (!tieneVentaja(e, p, ventaja) || !territorios.includes(x)) return;
        for (const u of UNIDADES) regalo[u] = Math.min(regalo[u], cupo(e, p, u));
        if (cuantas(regalo) === 0) return;
        sumar(en(e, x).tropas, regalo);
        regalos.push({ territorio: x, tropas: regalo });
      };
      dar("arqueros", tropa({ arquero: 2 }));
      dar("caballeria", tropa({ caballeria: 1, lacayo: 1 }));
      dar("lacayos", tropa({ lacayo: 4 }));
      j.oro += oro;
      contar(c, { tipo: "TRIBUTO", jugador: p, ciudad: a.ciudad, territorios, oro, regalos });
      t.orden = false;
      break;
    }
    case "GASTAR":
      exigir(t.orden && !deTropas, "WRONG_PHASE");
      gastar(c, p, a);
      t.orden = false;
      break;
    case "FORTIFICAR": {
      exigir(t.extra && t.carta === "fortificar", "WRONG_PHASE");
      exigir(dondeFortificar(e, p).includes(a.territorio), "INVALID_TERRITORY");
      const x = en(e, a.territorio);
      const cuantos = Math.min(x.castillo ? 4 : 3, cupo(e, p, "lacayo"));
      x.tropas.lacayo += cuantos;
      contar(c, { tipo: "FORTIFICA", jugador: p, territorio: a.territorio, cuantos });
      t.extra = false;
      break;
    }
    case "ASALTO": {
      exigir(t.extra && t.carta === "asalto", "WRONG_PHASE");
      exigir(destinosAsalto(e, p, a.desde).includes(a.a), "INVALID_TERRITORY");
      const x = en(e, a.a);
      const dados = tirar(en(e, a.desde).tropas.asedio * 2, rng);
      const bajas = Math.min(aciertos(dados, 3), cuantas(x.tropas));
      x.tropas = quitarBajas(x.tropas, bajas);
      const vacio = cuantas(x.tropas) === 0;
      if (vacio) vaciar(x);
      contar(c, { tipo: "ASALTO", jugador: p, desde: a.desde, a: a.a, dados, bajas, vacio });
      t.extra = false;
      break;
    }
    default:
      throw new Rechazo("WRONG_PHASE");
  }
  comprobarTurno(c, p, rng);
}

function gastar(c: Contexto, p: PlayerId, a: Extract<JugadaReinos, { tipo: "GASTAR" }>): void {
  const { e } = c;
  const j = e.jugadores[p];
  exigir(j && (a.compras.length > 0 || a.corona));
  if (a.corona) exigir(puedeComprarCorona(e, p, j.oro));
  const sitios = dondeReclutar(e, p);
  const castillos = new Set(a.compras.filter((x) => x.que === "castillo").map((x) => x.territorio));
  let gasto = a.corona ? PRECIO_CORONA : 0;
  const nuevas = tropaVacia();
  for (const x of a.compras) {
    exigir(Number.isInteger(x.cantidad) && x.cantidad >= 1, "INVALID_COUNT");
    gasto += precioDe(e, p, x.que) * x.cantidad;
    if (x.que === "castillo") {
      const y = casilla(e, x.territorio);
      exigir(y && y.dueno === p && !y.disputa && !y.castillo, "INVALID_TERRITORY");
      exigir(x.cantidad === 1, "INVALID_COUNT");
    } else {
      exigir(sitios.includes(x.territorio) || castillos.has(x.territorio), "INVALID_TERRITORY");
      nuevas[x.que] += x.cantidad;
    }
  }
  exigir(a.compras.filter((x) => x.que === "castillo").length === castillos.size, "INVALID_COUNT");
  exigir(castillos.size <= e.castillosLibres, "INVALID_COUNT");
  exigir(gasto <= j.oro, "INSUFFICIENT_ARMIES");
  exigir(
    UNIDADES.every((u) => nuevas[u] <= cupo(e, p, u)),
    "INVALID_COUNT",
  );
  let deRegalo = tieneVentaja(e, p, "asedio") ? cupo(e, p, "lacayo") - nuevas.lacayo : 0;
  /** Lacayos que regala Constantinopla con cada arma de asedio. */
  const regalos: Compra[] = [];
  for (const x of a.compras) {
    const y = en(e, x.territorio);
    if (x.que === "castillo") {
      y.castillo = true;
      continue;
    }
    y.tropas[x.que] += x.cantidad;
    if (x.que === "asedio") {
      const n = Math.min(deRegalo, 4 * x.cantidad);
      y.tropas.lacayo += n;
      deRegalo -= n;
      if (n > 0) regalos.push({ que: "lacayo", territorio: x.territorio, cantidad: n });
    }
  }
  e.castillosLibres -= castillos.size;
  j.oro -= gasto;
  if (a.corona) {
    j.cartasCorona++;
    j.comproCorona = true;
    e.coronasLibres--;
  }
  contar(c, {
    tipo: "COMPRA",
    jugador: p,
    compras: [...a.compras.map((x) => ({ ...x })), ...regalos],
    corona: a.corona,
    gasto,
  });
}

function jugar(c: Contexto, p: PlayerId, a: JugadaReinos, rng: Rng): void {
  const { s, e } = c;
  const j = e.jugadores[p];
  exigir(j && !s.players[p]?.eliminated);
  exigir(actoresReinos(e).includes(p), "NOT_YOUR_TURN");
  switch (e.fase) {
    case "puja":
      exigir(a.tipo === "PUJAR", "WRONG_PHASE");
      exigir(Number.isInteger(a.oro) && a.oro >= 0 && a.oro <= j.oro, "INVALID_COUNT");
      j.puja = a.oro;
      j.listo = true;
      contar(c, { tipo: "LISTO", jugador: p });
      if (actoresReinos(e).length === 0) abrirPujas(c, rng);
      return;
    case "ciudades":
      exigir(a.tipo === "CIUDAD", "WRONG_PHASE");
      elegirCiudad(c, p, a, rng);
      return;
    case "cartas": {
      exigir(a.tipo === "CARTAS", "WRONG_PHASE");
      const mano = [...j.mano];
      for (const x of a.cartas) {
        const i = mano.indexOf(x);
        exigir(i >= 0);
        mano.splice(i, 1);
      }
      j.mano = mano;
      j.elegidas = [...a.cartas];
      j.listo = true;
      contar(c, { tipo: "LISTO", jugador: p });
      if (actoresReinos(e).length > 0) return;
      subastar(c);
      return;
    }
    case "mando":
      exigir(a.tipo === "PUJAR", "WRONG_PHASE");
      exigir(Number.isInteger(a.oro) && a.oro >= 0 && a.oro <= j.oro, "INVALID_COUNT");
      j.puja = a.oro;
      j.listo = true;
      contar(c, { tipo: "LISTO", jugador: p });
      if (actoresReinos(e).length === 0) adjudicarMando(c, rng);
      return;
    default:
      // Quien manda en los mercenarios juega el turno de ese ejército como si fuera suyo.
      ordenar(c, ejercitoEnTurno(e) as PlayerId, a, rng);
  }
}

/** Aplica una jugada del modo (la llama `applyAction` con la acción `REINOS`). */
export function aplicarReinos(
  state: GameState,
  p: PlayerId,
  jugada: JugadaReinos,
  rng: Rng,
  now: number,
): ApplyResult {
  if (!state.reinos || state.status !== "IN_TURN") return { ok: false, error: "WRONG_PHASE" };
  const s = structuredClone(state);
  const c: Contexto = { s, e: s.reinos as EstadoReinos, now, sucesos: [] };
  try {
    jugar(c, p, jugada, rng);
  } catch (x) {
    if (x instanceof Rechazo) return { ok: false, error: x.codigo };
    throw x;
  }
  c.e.espera = c.sucesos.reduce(
    (ms, x) => ms + (x.type === "REINOS" ? duracionSuceso(x.suceso) : 0),
    0,
  );
  if (s.turnDeadline !== null && s.turn !== state.turn) s.turnDeadline += c.e.espera;
  reflejar(s, c.e);
  return { ok: true, state: s, events: c.sucesos, privateEvents: [] };
}
