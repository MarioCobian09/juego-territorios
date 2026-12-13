// El último cambio de turno según el registro (ADR-0030): quién empieza y quién ganó una carta justo
// antes. Puro; la clave no depende de los objetos (un `sync` los trae nuevos).
import type { GameEvent, PlayerId } from "@territorios/shared";

export interface CambioTurno {
  clave: string;
  jugador: PlayerId;
  turno: number;
  /** Quien terminó su turno con una carta ganada (nunca se dice cuál), o null. */
  premiado: PlayerId | null;
}

export function ultimoCambioTurno(eventos: readonly GameEvent[]): CambioTurno | null {
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i] as GameEvent;
    if (e.type !== "TURN_STARTED") continue;
    let premiado: PlayerId | null = null;
    for (let k = i - 1; k >= 0; k--) {
      const p = eventos[k] as GameEvent;
      if (p.type === "TURN_STARTED") break;
      if (p.type === "CARD_AWARDED") {
        premiado = p.player;
        break;
      }
    }
    return { clave: `${e.turn}-${e.player}`, jugador: e.player, turno: e.turn, premiado };
  }
  return null;
}
