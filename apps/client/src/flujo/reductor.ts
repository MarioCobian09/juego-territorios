// Reductor de la interfaz (SPEC-ARQ-005 §4, SPEC-UX-001 §4): convierte los eventos de la
// interfaz (toques y botones) en el nuevo EstadoUI y en las acciones del protocolo a enviar.
// Es puro (sin reloj ni azar) y no modifica sus argumentos. Nunca devuelve una acción que no
// esté permitida por `vista.acciones`: un evento que no corresponde al paso actual no hace nada.
import type { Action, TerritoryId } from "@territorios/shared";
import type { Vista } from "../sesion/tipos";
import { acotar, ejercitos, restarMapas } from "./numeros";
import {
  accionesDe,
  alinear,
  candidatosBono,
  colocadoEn,
  cantidadActual,
  dadosActuales,
  dadosMaximos,
  destinosAtaque,
  destinosMover,
  enFaseRefuerzo,
  limitesCantidad,
  objetivosColocar,
  objetivosNeutrales,
  origenesAtaque,
  origenesMover,
  pasoActual,
  porColocar,
} from "./paso";
import type { EstadoUI, EventoUI, Paso, ResultadoReductor } from "./tipos";

/** Selección de ataque y de mover tropas sin nada elegido (no toca lo pendiente de colocar). */
const SIN_SELECCION: Pick<
  EstadoUI,
  "seleccion" | "modo" | "origen" | "destino" | "cantidad" | "dados" | "parar"
> = {
  seleccion: null,
  modo: null,
  origen: null,
  destino: null,
  cantidad: null,
  dados: null,
  parar: null,
};

type Pendientes = Pick<EstadoUI, "pendientes" | "neutrales">;

/**
 * Lo pendiente como acciones: primero lo que se retira (UNPLACE), luego PLACE (una por territorio,
 * en el orden en que se tocaron) y PLACE_NEUTRAL (una por ejército).
 */
function colocaciones({ pendientes, neutrales }: Pendientes, vista: Vista): Action[] {
  const propios = new Set(objetivosColocar(vista));
  const grises = new Set(objetivosNeutrales(vista));
  const retiradas = [...Object.entries(pendientes), ...Object.entries(neutrales)]
    .filter(([, n]) => n < 0)
    .map(([territory, n]): Action => ({ type: "UNPLACE", territory, count: -n }));
  const puestas = Object.entries(pendientes)
    .filter(([t, n]) => n > 0 && propios.has(t))
    .map(([territory, count]): Action => ({ type: "PLACE", territory, count }));
  const puestasNeutrales = Object.entries(neutrales)
    .filter(([t, n]) => n > 0 && grises.has(t))
    .flatMap(([territory, n]) =>
      Array.from({ length: n }, (): Action => ({ type: "PLACE_NEUTRAL", territory })),
    );
  return [...retiradas, ...puestas, ...puestasNeutrales];
}

/**
 * Lo que se envía antes de confirmar. Por turnos, colocar el último ejército termina la colocación
 * en el motor: ese se guarda hasta «Finalizar», y así hasta entonces todo se puede corregir.
 */
function sinElUltimo(ui: EstadoUI, paso: Paso, vista: Vista): Pendientes {
  const { pendientes, neutrales } = ui;
  const completa = paso.tipo === "colocar-inicial" && paso.faltan <= 0 && paso.neutrales <= 0;
  if (!completa || vista.publico.config.initialPlacement === "simultaneous") {
    return { pendientes, neutrales };
  }
  const positivo = (r: Record<TerritoryId, number>) => Object.keys(r).find((t) => (r[t] ?? 0) > 0);
  const gris = positivo(neutrales);
  if (gris !== undefined) return { pendientes, neutrales: restarMapas(neutrales, { [gris]: 1 }) };
  const propio = positivo(pendientes);
  return propio === undefined
    ? { pendientes: {}, neutrales: {} }
    : { pendientes: restarMapas(pendientes, { [propio]: 1 }), neutrales };
}

