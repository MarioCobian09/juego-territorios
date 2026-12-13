// Jugadores que se desconectan con la partida en curso (ADR-0031): los demás votan si un bot juega
// por ellos o si se saltan sus turnos. Funciones puras; las usa el servidor (los plazos son suyos).
import type { ErrorCode, GameState, PlayerId, Substitute } from "../protocol/tipos";

/** Quién puede votar sobre `ausente`: humanos conectados que siguen jugando (o, si no hay, eliminados). */
export function votersFor(state: Pick<GameState, "players">, ausente: PlayerId): PlayerId[] {
  const conectados = Object.entries(state.players)
    .filter(([id, p]) => id !== ausente && !p.isBot && p.connection === "connected")
    .map(([id, p]) => ({ id, eliminado: p.eliminated }));
  const vivos = conectados.filter((p) => !p.eliminado);
  return (vivos.length > 0 ? vivos : conectados).map((p) => p.id);
}

function sinVotacion(state: GameState, ausente: PlayerId): GameState {
  if (!state.absences || !Object.hasOwn(state.absences, ausente)) return state;
  const absences = { ...state.absences };
  delete absences[ausente];
  return { ...state, absences };
}

export function openAbsenceVote(state: GameState, ausente: PlayerId, deadline: number): GameState {
  return { ...state, absences: { ...state.absences, [ausente]: { deadline, votes: {} } } };
}

/** Registra (o cambia) un voto. Solo valen los de `votersFor`. */
export function castAbsenceVote(
  state: GameState,
  votante: PlayerId,
  ausente: PlayerId,
  choice: Substitute,
): { ok: true; state: GameState } | { ok: false; error: ErrorCode } {
  const v =
    state.absences && Object.hasOwn(state.absences, ausente) ? state.absences[ausente] : undefined;
  if (!v || !votersFor(state, ausente).includes(votante))
    return { ok: false, error: "INVALID_ACTION" };
  if (v.votes[votante] === choice) return { ok: true, state };
  return {
    ok: true,
    state: {
      ...state,
      absences: {
        ...state.absences,
        [ausente]: { ...v, votes: { ...v.votes, [votante]: choice } },
      },
    },
  };
}

/**
 * Resultado de la votación, o null si sigue abierta. Se cierra con mayoría absoluta, cuando han
 * votado todos o al vencer el plazo; con empate o sin votos juega un bot.
 */
export function absenceVoteResult(
  state: GameState,
  ausente: PlayerId,
  now: number,
): Substitute | null {
  const v = state.absences?.[ausente];
  if (!v) return null;
  const votantes = votersFor(state, ausente);
  const votos = votantes.map((id) => v.votes[id]).filter((x) => x !== undefined);
  const saltar = votos.filter((x) => x === "skip").length;
  const bot = votos.length - saltar;
  const mitad = votantes.length / 2;
  if (bot <= mitad && saltar <= mitad && votos.length < votantes.length && now < v.deadline)
    return null;
  return saltar > bot ? "skip" : "bot";
}

/** Cierra la votación con su resultado. Si el ausente era el anfitrión, lo pasa a ser un conectado. */
export function substitutePlayer(state: GameState, ausente: PlayerId, por: Substitute): GameState {
  const s = sinVotacion(state, ausente);
  const jugador = s.players[ausente];
  if (!jugador) return s;
  const players = { ...s.players, [ausente]: { ...jugador, substitute: por } };
  const heredero = jugador.isHost ? votersFor(s, ausente)[0] : undefined;
  const nuevo = heredero === undefined ? undefined : players[heredero];
  if (heredero !== undefined && nuevo) {
    players[ausente] = { ...jugador, substitute: por, isHost: false };
    players[heredero] = { ...nuevo, isHost: true };
  }
  return { ...s, players };
}

/** El ausente volvió (o ya no hace falta decidir): sin votación y sin sustituto. */
export function clearAbsence(state: GameState, id: PlayerId): GameState {
  const s = sinVotacion(state, id);
  const jugador = s.players[id];
  if (!jugador || jugador.substitute === undefined) return s;
  const limpio = { ...jugador };
  delete limpio.substitute;
  return { ...s, players: { ...s.players, [id]: limpio } };
}
