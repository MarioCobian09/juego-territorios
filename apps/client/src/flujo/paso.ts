// Qué toca hacer ahora (SPEC-ARQ-005 §4, SPEC-UX-001 §4): `pasoActual` y las consultas sobre
// la Vista que comparten el paso, el reductor y los resaltados. Todo es puro: solo lee la
// Vista (sus `acciones` ya traen lo que el motor acepta) y el EstadoUI.
import type { Action, CardId, Phase, TerritoryId } from "@territorios/shared";
import type { Vista } from "../sesion/tipos";
import { acotar, ejercitos, filtrar, restarMapas } from "./numeros";
import { crearEstadoUI, type EstadoUI, type Paso } from "./tipos";

type De<T extends Action["type"]> = Extract<Action, { type: T }>;

/** Acciones válidas de un tipo. */
export function accionesDe<T extends Action["type"]>(vista: Vista, tipo: T): De<T>[] {
  return vista.acciones.filter((a): a is De<T> => a.type === tipo);
}

const unicos = <T>(xs: T[]): T[] => [...new Set(xs)];

// --- Contexto del EstadoUI ---

/** Identifica a quién, en qué estado y en qué turno pertenece un EstadoUI. */
export function contextoDe(vista: Vista): string {
  return `${vista.yo}|${vista.publico.status}|${vista.publico.turn}`;
}

/** El EstadoUI si pertenece a este contexto; si no, uno limpio (lo pendiente de otro turno no vale). */
export function alinear(ui: EstadoUI, vista: Vista): EstadoUI {
  const contexto = contextoDe(vista);
  if (ui.contexto !== contexto) return crearEstadoUI(contexto);
  return ui.enviado === undefined ? ui : descontarEnviado(ui, ui.enviado, vista);
}

const ESPERA_ENVIO_MS = 6000;

/**
 * Lo enviado deja de contar como pendiente a medida que el servidor lo aplica: el número del mapa no
 * salta ni se suma dos veces. Lo que no se envió y «Deshacer» se conservan (relativos a lo aplicado).
 */
function descontarEnviado(
  ui: EstadoUI,
  enviado: NonNullable<EstadoUI["enviado"]>,
  vista: Vista,
): EstadoUI {
  const ahora = vista.colocacion?.retirables ?? {};
  const aplicado = restarMapas(ahora, enviado.base);
  const falta = restarMapas(enviado.cambios, aplicado);
  // Ya no le toca colocar (terminó su turno) o el servidor no respondió: se olvida lo enviado.
  const caducado = Date.now() - enviado.en > ESPERA_ENVIO_MS;
  const olvidar = vista.acciones.length === 0 || caducado;
  if (!olvidar && Object.keys(aplicado).length === 0) return ui;
  const quitar = olvidar ? enviado.cambios : aplicado;
  const esNeutral = (t: TerritoryId) => vista.publico.territories[t]?.owner === "neutral";
  const propios = filtrar(quitar, (t) => !esNeutral(t));
  const neutrales = filtrar(quitar, esNeutral);
  const resto: EstadoUI = { ...ui };
  delete resto.enviado;
  return {
    ...resto,
    pendientes: restarMapas(ui.pendientes, propios),
    neutrales: restarMapas(ui.neutrales, neutrales),
    historial: olvidar
      ? []
      : ui.historial.map((h) => ({
          pendientes: restarMapas(h.pendientes, propios),
          neutrales: restarMapas(h.neutrales, neutrales),
        })),
    ...(!olvidar && Object.keys(falta).length > 0
      ? { enviado: { base: ahora, cambios: falta, en: enviado.en } }
      : {}),
  };
}

/** Lo ya colocado en un territorio y que se puede retirar: lo del motor más lo pendiente aquí. */
export function colocadoEn(vista: Vista, ui: EstadoUI, id: TerritoryId): number {
  return (
    (vista.colocacion?.retirables?.[id] ?? 0) + (ui.pendientes[id] ?? 0) + (ui.neutrales[id] ?? 0)
  );
}

// --- Consultas sobre las acciones válidas ---

