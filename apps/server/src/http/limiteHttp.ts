// Límite de tasa por IP para `POST /api/salas` (D13): ventana deslizante de `maximo` altas por
// `ventanaMs`, sobre el `Reloj` inyectable. Solo cuentan las peticiones admitidas, así quien
// insiste no prolonga su propio bloqueo.
import type { Reloj } from "../rooms/reloj";

export interface OpcionesLimiteHttp {
  maximo: number;
  ventanaMs: number;
}

/** D13: 10 salas por IP cada 10 minutos. */
export const LIMITE_CREACION: Readonly<OpcionesLimiteHttp> = {
  maximo: 10,
  ventanaMs: 10 * 60 * 1000,
};

/** I3: consultas de sala y emparejamiento: 60 por IP por minuto (cubo aparte del de altas). */
export const LIMITE_CONSULTA: Readonly<OpcionesLimiteHttp> = { maximo: 60, ventanaMs: 60 * 1000 };

/** Tope de IPs recordadas a la vez (evita que un barrido de IPs agote la memoria). */
const MAX_IPS = 10_000;

export interface LimitePorIp {
  /** `null` si la petición pasa; si no, los ms que faltan para que quede hueco. */
  intentar(ip: string): number | null;
}

export function limitePorIp(reloj: Reloj, o: OpcionesLimiteHttp = LIMITE_CREACION): LimitePorIp {
  const porIp = new Map<string, number[]>();

  const purgar = (t: number): void => {
    for (const [ip, marcas] of porIp) {
      const vigentes = marcas.filter((m) => t - m < o.ventanaMs);
      if (vigentes.length === 0) porIp.delete(ip);
      else porIp.set(ip, vigentes);
    }
  };

  return {
    intentar(ip) {
      const t = reloj.ahora();
      const previas = (porIp.get(ip) ?? []).filter((m) => t - m < o.ventanaMs);
      if (previas.length >= o.maximo) {
        porIp.set(ip, previas);
        return Math.max(1, (previas[0] as number) + o.ventanaMs - t);
      }
      if (!porIp.has(ip) && porIp.size >= MAX_IPS) {
        purgar(t);
        // Todo vigente y lleno: se descarta la IP más antigua para dejar sitio.
        if (porIp.size >= MAX_IPS) porIp.delete(porIp.keys().next().value as string);
      }
      previas.push(t);
      porIp.set(ip, previas);
      return null;
    },
  };
}
