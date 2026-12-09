import type { PlayerColor } from "@territorios/shared";
import { infoColor } from "../colores";

/**
 * Tarjeta del jugador que está jugando (arriba a la izquierda, siempre la del jugador actual):
 * banda con su nombre y, debajo, una barra con los ejércitos que le quedan por colocar, el turno
 * y las cartas. Al tocarla se abre el panel de cartas.
 */
export function TarjetaJugador({
  jugador,
  turno,
  cartas,
  alTocar,
}: {
  jugador: { nombre: string; color: PlayerColor };
  /** «Turno 7» o «Preparación». */
  turno: string;
  cartas: number;
  alTocar?: (() => void) | undefined;
}) {
  const c = infoColor(jugador.color);
  const contenido = (
    <>
      <span className="hud-banda">
        <span className="hud-emblema" aria-hidden="true">
          {c.emblema}
        </span>
        <span className="hud-nombre">{jugador.nombre}</span>
      </span>
      <span className="hud-barra">
        <span className="hud-sub">
          {turno} · <span aria-hidden="true">🃏</span> {cartas} {cartas === 1 ? "carta" : "cartas"}
        </span>
      </span>
    </>
  );
  const estilo = { "--c": c.css } as React.CSSProperties;
  return alTocar ? (
    <button type="button" className="hud-jugador" style={estilo} onClick={alTocar}>
      {contenido}
    </button>
  ) : (
    <div className="hud-jugador" style={estilo}>
      {contenido}
    </div>
  );
}
