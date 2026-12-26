// Contrato de la sesión (SPEC-ARQ-005 §3): lo único que la interfaz sabe de la partida.
// Solo tipos del motor: este archivo nunca importa valores de @territorios/shared.
import type {
  Action,
  Card,
  CardId,
  ErrorCode,
  EstadoReinos,
  GameEvent,
  Mission,
  MissionProgress,
  PlayerId,
  PublicGameState,
  TerritoryId,
} from "@territorios/shared";

/** Identificador de mapa (`clasico`, `mundo`, `prueba`…). */
export type MapId = string;

/** Sugerencias y cálculos ya hechos para el jugador que mira. */
export interface Ayudas {
  /** Reparto sugerido de los refuerzos por colocar (suggestReinforcements). */
  refuerzos(): Record<TerritoryId, number> | null;
  /** Grupo de cartas sugerido para canjear, con el territorio del bono si lo hay. */
  canje(): { cartas: [CardId, CardId, CardId]; territorioBono?: TerritoryId } | null;
  /** Ejércitos que da un canje cuando ya se han hecho `canjes` (tradeValue). */
  valorCanje(canjes: number): number;
  /** Dados sugeridos para atacar desde `origen`. */
  dados(origen: TerritoryId): 1 | 2 | 3 | null;
  /** Desglose de los refuerzos del turno (territorios + continentes + canjes). */
  desgloseRefuerzos(): {
    territorios: number;
    continentes: { id: string; bono: number }[];
    /** Extra por capitales (Cuartel General); 0 en los demás modos. */
    capitales?: number;
    canje: number;
    total: number;
  } | null;
  /** Rango de la tropa que se mueve tras conquistar y la cantidad sugerida (suggestConquestMove). */
  minimoConquista(): { minimo: number; maximo: number; sugerido: number | null } | null;
  /** Tropas sugeridas al mover (fortificar) desde `origen`. */
  moverTropas(origen: TerritoryId): number | null;
  /** Probabilidad de conquistar `destino` desde `origen` (attackOdds), parando en `parar` (1 por defecto). */
  probabilidad(origen: TerritoryId, destino: TerritoryId, parar?: number): number;
}

/** Lo único que la interfaz sabe de la partida, desde el punto de vista de UN jugador. */
export interface Vista {
  yo: PlayerId;
  publico: PublicGameState;
  mano: Card[];
  mision: Mission | null;
  progreso: MissionProgress | null;
  /** Mi capital ya elegida y aún sin revelar (solo la mía). */
  capital?: TerritoryId;
  acciones: Action[];
  /**
   * Colocación inicial (null fuera de ella): lo que `yo` aún puede colocar (propios y neutrales) y lo
   * que ya colocó en el motor y todavía puede retirar (UNPLACE), por territorio.
   */
  colocacion: {
    propios: number;
    neutrales: number;
    retirables?: Record<TerritoryId, number>;
    /** Colocación en secreto: lo mío que aún no está en el conteo público (también tras confirmar). */
    ocultos?: Record<TerritoryId, number>;
  } | null;
  ayudas: Ayudas;
  /** Modo Reinos: el tablero y, de lo secreto, solo lo mío. */
  reinos?: EstadoReinos;
}

/** `descartada`: la sesión remota tenía otra jugada en vuelo y NO envió esta (hay que reintentar). */
export type ResultadoEnvio =
  { ok: true; eventos: GameEvent[]; descartada?: true } | { ok: false; error: ErrorCode };

export interface Sesion {
  vista(para: PlayerId): Vista;
  enviar(jugador: PlayerId, accion: Action): ResultadoEnvio;
  suscribir(cb: () => void): () => void;
  /** Eventos públicos recientes (registro y resultado de cada tirada). */
  eventos(): GameEvent[];
  /**
   * Cuántos eventos públicos ha visto la sesión en total (opcional: la sesión remota lo informa). Con
   * el contador la interfaz sabe cuáles de `eventos()` son nuevos, sin repetir los ya vistos tras
   * reconectar.
   */
  contadorEventos?(): number;
  /** Jugadores que pueden actuar ahora (uno, o varios en la colocación simultánea). */
  quienDecide(): PlayerId[];
  /**
   * Todos los eventos públicos de la partida, desde el principio (estadísticas y repetición); null si no se
   * tienen completos. La partida en línea los pide al servidor cuando termina.
   */
  cronica?(): GameEvent[] | null;
  /**
   * En línea: ya terminó de verse lo que ha llegado hasta ahora (los dados de una batalla). Un bot que
   * esperaba para seguir jugando, sigue (ADR-0048).
   */
  visto?(): void;
  /** ¿Se está guardando bien la partida? (opcional: la sesión local sí lo informa; false si el navegador no deja guardar). */
  guardadoOk?(): boolean;
}
