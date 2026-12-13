// Tipos del flujo del turno (SPEC-ARQ-005 §4). Solo tipos: el flujo no importa valores del motor.
import type { Action, CardId, TerritoryId } from "@territorios/shared";
import type { Ayudas } from "../sesion/tipos";

/** Desglose de los refuerzos del turno (lo que muestra «Tu turno… recibes 7 ejércitos»). */
export type ReforzosDesglose = NonNullable<ReturnType<Ayudas["desgloseRefuerzos"]>>;

/**
 * Qué toca hacer ahora. Respecto a SPEC-ARQ-005 §4 se añaden: `espera` (el jugador no tiene
 * nada que hacer: turno de otro, o ya confirmó la colocación simultánea), `neutrales`
 * (cuántos faltan) en `colocar-inicial` (partidas de 2 jugadores), y `puedeAtacar` / `puedeMover` para que el panel
 * diga que no hay ataques o movimientos posibles.
 */
export type Paso =
  | { tipo: "reclamar" }
  | { tipo: "colocar-inicial"; faltan: number; neutrales: number }
  | { tipo: "elegir-cuartel" }
  | { tipo: "inicio-turno"; refuerzos: ReforzosDesglose }
  | { tipo: "canje"; obligatorio: boolean }
  | { tipo: "refuerzo"; faltan: number }
  | { tipo: "ataque-menu"; puedeAtacar: boolean; puedeMover: boolean }
  | { tipo: "ataque-origen" }
  | { tipo: "ataque-destino"; origen: TerritoryId }
  | { tipo: "ataque-opciones"; origen: TerritoryId; destino: TerritoryId }
  | { tipo: "defensa" }
  | { tipo: "conquista"; minimo: number; maximo: number }
  | { tipo: "mover-pregunta"; puedeMover: boolean }
  | { tipo: "mover-origen" }
  | { tipo: "mover-destino"; origen: TerritoryId }
  | { tipo: "mover-cantidad"; origen: TerritoryId; destino: TerritoryId }
  | { tipo: "espera" }
  | { tipo: "fin" };

/**
 * Lo que la interfaz recuerda y aún no se envía. Es un objeto simple (JSON) que `reducirUI`
 * nunca modifica. Se reinicia solo cuando cambia el contexto (jugador, fase de la partida o
 * turno); la interfaz guarda uno por jugador.
 */
export interface EstadoUI {
  /** Contexto al que pertenece (`jugador|estado|turno`); si no coincide con la vista, se ignora. */
  contexto: string;
  /** Territorio tocado: de refuerzo, de colocación, a reclamar o cuartel elegido. */
  seleccion: TerritoryId | null;
  /** Colocaciones sin enviar (territorio → ejércitos); negativo: retirar de lo ya enviado. */
  pendientes: Record<TerritoryId, number>;
  /** Colocaciones neutrales sin confirmar (partidas de 2 jugadores). */
  neutrales: Record<TerritoryId, number>;
  /** Estados anteriores de `pendientes` y `neutrales`, para «Deshacer». */
  historial: { pendientes: Record<TerritoryId, number>; neutrales: Record<TerritoryId, number> }[];
  /** Ya se pulsó «Empezar» en el panel de inicio de turno. */
  inicioVisto: boolean;
  /** Se pulsó «Ahora no» en el canje opcional de este turno. */
  canjeDescartado: boolean;
  /** Submenú elegido en el panel «¿Qué quieres hacer?». */
  modo: "atacar" | "mover" | null;
  origen: TerritoryId | null;
  destino: TerritoryId | null;
  /** Cantidad en edición (conquista o mover tropas); null = la sugerida. */
  cantidad: number | null;
  /** Dados elegidos para atacar; null = los sugeridos. */
  dados: 1 | 2 | 3 | null;
  /** «Hasta quedarme con n»; null = el valor por defecto. */
  parar: number | null;
  /**
   * En línea: lo colocado (o retirado, en negativo) que ya se envió y el servidor aún no aplicó. Se
   * sigue mostrando, así el número cambia al instante, y se descuenta según va llegando (`alinear`).
   */
  enviado?: {
    /** Lo que el motor tenía colocado de este jugador al enviar. */
    base: Record<TerritoryId, number>;
    /** Lo enviado, por territorio. */
    cambios: Record<TerritoryId, number>;
    /** Cuándo se envió (ms): si el servidor no responde en unos segundos se olvida lo mostrado. */
    en: number;
  };
}

export type EventoUI =
  | { tipo: "tocarTerritorio"; id: TerritoryId | null }
  | { tipo: "sumar"; id: TerritoryId }
  | { tipo: "restar"; id: TerritoryId }
  | { tipo: "todosAqui"; id: TerritoryId }
  | { tipo: "deshacer" }
  | { tipo: "sugerir" }
  /** Reparte al azar los ejércitos neutrales que falten (partidas con bots). */
  | { tipo: "autoNeutrales" }
  | { tipo: "confirmar" }
  /** En línea: envía ya lo colocado de la colocación inicial, aunque la ronda no esté completa. */
  | { tipo: "volcar" }
  | { tipo: "empezarTurno" }
  | { tipo: "elegirAtacar" }
  | { tipo: "elegirMoverTropas" }
  | { tipo: "terminarTurno" }
  | { tipo: "elegirDados"; dados: 1 | 2 | 3 }
  | { tipo: "tirarUnaVez" }
  | { tipo: "hastaGanar" }
  | { tipo: "hastaQuedarme"; n: number }
  | { tipo: "cancelar" }
  /** Conquista y mover tropas: cantidad a mover. En `ataque-opciones`: el `n` de «hasta quedarme». */
  | { tipo: "elegirCantidad"; n: number }
  | { tipo: "moverMinimo" }
  | { tipo: "moverMitad" }
  | { tipo: "moverTodosMenosUno" }
  | { tipo: "confirmarMover" }
  | { tipo: "canjear"; cartas: [CardId, CardId, CardId]; territorioBono?: TerritoryId }
  | { tipo: "ahoraNo" }
  /** Vuelve a abrir el canje opcional (tras «Ahora no»). */
  | { tipo: "abrirCanje" }
  | { tipo: "defender"; dados: 1 | 2 };

export interface ResultadoReductor {
  ui: EstadoUI;
  /** Acciones a enviar, en orden. Vacío si el evento no hace nada. */
  enviar: Action[];
}

/** Resaltado de un territorio en el mapa. `seleccionado` lo añade la pantalla (origen o territorio tocado). */
export type Resaltado = "elegible" | "destino" | "seleccionado" | "atenuado";

/** Estado de la interfaz sin nada pendiente, para el contexto dado. */
export function crearEstadoUI(contexto = ""): EstadoUI {
  return {
    contexto,
    seleccion: null,
    pendientes: {},
    neutrales: {},
    historial: [],
    inicioVisto: false,
    canjeDescartado: false,
    modo: null,
    origen: null,
    destino: null,
    cantidad: null,
    dados: null,
    parar: null,
  };
}
