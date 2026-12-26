// Punto de entrada de @territorios/shared: motor de reglas, tipos del protocolo y mapas.

/** Versión del motor de reglas. */
export const VERSION_MOTOR = "0.1.0";

export type * from "./protocol/index";
export {
  MAX_CHAT,
  MAX_NOMBRE,
  MAX_PAYLOAD_BYTES,
  normalizarChat,
  normalizarNombre,
  validarMensaje,
} from "./protocol/index";
export { MAX_JUGADORES } from "./protocol/tipos";
export { createRng, restoreRng } from "./engine/rng";
export type * from "./maps/definicion";
export { getMap, neighbors } from "./maps/registro";
export { validateMap } from "./maps/validar";
export { applyAction } from "./engine/aplicar";
export { isValidSet, mustTrade, reinforcementsFor, tradeValue } from "./engine/refuerzo";
export { applyPreset, createGame, PRESETS, toPublicState, validateConfig } from "./engine/partida";
export {
  activePlayers,
  connectedOwned,
  controlsContinent,
  isAdjacent,
  mapOf,
  ownedBy,
  threat,
} from "./engine/consultas";
export { hqTarget, missionProgress } from "./engine/victoria";
export { attackOdds } from "./engine/probabilidades";
export {
  suggestAttackDice,
  suggestBonusTerritory,
  suggestConquestMove,
  suggestDraftTerritory,
  suggestFortifyCount,
  suggestHq,
  suggestReinforcements,
  suggestTrade,
} from "./engine/sugerencias";
export { validActions } from "./engine/acciones-validas";
export {
  PRODUCCION_FABRICA,
  aSalvoDeMisiles,
  actualizarEstado,
  blindado,
  costas,
  listosDe,
  objetivosBlindaje,
  objetivosBomba,
  porPuerto,
} from "./engine/dinamicas";
export {
  ESPERA_TRASLADO_MS,
  RITMO_NORMAL,
  duracionInicio,
  escenasDeInicio,
  esperaDeBot,
  recienEmpezada,
} from "./engine/presentacion";
export type { EscenaInicio } from "./engine/presentacion";
export { joinLobby, leaveLobby, setConnection, setSpectators } from "./engine/sala";
export type { ResultadoSala } from "./engine/sala";
export {
  absenceVoteResult,
  castAbsenceVote,
  clearAbsence,
  openAbsenceVote,
  substitutePlayer,
  votersFor,
} from "./engine/ausencias";
export { estadoDeMirada, snapshotPrivado } from "./engine/mirada";
export { colocacionOculta, colocacionPendiente, colocacionRetirable } from "./engine/preparacion";
export { applyTimeout } from "./engine/tiempo";
export { botAction, nextActors, playGame } from "./bots/bot";
export type { OpcionesBot, OpcionesPartida, ResultadoPartida } from "./bots/bot";
export {
  aplicarAlTablero,
  cuadrosDe,
  estadisticasDe,
  type Cuadro,
  type EstadisticasJugador,
  type Tablero,
} from "./engine/cronica";

// --- Modo Reinos (SPEC-REG-004) ---
export type * from "./reinos/tipos";
export type { Ciudad, Ventaja } from "./reinos/datos";
export {
  CIUDADES,
  ciudadDe,
  cuantas,
  esDeOro,
  esMercenario,
  MAPA_REINOS,
  PRECIO,
  PRECIO_CASTILLO,
  PRECIO_CORONA,
  reparto as repartoReinos,
  tropaVacia,
  UNIDADES,
} from "./reinos/datos";
export { consejoReinos } from "./reinos/bot";
export { reinosPara } from "./reinos/publico";
export { avanzarReinos, tropasEn } from "./reinos/repetir";
export { BATALLA_ENTRA_MS, BATALLA_SALE_MS, duracionSuceso, tiradaMs } from "./reinos/duracion";
export {
  ciudadesDe,
  ciudadesLibres,
  caminoManiobra,
  conectados,
  coronasDe,
  cupo,
  destinosAsalto,
  destinosExpansion,
  destinosManiobra,
  disponibles,
  dondeFortificar,
  dondeReclutar,
  ejercitoDe,
  ejercitoEnTurno,
  lacayosIniciales,
  movibles,
  precioDe,
  puedeComprarCorona,
  territoriosDe,
  valorTributo,
  vecinosIniciales,
} from "./reinos/consultas";
