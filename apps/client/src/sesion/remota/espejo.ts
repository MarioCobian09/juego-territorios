// Espejo del estado remoto (puro, sin red): lo último que el servidor dijo, con las reglas de
// `seq` y de `private` de SPEC-ARQ-002 §6. Es inmutable: `aplicar` devuelve un espejo nuevo.
import type {
  GameEvent,
  MensajeServidor,
  PrivateSnapshot,
  PublicGameState,
  Yo,
} from "@territorios/shared";

/** Cuántos eventos públicos recientes conserva el espejo. */
export const MAX_EVENTOS_ESPEJO = 50;

export interface ResultadoEspejo {
  espejo: Espejo;
  /** ¿Falta algo (salto de `seq` o `events` sin `sync`)? Hay que pedir `resync`. */
  resync: boolean;
}

/** Comparación por contenido (los mensajes del servidor traen siempre las claves en el mismo orden). */
const iguales = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export class Espejo {
  private constructor(
    /** `seq` del último estado público aplicado (0 sin `sync`). */
    readonly seq: number,
    /** Reloj del servidor (ms) en ese mensaje. */
    readonly t: number,
    readonly publico: PublicGameState | null,
    readonly you: Yo | null,
    /** Último `private` recibido (no se empareja con `events`: ver SPEC-ARQ-002 §6). */
    readonly privado: PrivateSnapshot | null,
    /** `seq` del último `private` guardado. */
    readonly seqPrivado: number,
    readonly eventos: readonly GameEvent[],
    /** Ejércitos que el jugador actual ganó por canjes en este turno. */
    readonly canjeTurno: number,
    /**
     * Cuántos eventos públicos se han recibido en total (nunca baja, ni siquiera con un `sync`): la
     * interfaz lo usa para saber cuáles son nuevos sin repetir los que ya vio.
     */
    readonly contador: number,
  ) {}

  static vacio(): Espejo {
    return new Espejo(0, 0, null, null, null, 0, [], 0, 0);
  }

  /**
   * Aplica un mensaje del servidor.
   * - `sync`: reemplaza todo (estado, `you`, eventos) y descarta siempre el `private` y su `seq` (tras un
   *   reinicio del servidor la `seq` puede bajar); el `private` completo llega justo después.
   * - `events`: solo si es la `seq` siguiente; una `seq` vieja se ignora; un salto (o sin `sync`) pide `resync` sin cambiar nada.
   * - `private`: conserva el más reciente; nunca exige que su `seq` coincida con la de `events`.
   * - `error`: no toca el espejo.
   */
  aplicar(msg: MensajeServidor): ResultadoEspejo {
    switch (msg.type) {
      case "sync": {
        // Respuesta al latido sin nada nuevo: se conserva todo (vaciar lo privado y los eventos hacía
        // que la pantalla se desmontara y volviera a montarse cada pocos segundos).
        if (
          msg.seq === this.seq &&
          iguales(msg.state, this.publico) &&
          iguales(msg.you, this.you)
        ) {
          return { espejo: this, resync: false };
        }
        return {
          espejo: new Espejo(
            msg.seq,
            msg.t,
            structuredClone(msg.state),
            { ...msg.you },
            null,
            0,
            [],
            0,
            this.contador,
          ),
          resync: false,
        };
      }
      case "events": {
        if (this.publico === null) return { espejo: this, resync: true };
        if (msg.seq <= this.seq) return { espejo: this, resync: false };
        if (msg.seq > this.seq + 1) return { espejo: this, resync: true };
        let canje = this.canjeTurno;
        for (const e of msg.events) {
          if (e.type === "TURN_STARTED") canje = 0;
          else if (e.type === "CARDS_TRADED" && e.player === msg.state.currentPlayer) {
            canje += e.armies;
          }
        }
        return {
          espejo: new Espejo(
            msg.seq,
            msg.t,
            structuredClone(msg.state),
            this.you,
            this.privado,
            this.seqPrivado,
            [...this.eventos, ...structuredClone(msg.events)].slice(-MAX_EVENTOS_ESPEJO),
            canje,
            this.contador + msg.events.length,
          ),
          resync: false,
        };
      }
      case "private": {
        if (msg.seq < this.seqPrivado) return { espejo: this, resync: false };
        if (msg.seq === this.seqPrivado && iguales(msg.snapshot, this.privado)) {
          return { espejo: this, resync: false };
        }
        return {
          espejo: new Espejo(
            this.seq,
            this.t,
            this.publico,
            this.you,
            structuredClone(msg.snapshot),
            msg.seq,
            this.eventos,
            this.canjeTurno,
            this.contador,
          ),
          resync: false,
        };
      }
      default:
        return { espejo: this, resync: false };
    }
  }
}
