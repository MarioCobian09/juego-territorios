// Chat de la sala: guarda en memoria los últimos mensajes (no pasan por la base de datos ni por el
// estado de la partida) y limita cuánto puede escribir cada quien.
import type { MensajeChat, PlayerId } from "@territorios/shared";
import { limiteTasa, type LimiteTasa } from "./limite";
import type { Reloj } from "./reloj";

/** Mensajes que recibe quien entra o vuelve a la sala. */
export const MAX_HISTORIAL = 50;
/** Ráfaga de 5 mensajes y uno más cada 2 s. */
const LIMITE_CHAT = { capacidad: 5, porSegundo: 0.5 };

export class Chat {
  readonly #reloj: Reloj;
  readonly #limites = new Map<string, LimiteTasa>();
  #historial: MensajeChat[] = [];
  #siguiente = 1;

  constructor(reloj: Reloj) {
    this.#reloj = reloj;
  }

  get historial(): readonly MensajeChat[] {
    return this.#historial;
  }

  /** Añade un mensaje de `autor` (asiento o conexión); null si escribe demasiado deprisa. */
  escribir(
    autor: string,
    m: { player: PlayerId | null; nombre: string; texto: string },
  ): MensajeChat | null {
    let limite = this.#limites.get(autor);
    if (!limite) this.#limites.set(autor, (limite = limiteTasa(this.#reloj, LIMITE_CHAT)));
    if (!limite.intentar()) return null;
    const nuevo: MensajeChat = { id: this.#siguiente++, t: this.#reloj.ahora(), ...m };
    this.#historial = [...this.#historial, nuevo].slice(-MAX_HISTORIAL);
    return nuevo;
  }

  /** Olvida el límite de una conexión que se fue (los asientos conservan el suyo). */
  olvidar(autor: string): void {
    this.#limites.delete(autor);
  }
}
