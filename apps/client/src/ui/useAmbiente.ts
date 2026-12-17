import { useEffect, useRef } from "react";
import type { PlayerId } from "@territorios/shared";
import { ambienteSegun, type Ambiente, type Fuerzas } from "../audio/ambiente";
import { ponerMusica } from "../audio/musica";

/** Lo mínimo que dura un ambiente: una batalla suelta no cambia la música. */
const MINIMO_MS = 25_000;

/**
 * La música de una partida según cómo va `yo` (ADR-0038). En un mismo dispositivo `yo` es quien tiene el
 * turno. `neutra`: aún es pronto para decir quién gana, o solo se mira.
 */
export function useAmbiente(fuerzas: Fuerzas, yo: PlayerId, neutra: boolean): void {
  const suena = useRef<Ambiente>("normal");
  const desde = useRef(-Infinity);
  useEffect(() => ponerMusica("normal"), []);
  const firma = JSON.stringify(fuerzas);
  useEffect(() => {
    const toca = neutra ? "normal" : ambienteSegun(JSON.parse(firma) as Fuerzas, yo, suena.current);
    if (toca === suena.current) return;
    const t = window.setTimeout(
      () => {
        suena.current = toca;
        desde.current = performance.now();
        ponerMusica(toca);
      },
      Math.max(0, desde.current + MINIMO_MS - performance.now()),
    );
    return () => window.clearTimeout(t);
  }, [firma, yo, neutra]);
}
