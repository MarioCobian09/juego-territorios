import { conColor } from "../colores";
import { useEffect, useRef } from "react";
import { sonar } from "../../audio/efectos";
import { dur } from "../../estado/velocidad";
import { Icono, UNIDAD } from "./cartas/Carta";
import type { Canje } from "./efectosMapa";
import "./canje.css";

const CANJE_MS = 1700;

/** Canje de cartas (SPEC-UX-002 §2): las tres cartas se juntan y se convierten en ejércitos. */
export function CanjeCartas({
  canje,
  nombre,
  color,
  esMio,
  alTerminar,
}: {
  canje: Canje;
  nombre: string;
  /** Color CSS del jugador. */
  color: string;
  esMio: boolean;
  alTerminar(): void;
}) {
  const terminar = useRef(alTerminar);
  useEffect(() => {
    terminar.current = alTerminar;
  });
  useEffect(() => {
    sonar("premio");
    const t = window.setTimeout(() => terminar.current(), dur(CANJE_MS));
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div
      className="canje-animado"
      role="status"
      style={{ ...conColor(color), "--dura": `${dur(CANJE_MS)}ms` } as React.CSSProperties}
    >
      <div className="canje-cartas" aria-hidden="true">
        {canje.simbolos.map((s, i) => (
          <span key={i} className="canje-carta" style={{ "--i": i - 1 } as React.CSSProperties}>
            <svg viewBox="0 0 24 24" className={`unidad-${UNIDAD[s].clase}`}>
              <Icono simbolo={s} />
            </svg>
          </span>
        ))}
        <strong className="canje-total">+{canje.ejercitos}</strong>
      </div>
      <p>{esMio ? "Canjeaste tus cartas" : `${nombre} canjeó cartas`}</p>
    </div>
  );
}