/** Aplica un cambio a las colocaciones pendientes guardando el estado anterior para deshacer. */
function conPendientes(
  ui: EstadoUI,
  pendientes: Record<TerritoryId, number>,
  seleccion: TerritoryId | null,
  neutrales: Record<TerritoryId, number> = ui.neutrales,
): EstadoUI {
  const sinCeros = (r: Record<TerritoryId, number>) =>
    Object.fromEntries(Object.entries(r).filter(([, n]) => n !== 0));
  return {
    ...ui,
    pendientes: sinCeros(pendientes),
    neutrales: sinCeros(neutrales),
    historial: [...ui.historial, { pendientes: ui.pendientes, neutrales: ui.neutrales }],
    seleccion,
  };
}

/** Toque en un territorio dentro del flujo de ataque (`atacar`) o de mover tropas (`mover`). */
function tocarEnSecuencia(
  ui: EstadoUI,
  vista: Vista,
  paso: Paso,
  id: TerritoryId,
  tipo: "atacar" | "mover",
): EstadoUI {
  const origenes = tipo === "atacar" ? origenesAtaque(vista) : origenesMover(vista);
  const destinosDe = (o: TerritoryId) =>
    tipo === "atacar" ? destinosAtaque(vista, o) : destinosMover(vista, o);
  const origenActual =
    paso.tipo === "ataque-destino" ||
    paso.tipo === "ataque-opciones" ||
    paso.tipo === "mover-destino" ||
    paso.tipo === "mover-cantidad"
      ? paso.origen
      : null;
  // Tocar otra vez lo elegido lo deshace: el origen quita toda la elección; el destino, solo él.
  if (origenActual !== null && id === origenActual) {
    return { ...ui, origen: null, destino: null, cantidad: null, dados: null, parar: null };
  }
  if (origenActual !== null && id === ui.destino) {
    return { ...ui, destino: null, cantidad: null, dados: null, parar: null };
  }
  if (origenActual !== null && id !== origenActual && destinosDe(origenActual).includes(id)) {
    return { ...ui, destino: id, cantidad: null, dados: null, parar: null };
  }
  if (id !== origenActual && origenes.includes(id)) {
    return { ...ui, origen: id, destino: null, cantidad: null, dados: null, parar: null };
  }
  return ui;
}

function tocar(ui: EstadoUI, vista: Vista, paso: Paso, id: TerritoryId): ResultadoReductor {
  const mismo = { ui, enviar: [] };
  switch (paso.tipo) {
    case "reclamar":
      return accionesDe(vista, "CLAIM").some((a) => a.territory === id)
        ? { ui: { ...ui, seleccion: id }, enviar: [] }
        : mismo;
    case "elegir-cuartel":
      return accionesDe(vista, "CHOOSE_HQ").some((a) => a.territory === id)
        ? { ui: { ...ui, seleccion: id }, enviar: [] }
        : mismo;
    case "colocar-inicial":
      // Se puede tocar lo que toca colocar ahora, o lo ya colocado (para quitarlo).
      return (paso.faltan > 0 ? objetivosColocar(vista) : objetivosNeutrales(vista)).includes(id) ||
        colocadoEn(vista, ui, id) > 0
        ? { ui: { ...ui, seleccion: id }, enviar: [] }
        : mismo;
    case "refuerzo":
      return objetivosColocar(vista).includes(id)
        ? { ui: { ...ui, seleccion: id }, enviar: [] }
        : mismo;
    case "ataque-menu":
      // En la fase de ataque tocar uno de tus territorios ya es elegir desde dónde atacas.
      return origenesAtaque(vista).includes(id)
        ? {
            ui: {
              ...ui,
              modo: "atacar",
              origen: id,
              destino: null,
              cantidad: null,
              dados: null,
              parar: null,
            },
            enviar: [],
          }
        : mismo;
    case "ataque-origen":
    case "ataque-destino":
    case "ataque-opciones":
      return { ui: tocarEnSecuencia(ui, vista, paso, id, "atacar"), enviar: [] };
    case "mover-origen":
    case "mover-destino":
    case "mover-cantidad":
      return { ui: tocarEnSecuencia(ui, vista, paso, id, "mover"), enviar: [] };
    default:
      return mismo;
  }
}