/** Ejércitos que aún se pueden colocar (el mayor `count` de PLACE; el motor lista 1 y el máximo). */
export function porColocar(vista: Vista): number {
  if (vista.colocacion) return vista.colocacion.propios;
  return accionesDe(vista, "PLACE").reduce((m, a) => Math.max(m, a.count), 0);
}

/** Territorios con ejércitos ya enviados que se pueden retirar, según su dueño. */
function retirablesDe(vista: Vista, vale: (dueno: string | null) => boolean): TerritoryId[] {
  return Object.keys(vista.colocacion?.retirables ?? {}).filter((t) =>
    vale(vista.publico.territories[t]?.owner ?? null),
  );
}

/** Territorios propios donde se puede colocar (o retirar lo ya colocado). */
export function objetivosColocar(vista: Vista): TerritoryId[] {
  return unicos([
    ...accionesDe(vista, "PLACE").map((a) => a.territory),
    ...retirablesDe(vista, (dueno) => dueno === vista.yo),
  ]);
}

/** Territorios neutrales donde se puede colocar (partidas de 2 jugadores). */
export function objetivosNeutrales(vista: Vista): TerritoryId[] {
  return unicos([
    ...accionesDe(vista, "PLACE_NEUTRAL").map((a) => a.territory),
    ...retirablesDe(vista, (dueno) => dueno === "neutral"),
  ]);
}

/** Territorios desde los que se puede atacar. */
export function origenesAtaque(vista: Vista): TerritoryId[] {
  return unicos(accionesDe(vista, "ATTACK").map((a) => a.from));
}

/** Territorios que se pueden atacar desde `origen`. */
export function destinosAtaque(vista: Vista, origen: TerritoryId): TerritoryId[] {
  return unicos(
    accionesDe(vista, "ATTACK")
      .filter((a) => a.from === origen)
      .map((a) => a.to),
  );
}

/** Máximo de dados con los que se puede atacar de `origen` a `destino` (0 si no se puede). */
export function dadosMaximos(vista: Vista, origen: TerritoryId, destino: TerritoryId): number {
  return accionesDe(vista, "ATTACK")
    .filter((a) => a.from === origen && a.to === destino)
    .reduce((m, a) => Math.max(m, a.dice), 0);
}

/** Territorios desde los que se pueden mover tropas. */
export function origenesMover(vista: Vista): TerritoryId[] {
  return unicos(accionesDe(vista, "FORTIFY").map((a) => a.from));
}

/** Territorios a los que se pueden mover tropas desde `origen`. */
export function destinosMover(vista: Vista, origen: TerritoryId): TerritoryId[] {
  return unicos(
    accionesDe(vista, "FORTIFY")
      .filter((a) => a.from === origen)
      .map((a) => a.to),
  );
}

/** ¿Hay un canje obligatorio? (el motor solo deja canjear: nada de colocar ni terminar la fase) */
export function exigeCanje(vista: Vista): boolean {
  return (
    accionesDe(vista, "TRADE_CARDS").length > 0 &&
    accionesDe(vista, "END_PHASE").length === 0 &&
    accionesDe(vista, "PLACE").length === 0
  );
}

/** Total de ejércitos propios colocados en el EstadoUI y aún sin confirmar. */
export function totalPendiente(ui: EstadoUI): number {
  return Object.values(ui.pendientes).reduce((s, n) => s + n, 0);
}

/** Total de ejércitos neutrales colocados en el EstadoUI y aún sin confirmar. */
export function totalNeutrales(ui: EstadoUI): number {
  return Object.values(ui.neutrales).reduce((s, n) => s + n, 0);
}

/** Neutrales que el motor aún pide colocar (la Vista; si no la trae, 1 si PLACE_NEUTRAL es válido). */
export function neutralesPorColocar(vista: Vista): number {
  return vista.colocacion?.neutrales ?? (accionesDe(vista, "PLACE_NEUTRAL").length > 0 ? 1 : 0);
}

/** ¿Estamos en la fase de refuerzo? Ahí confirmar la colocación también cierra la fase (END_PHASE). */
export function enFaseRefuerzo(vista: Vista): boolean {
  return vista.publico.phase === "REINFORCE";
}

