import type { GameMode } from "@territorios/shared";
import type { OpcionMapa } from "../../sesion/local/preparacion";
import { motivoMapa } from "../../sesion/comun/opcionesPartida";
import { VistaMapa } from "../VistaMapa";

export function TarjetasMapa({
  mapas,
  elegido,
  modo,
  jugadores,
  alElegir,
}: {
  mapas: readonly OpcionMapa[];
  elegido: string;
  modo: GameMode["type"];
  jugadores: number;
  alElegir(mapa: string): void;
}) {
  return (
    <div className="tarjetas mapas">
      {mapas.map((m) => {
        const motivo = m.id === elegido ? null : motivoMapa(m, modo, jugadores);
        return (
          <label
            key={m.id}
            className={`tarjeta${m.id === elegido ? " elegida" : ""}`}
            aria-disabled={motivo !== null || undefined}
          >
            <input
              type="radio"
              name="mapa"
              value={m.id}
              checked={m.id === elegido}
              disabled={motivo !== null}
              onChange={() => alElegir(m.id)}
            />
            <VistaMapa mapa={m.id} nombre={m.nombre} />
            <span className="tarjeta-titulo">{m.nombre}</span>
            <span className="tarjeta-detalle">
              {m.territorios} territorios · {m.jugadoresMin} a {m.jugadoresMax} jugadores
            </span>
            {motivo !== null && <span className="tarjeta-detalle motivo-tarjeta">{motivo}</span>}
          </label>
        );
      })}
    </div>
  );
}
