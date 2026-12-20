import type { PlayerId, PublicGameState } from "@territorios/shared";
import type { Destacado } from "./datos";
import { Jugador } from "./Jugador";

export function Destacados({
  destacados,
  jugadores,
  alElegir,
}: {
  destacados: readonly Destacado[];
  jugadores: PublicGameState["players"];
  alElegir: (id: PlayerId) => void;
}) {
  return (
    <ul className="destacados">
      {destacados.map((d, i) => {
        const j = jugadores[d.jugador];
        if (!j) return null;
        return (
          <li key={i}>
            <button type="button" onClick={() => alElegir(d.jugador)}>
              <small>{d.titulo}</small>
              <strong>
                <Jugador color={j.color} nombre={j.name} />
              </strong>
              <span>{d.detalle}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