/** Territorios que pueden llevar el bono de +2 al canjear estas cartas: propios y que aparecen en ellas. */
export function candidatosBono(vista: Vista, cartas: readonly CardId[]): TerritoryId[] {
  return vista.mano
    .filter((c) => cartas.includes(c.id) && c.territory !== null)
    .map((c) => c.territory as TerritoryId)
    .filter((t) => vista.publico.territories[t]?.owner === vista.yo);
}

// --- El paso ---

/** Qué toca hacer ahora, según la Vista (acciones válidas) y lo que la interfaz recuerda. */
export function pasoActual(vista: Vista, uiRecibido: EstadoUI): Paso {
  const ui = alinear(uiRecibido, vista);
  const { status, phase } = vista.publico;
  if (status === "GAME_OVER") return { tipo: "fin" };
  if (vista.acciones.length === 0) return { tipo: "espera" };

  if (status === "SETUP_CLAIM") {
    return accionesDe(vista, "CLAIM").length > 0 ? { tipo: "reclamar" } : { tipo: "espera" };
  }
  if (status === "SETUP_HQ") {
    return accionesDe(vista, "CHOOSE_HQ").length > 0
      ? { tipo: "elegir-cuartel" }
      : { tipo: "espera" };
  }
  if (status === "SETUP_PLACE") {
    return {
      tipo: "colocar-inicial",
      faltan: Math.max(0, porColocar(vista) - totalPendiente(ui)),
      neutrales: Math.max(0, neutralesPorColocar(vista) - totalNeutrales(ui)),
    };
  }
  if (status !== "IN_TURN") return { tipo: "espera" };

  if (accionesDe(vista, "DEFEND").length > 0) return { tipo: "defensa" };
  if (accionesDe(vista, "MOVE_AFTER_CONQUEST").length > 0) {
    const r = vista.ayudas.minimoConquista();
    const p = vista.publico.pendingConquestMove;
    return {
      tipo: "conquista",
      minimo: r?.minimo ?? p?.min ?? 1,
      maximo: r?.maximo ?? p?.max ?? 1,
    };
  }
  if (exigeCanje(vista)) return { tipo: "canje", obligatorio: true };

  const faltan = Math.max(0, porColocar(vista) - totalPendiente(ui));
  if (phase === "REINFORCE") {
    const desglose = vista.ayudas.desgloseRefuerzos();
    if (!ui.inicioVisto && desglose) return { tipo: "inicio-turno", refuerzos: desglose };
    if (accionesDe(vista, "TRADE_CARDS").length > 0 && !ui.canjeDescartado) {
      return { tipo: "canje", obligatorio: false };
    }
    return { tipo: "refuerzo", faltan };
  }
  // Ejércitos por colocar fuera del refuerzo (los del canje obligatorio tras una eliminación).
  if (accionesDe(vista, "PLACE").length > 0) return { tipo: "refuerzo", faltan };

  const origenesA = origenesAtaque(vista);
  const origenesM = origenesMover(vista);

  if (ui.modo === "mover" && origenesM.length > 0) {
    if (ui.origen !== null && origenesM.includes(ui.origen)) {
      const destinos = destinosMover(vista, ui.origen);
      if (ui.destino !== null && destinos.includes(ui.destino)) {
        return { tipo: "mover-cantidad", origen: ui.origen, destino: ui.destino };
      }
      return { tipo: "mover-destino", origen: ui.origen };
    }
    return { tipo: "mover-origen" };
  }
  if (phase === "FORTIFY") return { tipo: "mover-pregunta", puedeMover: origenesM.length > 0 };

  if (ui.modo === "atacar" && origenesA.length > 0) {
    if (ui.origen !== null && origenesA.includes(ui.origen)) {
      const destinos = destinosAtaque(vista, ui.origen);
      if (ui.destino !== null && destinos.includes(ui.destino)) {
        return { tipo: "ataque-opciones", origen: ui.origen, destino: ui.destino };
      }
      return { tipo: "ataque-destino", origen: ui.origen };
    }
    return { tipo: "ataque-origen" };
  }
  return {
    tipo: "ataque-menu",
    puedeAtacar: origenesA.length > 0,
    puedeMover: origenesM.length > 0,
  };
}

// --- Valores en edición ---

