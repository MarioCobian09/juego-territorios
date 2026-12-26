// En qué momento va la presentación del principio (ADR-0050). Se ve una vez, al empezar la partida.
import { useEffect, useMemo, useState } from "react";
import type { PublicGameState } from "@territorios/shared";
import { dur } from "../../../estado/velocidad";
import { presentacionDe, type EscenaInicio } from "../../../sesion/comun/presentacion";
import { hayTransicion } from "../TransicionTurno";

/** Si el mapa no llega a cargar, la partida sigue sin presentación. */
const SIN_MAPA_MS = 6000;

export interface Presentacion {
  escenas: readonly EscenaInicio[];
  /** La que se está viendo. */
  i: number;
}

export function usePresentacion(
  publico: PublicGameState,
  /** `tapada`: hay otra pantalla delante. `lista`: el mapa ya se ve. */
  { tapada, lista }: { tapada: boolean; lista: boolean },
  alTerminar: () => void,
): { ahora: Presentacion | null; saltar(): void } {
  const nuevas = useMemo(() => presentacionDe(publico), [publico]);
  const [estado, setEstado] = useState<Presentacion | "vista" | null>(null);
  // Sigue hasta el final aunque quien empieza ya haya jugado: por eso se guarda.
  if (estado === null && nuevas.length > 0)
    setEstado(hayTransicion() ? { escenas: nuevas, i: 0 } : "vista");
  const ahora = estado === "vista" ? null : estado;

  const saltar = () => {
    setEstado("vista");
    alTerminar();
  };
  const pasar = () => {
    if (!ahora || !lista || ahora.i + 1 >= ahora.escenas.length) saltar();
    else setEstado({ ...ahora, i: ahora.i + 1 });
  };
  const ms = ahora && !tapada ? (lista ? dur(ahora.escenas[ahora.i]?.ms ?? 0) : SIN_MAPA_MS) : null;
  const i = ahora?.i;
  useEffect(() => {
    if (ms === null) return;
    const t = window.setTimeout(pasar, ms);
    return () => window.clearTimeout(t);
    // Cada escena cuenta su tiempo una vez, llegue lo que llegue mientras tanto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, ms, lista]);

  return { ahora, saltar };
}
