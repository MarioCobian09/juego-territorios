import { useEffect, useRef, useState } from "react";
import type { GameEvent, PlayerColor, PlayerId, PublicGameState } from "@territorios/shared";
import { sonar } from "../../audio/efectos";
import { dur } from "../../estado/velocidad";
import { infoColor, conColor } from "../colores";
import { plural } from "./textos";
import "./transicion.css";

const CARTEL_MS = 1900;

type Eliminado = Extract<GameEvent, { type: "PLAYER_ELIMINATED" }>;

/**
 * Eliminaciones que aún no se han anunciado, de una en una (las de antes de abrir la pantalla no se
 * anuncian). `caido` queda en true cuando el eliminado es el dueño de esta pantalla (`esMio`).
 */
export function useEliminaciones(
  registro: readonly GameEvent[],
  publico: PublicGameState,
  esMio: (id: PlayerId) => boolean,
) {
  const [vistos, setVistos] = useState<ReadonlySet<PlayerId>>(
    () =>
      new Set(
        Object.entries(publico.players)
          .filter(([, p]) => p.eliminated)
          .map(([id]) => id),
      ),
  );
  const [caido, setCaido] = useState<Eliminado | null>(null);
  const pendiente =
    registro.find((e): e is Eliminado => e.type === "PLAYER_ELIMINATED" && !vistos.has(e.player)) ??
    null;
  return {
    pendiente,
    caido,
    anunciada: (e: Eliminado) => {
      setVistos((v) => new Set(v).add(e.player));
      if (esMio(e.player)) setCaido(e);
    },
    cerrar: () => setCaido(null),
  };
}

/** «Beto ha sido eliminado»: franja que no para la partida ni atrapa toques (SPEC-UX-002, ADR-0030). */
export function CartelEliminado({
  nombre,
  color,
  por,
  cartas,
  esMio,
  alTerminar,
}: {
  nombre: string;
  color: PlayerColor;
  por: string;
  cartas: number;
  esMio: boolean;
  alTerminar(): void;
}) {
  const terminar = useRef(alTerminar);
  useEffect(() => {
    terminar.current = alTerminar;
  });
  useEffect(() => {
    sonar("eliminado");
    const t = window.setTimeout(() => terminar.current(), dur(CARTEL_MS));
    return () => window.clearTimeout(t);
  }, []);
  const c = infoColor(color);
  return (
    <div
      className="transicion transicion-turno transicion-eliminado"
      role="status"
      style={{ ...conColor(c.css), "--dura": `${dur(CARTEL_MS)}ms` } as React.CSSProperties}
    >
      <div className="turno-franja">
        <p className="transicion-rotulo">Eliminado por {por}</p>
        <p className="turno-nombre">
          {esMio ? "Has sido eliminado" : `${nombre} ha sido eliminado`}
        </p>
        {cartas > 0 && (
          <p className="transicion-texto">
            {por} se queda con {plural(cartas, "carta", "cartas")}
          </p>
        )}
      </div>
    </div>
  );
}

/** Al eliminado se le explica que ya no juega y que puede seguir mirando o salir. */
export function VentanaEliminado({
  por,
  alSeguir,
  alSalir,
}: {
  por: string;
  alSeguir(): void;
  alSalir(): void;
}) {
  return (
    <div className="ajustes-velo">
      <section className="ajustes" role="dialog" aria-modal="true" aria-label="Has sido eliminado">
        <h2>Has sido eliminado</h2>
        <p className="eliminado-texto">
          {por} conquistó tu último territorio. Ya no tienes turnos, pero puedes seguir mirando la
          partida hasta el final.
        </p>
        <div className="ajustes-fila">
          <button type="button" className="boton" onClick={alSalir}>
            Salir al inicio
          </button>
          <button type="button" className="boton primario" onClick={alSeguir} autoFocus>
            Seguir mirando
          </button>
        </div>
      </section>
    </div>
  );
}