/** Rango válido de la cantidad en edición (conquista o mover tropas); null en otros pasos. */
export function limitesCantidad(paso: Paso, vista: Vista): { min: number; max: number } | null {
  if (paso.tipo === "conquista") return { min: paso.minimo, max: paso.maximo };
  if (paso.tipo === "mover-cantidad") {
    // Se reparte entre los dos: 0 es no mover nada y en negativo van del destino al origen.
    const vuelta = destinosMover(vista, paso.destino).includes(paso.origen);
    return {
      min: vuelta ? 1 - ejercitos(vista, paso.destino) : 0,
      max: Math.max(1, ejercitos(vista, paso.origen) - 1),
    };
  }
  return null;
}

/** Cantidad a mover mostrada y enviada: la elegida (acotada) o la sugerida. */
export function cantidadActual(paso: Paso, ui: EstadoUI, vista: Vista): number | null {
  const lim = limitesCantidad(paso, vista);
  if (!lim) return null;
  const u = alinear(ui, vista);
  const sugerida =
    paso.tipo === "mover-cantidad"
      ? (vista.ayudas.moverTropas(paso.origen) ?? lim.min)
      : // Tras conquistar, por defecto pasan todos menos 1 (se reparte después con − / +).
        lim.max;
  return acotar(u.cantidad ?? sugerida, lim.min, lim.max);
}

/** Dados con los que se ataca: los elegidos (acotados a lo permitido) o los sugeridos. */
export function dadosActuales(paso: Paso, ui: EstadoUI, vista: Vista): 1 | 2 | 3 | null {
  if (paso.tipo !== "ataque-opciones") return null;
  const max = dadosMaximos(vista, paso.origen, paso.destino);
  if (max < 1) return null;
  const u = alinear(ui, vista);
  const sugeridos = vista.ayudas.dados(paso.origen) ?? max;
  return acotar(u.dados ?? sugeridos, 1, max) as 1 | 2 | 3;
}

/** «Hasta quedarme con n»: el elegido (entre 1 y lo que queda en el origen menos 1) o el predeterminado. */
export function pararActual(paso: Paso, ui: EstadoUI, vista: Vista): number | null {
  if (paso.tipo !== "ataque-opciones") return null;
  const max = Math.max(1, ejercitos(vista, paso.origen) - 1);
  const u = alinear(ui, vista);
  return acotar(u.parar ?? 3, 1, max);
}

// --- Barra de fase (SPEC-UX-001 §3 y CA-5) ---

export interface EtapaBarra {
  actual: string;
  siguiente: string;
}

/**
 * Etapa de la barra de fase para un paso: dónde estás y cuál viene después. Mientras juega otro
 * (`espera`), con `fase` (la del turno en curso, `null` en la preparación) muestra su fase real.
 */
export function etapaDePaso(paso: Paso, fase?: Phase | null): EtapaBarra {
  switch (paso.tipo) {
    case "reclamar":
    case "colocar-inicial":
    case "elegir-cuartel":
      return { actual: "Preparación", siguiente: "Primer turno" };
    case "inicio-turno":
    case "canje":
    case "refuerzo":
      return { actual: "Refuerzo", siguiente: "Ataque" };
    case "ataque-menu":
    case "ataque-origen":
    case "ataque-destino":
    case "ataque-opciones":
    case "defensa":
    case "conquista":
      return { actual: "Ataque", siguiente: "Mover tropas" };
    case "mover-pregunta":
    case "mover-origen":
    case "mover-destino":
    case "mover-cantidad":
      return { actual: "Mover tropas", siguiente: "Fin del turno" };
    case "espera":
      switch (fase) {
        case null:
          return { actual: "Preparación", siguiente: "Primer turno" };
        case "REINFORCE":
          return { actual: "Refuerzo", siguiente: "Ataque" };
        case "ATTACK":
          return { actual: "Ataque", siguiente: "Mover tropas" };
        case "FORTIFY":
          return { actual: "Mover tropas", siguiente: "Fin del turno" };
        default:
          return { actual: "Turno de otro jugador", siguiente: "Tu turno" };
      }
    case "fin":
      return { actual: "Fin de la partida", siguiente: "Resultados" };
  }
}