/** Toque en el fondo: quita la selección más reciente. */
function quitarSeleccion(ui: EstadoUI, paso: Paso): EstadoUI {
  switch (paso.tipo) {
    case "reclamar":
    case "elegir-cuartel":
    case "colocar-inicial":
    case "refuerzo":
      return ui.seleccion === null ? ui : { ...ui, seleccion: null };
    case "ataque-opciones":
    case "mover-cantidad":
      return { ...ui, destino: null, cantidad: null, dados: null, parar: null };
    case "ataque-destino":
    case "mover-destino":
      return { ...ui, origen: null };
    default:
      return ui;
  }
}

function colocar(
  ui: EstadoUI,
  paso: Paso,
  evento: Extract<EventoUI, { tipo: "sumar" | "restar" | "todosAqui" }>,
  vista: Vista,
): EstadoUI {
  if (paso.tipo !== "refuerzo" && paso.tipo !== "colocar-inicial") return ui;
  const id = evento.id;
  if (paso.tipo === "colocar-inicial" && objetivosNeutrales(vista).includes(id)) {
    const hay = ui.neutrales[id] ?? 0;
    if (evento.tipo === "restar") {
      return colocadoEn(vista, ui, id) > 0
        ? conPendientes(ui, ui.pendientes, id, { ...ui.neutrales, [id]: hay - 1 })
        : ui;
    }
    if (paso.neutrales <= 0) return ui;
    if (paso.tipo === "colocar-inicial" && paso.faltan > 0) return ui; // primero los propios
    const mas = evento.tipo === "sumar" ? 1 : paso.neutrales;
    return conPendientes(ui, ui.pendientes, id, { ...ui.neutrales, [id]: hay + mas });
  }
  if (!objetivosColocar(vista).includes(id)) return ui;
  const actual = ui.pendientes[id] ?? 0;
  if (evento.tipo === "restar") {
    return colocadoEn(vista, ui, id) > 0
      ? conPendientes(ui, { ...ui.pendientes, [id]: actual - 1 }, id)
      : ui;
  }
  if (paso.faltan <= 0) return ui; // ya no quedan propios por colocar
  const suma = evento.tipo === "sumar" ? 1 : paso.faltan;
  // Puesto el último propio, lo que sigue son los neutrales: el territorio elegido se suelta.
  const tocanNeutrales =
    paso.tipo === "colocar-inicial" && suma === paso.faltan && paso.neutrales > 0;
  return conPendientes(ui, { ...ui.pendientes, [id]: actual + suma }, tocanNeutrales ? null : id);
}

function sugerir(ui: EstadoUI, paso: Paso, vista: Vista): EstadoUI {
  if (paso.tipo !== "refuerzo") return ui;
  const propuesta = vista.ayudas.refuerzos();
  if (!propuesta) return ui;
  const validos = new Set(objetivosColocar(vista));
  let restante = porColocar(vista);
  const nuevo: Record<TerritoryId, number> = {};
  for (const [t, n] of Object.entries(propuesta)) {
    if (!validos.has(t) || n <= 0 || restante <= 0) continue;
    const k = Math.min(Math.trunc(n), restante);
    nuevo[t] = k;
    restante -= k;
  }
  return Object.keys(nuevo).length === 0 ? ui : conPendientes(ui, nuevo, ui.seleccion);
}

