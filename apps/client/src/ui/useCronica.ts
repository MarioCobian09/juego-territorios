import { useEffect, useState } from "react";
import type { GameEvent } from "@territorios/shared";
import { pedirCronica } from "../net/api";
import type { Sesion } from "../sesion/tipos";

/** El servidor guarda la última jugada justo antes de avisar del final; si aún no está, se reintenta. */
const REINTENTO_MS = 1500;
const INTENTOS = 3;

/**
 * Todos los eventos de una partida terminada: la local los tiene en memoria; la de una sala los pide
 * al servidor. `null` mientras llegan o si no se tienen (partida recuperada, servidor sin base).
 */
export function useCronica(sesion: Sesion | null, codigo: string | null): GameEvent[] | null {
  const [local] = useState(() => sesion?.cronica?.() ?? null);
  const [remota, setRemota] = useState<GameEvent[] | null>(null);
  useEffect(() => {
    if (codigo === null) return;
    let vivo = true;
    let espera = 0;
    const pedir = async (quedan: number) => {
      const eventos = await pedirCronica(codigo).catch(() => null);
      if (!vivo) return;
      if (eventos !== null) setRemota(eventos);
      else if (quedan > 1) espera = window.setTimeout(() => void pedir(quedan - 1), REINTENTO_MS);
    };
    void pedir(INTENTOS);
    return () => {
      vivo = false;
      window.clearTimeout(espera);
    };
  }, [codigo]);
  return codigo === null ? local : remota;
}
