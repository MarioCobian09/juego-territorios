import { useEffect, useRef } from "react";
import type { PlayerId, PublicGameState } from "@territorios/shared";

/** Cuánto se queda a la vista una noticia del servidor. */
export const NOTICIA_MS = 4500;

/**
 * En línea: avisa enseguida de quién se desconecta y de quién vuelve, sin esperar a la votación
 * (ADR-0048). No dice nada de los bots, de uno mismo ni de quien ya estaba eliminado.
 */
export function useAvisosConexion(
  publico: PublicGameState,
  visor: PlayerId,
  avisar: (texto: string) => void,
): void {
  const antes = useRef<ReadonlyMap<PlayerId, boolean> | null>(null);
  const alAvisar = useRef(avisar);
  useEffect(() => {
    alAvisar.current = avisar;
  });
  useEffect(() => {
    const previo = antes.current;
    antes.current = new Map(
      Object.entries(publico.players)
        .filter(([id, p]) => !p.isBot && !p.eliminated && id !== visor)
        .map(([id, p]) => [id, p.connection === "connected"]),
    );
    if (previo === null || publico.status === "GAME_OVER") return;
    for (const [id, esta] of antes.current) {
      if (!previo.has(id) || previo.get(id) === esta) continue;
      alAvisar.current(
        `${publico.players[id]?.name ?? "Un jugador"} ${esta ? "volvió" : "se desconectó"}.`,
      );
    }
  }, [publico, visor]);
}