function confirmar(ui: EstadoUI, paso: Paso, vista: Vista): ResultadoReductor {
  const nada = { ui, enviar: [] };
  const limpio: EstadoUI = {
    ...ui,
    ...SIN_SELECCION,
    pendientes: {},
    neutrales: {},
    historial: [],
  };
  switch (paso.tipo) {
    case "reclamar": {
      const t = ui.seleccion;
      if (t === null || !accionesDe(vista, "CLAIM").some((a) => a.territory === t)) return nada;
      return { ui: limpio, enviar: [{ type: "CLAIM", territory: t }] };
    }
    case "elegir-cuartel": {
      const t = ui.seleccion;
      if (t === null || !accionesDe(vista, "CHOOSE_HQ").some((a) => a.territory === t)) return nada;
      return { ui: limpio, enviar: [{ type: "CHOOSE_HQ", territory: t }] };
    }
    case "colocar-inicial": {
      if (paso.faltan > 0 || paso.neutrales > 0) return nada;
      const enviar = colocaciones(ui, vista);
      if (vista.publico.config.initialPlacement === "simultaneous") {
        // Sin colocaciones nuevas, CONFIRM_PLACEMENT solo vale si el motor ya lo ofrece.
        const ofrecida = accionesDe(vista, "CONFIRM_PLACEMENT").length > 0;
        if (enviar.length > 0 || ofrecida) enviar.push({ type: "CONFIRM_PLACEMENT" });
      }
      return enviar.length === 0 ? nada : { ui: limpio, enviar };
    }
    case "refuerzo": {
      if (paso.faltan > 0) return nada;
      const enviar = colocaciones(ui, vista);
      if (enFaseRefuerzo(vista)) enviar.push({ type: "END_PHASE" });
      return enviar.length === 0 ? nada : { ui: limpio, enviar };
    }
    default:
      return nada;
  }
}

/** ¿Se puede atacar de `origen` a `destino` con auto-ataque? */
function permiteAuto(vista: Vista, origen: TerritoryId, destino: TerritoryId): boolean {
  return accionesDe(vista, "AUTO_ATTACK").some((a) => a.from === origen && a.to === destino);
}

/** Cantidad pedida con los botones de mínimo, mitad y todos menos uno. */
function fijarCantidad(
  ui: EstadoUI,
  paso: Paso,
  vista: Vista,
  como: (min: number, max: number) => number,
): EstadoUI {
  const lim = limitesCantidad(paso, vista);
  if (!lim) return ui;
  return { ...ui, cantidad: acotar(como(lim.min, lim.max), lim.min, lim.max) };
}

function terminarTurno(ui: EstadoUI, paso: Paso, vista: Vista): ResultadoReductor {
  // Desde cualquier paso de ataque o de mover (el botón de fase de arriba siempre está activo).
  if (!paso.tipo.startsWith("ataque-") && !paso.tipo.startsWith("mover-"))
    return { ui, enviar: [] };
  if (accionesDe(vista, "END_PHASE").length === 0) return { ui, enviar: [] };
  // En ATTACK, END_PHASE pasa a FORTIFY y el siguiente termina el turno.
  const enviar: Action[] =
    vista.publico.phase === "ATTACK"
      ? [{ type: "END_PHASE" }, { type: "END_PHASE" }]
      : [{ type: "END_PHASE" }];
  return { ui: { ...ui, ...SIN_SELECCION }, enviar };
}

/**
 * Procesa un evento de la interfaz. Devuelve el nuevo EstadoUI y las acciones a enviar (en
 * orden). Un evento que no corresponde al paso actual no cambia nada ni envía nada.
 */
