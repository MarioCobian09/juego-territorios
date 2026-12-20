import { useEffect, useState } from "react";
import type { Sesion } from "../../sesion/tipos";

/** «1:05» (o «1:00:00» desde la hora): el tiempo que queda, redondeado hacia arriba al segundo. */
export function formatearPlazo(restanteMs: number): string {
  const total = Math.max(0, Math.ceil(restanteMs / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/** La parte de la sesión remota que lee el plazo (la local no tiene plazos). */
type ConPlazo = Pick<Sesion, "suscribir"> & { plazo?: () => { restante: number } | null };

/** Segundos a partir de los que el plazo se marca como urgente. */
const URGENTE_S = 10;

/**
 * Cuenta atrás del plazo vigente (turno o defensa) en una partida en línea (SPEC-UX-001 §8). El
 * tiempo lo corrige la sesión con el reloj del servidor (`t`); aquí solo se repinta cada segundo.
 * Sin plazo (partida sin límite, o sesión local) no muestra nada.
 */
export function Plazo({ sesion, pausado = false }: { sesion: Sesion; pausado?: boolean }) {
  const [, repintar] = useState(0);
  const plazo = (sesion as ConPlazo).plazo?.() ?? null;
  const hayPlazo = plazo !== null;
  useEffect(() => {
    if (!hayPlazo) return;
    const id = setInterval(() => repintar((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [hayPlazo]);
  // Mientras se ve una batalla el reloj se queda quieto (el servidor devuelve ese rato).
  const [pausa, setPausa] = useState<{ activa: boolean; valor: number | null }>({
    activa: false,
    valor: null,
  });
  if (pausado !== pausa.activa)
    setPausa({ activa: pausado, valor: pausado ? (plazo?.restante ?? null) : null });
  if (plazo === null) return null;
  const restante = pausa.valor ?? plazo.restante;
  return (
    <span className={`plazo${restante <= URGENTE_S * 1000 ? " urgente" : ""}`} role="timer">
      {pausado ? "Pausa" : "Plazo"}: {formatearPlazo(restante)}
    </span>
  );
}
