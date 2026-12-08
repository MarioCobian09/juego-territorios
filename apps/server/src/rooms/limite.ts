// Límite de tasa por conexión (D13): cubo de fichas sobre el `Reloj` inyectable, sin
// temporizadores. Cada llamada a `intentar` gasta una ficha; las fichas se reponen a
// `porSegundo` hasta `capacidad`.
import type { Reloj } from "./reloj";

export interface OpcionesLimite {
  /** Fichas máximas (ráfaga permitida). */
  capacidad: number;
  /** Fichas que se reponen por segundo. */
  porSegundo: number;
}

export interface LimiteTasa {
  /** Gasta una ficha: `true` si había, `false` si el mensaje debe descartarse. */
  intentar(): boolean;
}

/** Valores de D13 para los mensajes de una conexión. Ráfaga de 50: un «Confirmar» reparte como mucho un `PLACE` por territorio (45 en `mundo`) más `END_PHASE`. */
export const LIMITE_MENSAJES: Readonly<OpcionesLimite> = { capacidad: 50, porSegundo: 20 };

export function limiteTasa(reloj: Reloj, o: OpcionesLimite): LimiteTasa {
  if (!(Number.isFinite(o.capacidad) && o.capacidad >= 1)) {
    throw new RangeError("limiteTasa: capacidad inválida");
  }
  if (!(Number.isFinite(o.porSegundo) && o.porSegundo > 0)) {
    throw new RangeError("limiteTasa: porSegundo inválido");
  }
  let fichas = o.capacidad;
  let ultimo = reloj.ahora();
  return {
    intentar() {
      const t = reloj.ahora();
      // Si el reloj retrocede no se reponen fichas (nunca se regalan).
      if (t > ultimo) {
        fichas = Math.min(o.capacidad, fichas + ((t - ultimo) * o.porSegundo) / 1000);
      }
      ultimo = Math.max(ultimo, t);
      // Tolerancia por coma flotante: 100 ms * 20/s deben dar exactamente 2 fichas.
      if (fichas >= 1 - 1e-9) {
        fichas -= 1;
        return true;
      }
      return false;
    },
  };
}

/** Ventana de descartes: cuenta mensajes descartados en `ventanaMs` y avisa al superar `max`. */
export function contadorDescartes(reloj: Reloj, max: number, ventanaMs: number) {
  let inicio = reloj.ahora();
  let n = 0;
  return {
    /** Registra un descarte; `true` si ya se superó el máximo en la ventana actual. */
    registrar(): boolean {
      const t = reloj.ahora();
      if (t - inicio >= ventanaMs) {
        inicio = t;
        n = 0;
      }
      n++;
      return n >= max;
    },
  };
}
