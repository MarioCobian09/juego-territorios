import { useEffect, useRef, useState } from "react";
import type { Card, PlayerColor, PlayerId } from "@territorios/shared";
import { sonar } from "../../audio/efectos";
import { dur } from "../../estado/velocidad";
import { COLOR_NEUTRAL, infoColor, conColor } from "../colores";
import { Carta } from "./cartas/Carta";
import type { SiluetaCarta } from "./cartas/siluetasCartas";
import "./transicion.css";

/** Cuánto dura el premio de carta y el cambio de jugador (ms base). */
const PREMIO_MS = 2100;
const TURNO_MS = 1500;

export interface JugadorTransicion {
  id: PlayerId;
  nombre: string;
  color: PlayerColor;
  eliminado: boolean;
}

/** ¿Se puede animar? Sin `matchMedia` (pruebas) o con movimiento reducido, el turno cambia sin más. */
export function hayTransicion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Paso de un turno a otro (ADR-0030), sin parar la partida ni atrapar toques: primero el premio (la
 * carta que ganó quien termina; boca arriba solo para él) y luego la franja del jugador que empieza,
 * con todos en orden de turno.
 */
export function TransicionTurno({
  jugadores,
  siguiente,
  turno,
  esMio,
  premio,
  rotulo,
  alTerminar,
}: {
  jugadores: readonly JugadorTransicion[];
  siguiente: PlayerId;
  turno: number;
  esMio: boolean;
  /** Texto de encima del nombre (sin él, «Turno N»): p. ej. «Colocación de ejércitos». */
  rotulo?: string;
  premio: {
    jugador: JugadorTransicion;
    esMio: boolean;
    /** La carta ganada, si el visor puede verla. */
    carta: Card | null;
    nombreTerritorio: string | null;
    silueta: SiluetaCarta | undefined;
    colorPropio: string | null;
  } | null;
  alTerminar(): void;
}) {
  const [etapa, setEtapa] = useState<"premio" | "turno">(premio ? "premio" : "turno");
  const terminar = useRef(alTerminar);
  useEffect(() => {
    terminar.current = alTerminar;
  });
  useEffect(() => {
    if (etapa === "premio") {
      sonar("premio");
      const t = window.setTimeout(() => setEtapa("turno"), dur(PREMIO_MS));
      return () => window.clearTimeout(t);
    }
    sonar(esMio ? "turno" : "turnoAjeno");
    const t = window.setTimeout(() => terminar.current(), dur(TURNO_MS));
    return () => window.clearTimeout(t);
  }, [etapa, esMio]);

  const entra = jugadores.find((j) => j.id === siguiente);
  if (etapa === "premio" && premio) {
    return (
      <div
        className="transicion transicion-premio"
        aria-hidden="true"
        style={
          {
            ...conColor(infoColor(premio.jugador.color).css),
            "--dura": `${dur(PREMIO_MS)}ms`,
          } as React.CSSProperties
        }
      >
        <p className="transicion-rotulo">Recompensa</p>
        <div className="premio-carta">
          <div className="premio-giro">
            <span className="premio-dorso" />
            <span className={premio.carta ? "premio-frente" : "premio-dorso premio-atras"}>
              {premio.carta && (
                <Carta
                  carta={premio.carta}
                  nombreTerritorio={premio.nombreTerritorio}
                  silueta={premio.silueta}
                  colorPropio={premio.colorPropio}
                />
              )}
            </span>
          </div>
        </div>
        <p className="transicion-texto">
          {premio.esMio ? "Ganaste una carta" : `${premio.jugador.nombre} ganó una carta`}
        </p>
      </div>
    );
  }
  return (
    <div
      className="transicion transicion-turno"
      aria-hidden="true"
      style={
        {
          ...conColor(entra ? infoColor(entra.color).css : COLOR_NEUTRAL),
          "--dura": `${dur(TURNO_MS)}ms`,
        } as React.CSSProperties
      }
    >
      <div className="turno-franja">
        <p className="transicion-rotulo">{rotulo ?? `Turno ${turno}`}</p>
        <p className="turno-nombre">{esMio ? "Tu turno" : (entra?.nombre ?? "")}</p>
        <ol className="turno-orden">
          {jugadores.map((j) => (
            <li
              key={j.id}
              className={`${j.id === siguiente ? "actual" : ""}${j.eliminado ? " eliminado" : ""}`}
              style={{ "--j": infoColor(j.color).css } as React.CSSProperties}
            >
              <span>{infoColor(j.color).emblema}</span> {j.nombre}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
