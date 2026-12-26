import { useEffect, useRef } from "react";
import type { PlayerId } from "@territorios/shared";
import { ambienteSegun, type Ambiente, type Fuerzas } from "../audio/ambiente";
import { ponerMusica, type Estilo } from "../audio/musica";

/** Lo mínimo que dura un ambiente: ni una batalla suelta ni un turno relámpago cambian la música. */
const MINIMO_MS = 8_000;

/**
 * La música de una partida según cómo va quien tiene el turno (`enTurno`), así todos oyen el mismo
 * ambiente (ADR-0044). `neutra`: no hay a quién seguir o aún es pronto para decir quién gana.
 */
export function useAmbiente(
  fuerzas: Fuerzas,
  enTurno: PlayerId,
  neutra: boolean,
  estilo: Estilo = "moderna",
): void {
  const deQuien = useRef(enTurno);
  const suena = useRef<Ambiente>("normal");
  const desde = useRef(-Infinity);
  useEffect(() => ponerMusica("normal", estilo), [estilo]);
  const firma = JSON.stringify(fuerzas);
  useEffect(() => {
    // El margen para no ir y venir vale para el mismo jugador: con otro turno se juzga de cero.
    const previo = deQuien.current === enTurno ? suena.current : "normal";
    const toca = neutra ? "normal" : ambienteSegun(JSON.parse(firma) as Fuerzas, enTurno, previo);
    if (toca === suena.current) return;
    const t = window.setTimeout(
      () => {
        deQuien.current = enTurno;
        suena.current = toca;
        desde.current = performance.now();
        ponerMusica(toca, estilo);
      },
      Math.max(0, desde.current + MINIMO_MS - performance.now()),
    );
    return () => window.clearTimeout(t);
  }, [firma, enTurno, neutra, estilo]);
}