export function reducirUI(uiRecibido: EstadoUI, evento: EventoUI, vista: Vista): ResultadoReductor {
  const ui = alinear(uiRecibido, vista);
  const paso = pasoActual(vista, ui);
  const nada: ResultadoReductor = { ui, enviar: [] };
  const soloUI = (nuevo: EstadoUI): ResultadoReductor => ({ ui: nuevo, enviar: [] });

  switch (evento.tipo) {
    case "tocarTerritorio":
      return evento.id === null
        ? soloUI(quitarSeleccion(ui, paso))
        : tocar(ui, vista, paso, evento.id);
    case "sumar":
    case "restar":
    case "todosAqui":
      return soloUI(colocar(ui, paso, evento, vista));
    case "deshacer": {
      if (paso.tipo !== "refuerzo" && paso.tipo !== "colocar-inicial") return nada;
      const anterior = ui.historial[ui.historial.length - 1];
      if (anterior === undefined) return nada;
      return soloUI({
        ...ui,
        pendientes: anterior.pendientes,
        neutrales: anterior.neutrales,
        historial: ui.historial.slice(0, -1),
      });
    }
    case "sugerir":
      return soloUI(sugerir(ui, paso, vista));
    case "autoNeutrales": {
      if (paso.tipo !== "colocar-inicial" || paso.neutrales <= 0) return nada;
      const objetivos = objetivosNeutrales(vista);
      if (objetivos.length === 0) return nada;
      const neutrales = { ...ui.neutrales };
      for (let i = 0; i < paso.neutrales; i++) {
        const t = objetivos[Math.floor(Math.random() * objetivos.length)] as TerritoryId;
        neutrales[t] = (neutrales[t] ?? 0) + 1;
      }
      return soloUI(conPendientes(ui, ui.pendientes, null, neutrales));
    }
    case "confirmar":
      return confirmar(ui, paso, vista);
    case "volcar": {
      if (paso.tipo !== "colocar-inicial" || ui.enviado !== undefined) return nada;
      const lote = sinElUltimo(ui, paso, vista);
      const enviar = colocaciones(lote, vista);
      if (enviar.length === 0) return nada;
      // Lo enviado se sigue viendo hasta que el servidor lo aplique (ver `alinear`).
      const enviado = {
        base: vista.colocacion?.retirables ?? {},
        cambios: { ...lote.pendientes, ...lote.neutrales },
        en: Date.now(),
      };
      return { ui: { ...ui, enviado }, enviar };
    }

    case "empezarTurno":
      return paso.tipo === "inicio-turno" ? soloUI({ ...ui, inicioVisto: true }) : nada;
    case "ahoraNo":
      return paso.tipo === "canje" && !paso.obligatorio
        ? soloUI({ ...ui, canjeDescartado: true })
        : nada;
    case "abrirCanje":
      return paso.tipo === "refuerzo" && accionesDe(vista, "TRADE_CARDS").length > 0
        ? soloUI({ ...ui, canjeDescartado: false })
        : nada;
    case "canjear": {
      if (paso.tipo !== "canje") return nada;
      const pedidas = [...evento.cartas].sort().join("|");
      const valido = accionesDe(vista, "TRADE_CARDS").some(
        (a) => [...a.cardIds].sort().join("|") === pedidas,
      );
      if (!valido) return nada;
      // El bono de +2 solo vale en un territorio propio que aparezca en las cartas canjeadas.
      const bono = evento.territorioBono;
      const candidatos = candidatosBono(vista, evento.cartas);
      // Sin bono pedido (o inválido): el sugerido por la ayuda si es para este mismo grupo.
      const sugerido = vista.ayudas.canje();
      const mismoGrupo = sugerido !== null && [...sugerido.cartas].sort().join("|") === pedidas;
      const porDefecto = mismoGrupo ? sugerido.territorioBono : undefined;
      const elegido = bono !== undefined && candidatos.includes(bono) ? bono : porDefecto;
      const accion: Action =
        elegido !== undefined
          ? { type: "TRADE_CARDS", cardIds: evento.cartas, bonusTerritory: elegido }
          : { type: "TRADE_CARDS", cardIds: evento.cartas };
      return { ui, enviar: [accion] };
    }

    case "elegirAtacar":
      return paso.tipo === "ataque-menu" && paso.puedeAtacar
        ? soloUI({ ...ui, ...SIN_SELECCION, modo: "atacar" })
        : nada;
    case "elegirMoverTropas":
      // Desde el menú o a mitad de un ataque (el botón de fase de arriba): se deja la selección.
      return (paso.tipo.startsWith("ataque-") || paso.tipo === "mover-pregunta") &&
        origenesMover(vista).length > 0
        ? soloUI({ ...ui, ...SIN_SELECCION, modo: "mover" })
        : nada;
    case "terminarTurno":
      return terminarTurno(ui, paso, vista);
    case "cancelar":
      return soloUI({ ...ui, ...SIN_SELECCION });

    case "elegirDados": {
      if (paso.tipo !== "ataque-opciones") return nada;
      const max = dadosMaximos(vista, paso.origen, paso.destino);
      return evento.dados >= 1 && evento.dados <= max
        ? soloUI({ ...ui, dados: evento.dados })
        : nada;
    }
    case "tirarUnaVez": {
      if (paso.tipo !== "ataque-opciones") return nada;
      const dice = dadosActuales(paso, ui, vista);
      if (dice === null) return nada;
      return { ui, enviar: [{ type: "ATTACK", from: paso.origen, to: paso.destino, dice }] };
    }
    case "hastaGanar":
    case "hastaQuedarme": {
      if (paso.tipo !== "ataque-opciones" || !permiteAuto(vista, paso.origen, paso.destino)) {
        return nada;
      }
      // «Hasta quedarme con n» con n >= ejércitos del origen no tiene sentido: no se ataca por debajo de lo elegido.
      if (evento.tipo === "hastaQuedarme" && ejercitos(vista, paso.origen) <= evento.n) return nada;
      const stopAt =
        evento.tipo === "hastaGanar" ? 1 : acotar(evento.n, 1, ejercitos(vista, paso.origen) - 1);
      return { ui, enviar: [{ type: "AUTO_ATTACK", from: paso.origen, to: paso.destino, stopAt }] };
    }

    case "elegirCantidad":
      if (paso.tipo === "ataque-opciones") {
        return soloUI({
          ...ui,
          parar: acotar(evento.n, 1, Math.max(1, ejercitos(vista, paso.origen) - 1)),
        });
      }
      return soloUI(fijarCantidad(ui, paso, vista, () => evento.n));
    case "moverMinimo":
      return soloUI(fijarCantidad(ui, paso, vista, (min) => Math.max(1, min)));
    case "moverMitad":
      return soloUI(fijarCantidad(ui, paso, vista, (_min, max) => Math.ceil(max / 2)));
    case "moverTodosMenosUno":
      return soloUI(fijarCantidad(ui, paso, vista, (_min, max) => max));
    case "confirmarMover": {
      if (paso.tipo === "conquista") {
        const count = cantidadActual(paso, ui, vista);
        if (count === null) return nada;
        return {
          ui: { ...ui, ...SIN_SELECCION },
          enviar: [{ type: "MOVE_AFTER_CONQUEST", count }],
        };
      }
      if (paso.tipo === "mover-cantidad") {
        const count = cantidadActual(paso, ui, vista);
        if (count === null) return nada;
        // Sin cambios no se gasta el movimiento del turno: se vuelve a elegir.
        if (count === 0) return soloUI({ ...ui, ...SIN_SELECCION, modo: "mover" });
        const [from, to] = count > 0 ? [paso.origen, paso.destino] : [paso.destino, paso.origen];
        const existe = accionesDe(vista, "FORTIFY").some((a) => a.from === from && a.to === to);
        if (!existe) return nada;
        return {
          ui: { ...ui, ...SIN_SELECCION },
          enviar: [{ type: "FORTIFY", from, to, count: Math.abs(count) }],
        };
      }
      return nada;
    }

    case "defender":
      return paso.tipo === "defensa" &&
        accionesDe(vista, "DEFEND").some((a) => a.dice === evento.dados)
        ? { ui, enviar: [{ type: "DEFEND", dice: evento.dados }] }
        : nada;
  }
}
