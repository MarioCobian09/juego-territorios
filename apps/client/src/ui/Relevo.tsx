import { useEffect, useRef } from "react";
import type { PlayerColor } from "@territorios/shared";
import { infoColor } from "./colores";

/** Tras mostrarse, el relevo ignora los toques este tiempo (ms): un toque rezagado del jugador anterior no debe confirmarlo. */
export const relevo = { retardoMs: 300 };

export interface PropsRelevo {
  jugador: { nombre: string; color: PlayerColor };
  /** Se pulsó «Soy Nombre»: a partir de aquí se puede mostrar la partida. */
  onListo(): void;
}

/**
 * Pantalla de relevo (SPEC-UX-001 §6): tapa todo (mapa, cartas, misión) hasta que el
 * siguiente jugador confirma que tiene el dispositivo. Mientras está, no hay controles de
 * la partida accesibles (el contenedor que la usa no debe renderizar nada debajo).
 */
export function Relevo({ jugador, onListo }: PropsRelevo) {
  const c = infoColor(jugador.color);
  const montado = useRef(0);
  useEffect(() => {
    montado.current = Date.now();
  }, []);
  return (
    <div className="relevo" role="dialog" aria-modal="true" aria-labelledby="titulo-relevo">
      <h2 id="titulo-relevo">
        Pasa el dispositivo a{" "}
        <span className="jugador-etiqueta" style={{ color: c.css }}>
          <span aria-hidden="true">{c.emblema}</span> {jugador.nombre}
        </span>
      </h2>
      <p>Nadie más debe mirar la pantalla hasta que {jugador.nombre} confirme.</p>
      <button
        type="button"
        className="boton primario grande"
        onClick={() => {
          if (Date.now() - montado.current >= relevo.retardoMs) onListo();
        }}
        autoFocus
      >
        Soy {jugador.nombre}
      </button>
    </div>
  );
}
