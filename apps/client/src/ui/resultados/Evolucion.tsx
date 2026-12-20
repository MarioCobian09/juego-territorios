import { useState } from "react";
import type { PlayerId, PublicGameState } from "@territorios/shared";
import { infoColor } from "../colores";
import type { Punto } from "./datos";
import { Jugador } from "./Jugador";

const ANCHO = 320;
const ALTO = 180;
const IZQ = 26;
const DER = 14;
const ARRIBA = 8;
const ABAJO = 20;

/** Territorios de cada jugador a lo largo de la partida. Pasar el dedo o el ratón da las cifras. */
export function Evolucion({
  puntos,
  jugadores,
  orden,
  elegido,
  alElegir,
}: {
  puntos: readonly Punto[];
  jugadores: PublicGameState["players"];
  orden: readonly PlayerId[];
  elegido: PlayerId | null;
  alElegir: (id: PlayerId) => void;
}) {
  const [senalado, setSenalado] = useState<number | null>(null);
  const tope = Math.max(1, ...puntos.flatMap((p) => Object.values(p.territorios)));
  const x = (i: number) => IZQ + (i * (ANCHO - IZQ - DER)) / (puntos.length - 1);
  const y = (n: number) => ARRIBA + (1 - n / tope) * (ALTO - ARRIBA - ABAJO);
  const punto = puntos[senalado ?? puntos.length - 1]!;

  return (
    <div className="evolucion">
      <p className="evolucion-titulo">
        Territorios{" "}
        <span>{senalado === null ? "al final" : `en el turno ${punto.turno || 1}`}</span>
      </p>
      <svg
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        role="img"
        aria-label="Territorios de cada jugador a lo largo de la partida"
        onPointerMove={(e) => {
          const caja = e.currentTarget.getBoundingClientRect();
          if (caja.width === 0) return;
          const px = ((e.clientX - caja.left) / caja.width) * ANCHO;
          const i = Math.round(((px - IZQ) / (ANCHO - IZQ - DER)) * (puntos.length - 1));
          setSenalado(Math.max(0, Math.min(puntos.length - 1, i)));
        }}
        onPointerLeave={() => setSenalado(null)}
      >
        {[0, Math.round(tope / 2), tope].map((n) => (
          <g key={n} className="evolucion-guia">
            <line x1={IZQ} x2={ANCHO - DER} y1={y(n)} y2={y(n)} />
            <text x={IZQ - 5} y={y(n) + 3} textAnchor="end">
              {n}
            </text>
          </g>
        ))}
        <g className="evolucion-guia">
          <text x={IZQ} y={ALTO - 5}>
            Inicio
          </text>
          <text x={ANCHO - DER} y={ALTO - 5} textAnchor="end">
            Turno {puntos[puntos.length - 1]!.turno}
          </text>
        </g>
        {senalado !== null && (
          <line
            className="evolucion-cursor"
            x1={x(senalado)}
            x2={x(senalado)}
            y1={ARRIBA}
            y2={ALTO - ABAJO}
          />
        )}
        {orden.map((id) => {
          const j = jugadores[id];
          if (!j) return null;
          const c = infoColor(j.color);
          const ultimo = puntos[puntos.length - 1]!.territorios[id] ?? 0;
          return (
            <g key={id} opacity={elegido === null || elegido === id ? 1 : 0.2}>
              <polyline
                fill="none"
                stroke={c.css}
                strokeWidth={elegido === id ? 3 : 2}
                strokeLinejoin="round"
                points={puntos.map((p, i) => `${x(i)},${y(p.territorios[id] ?? 0)}`).join(" ")}
              />
              <text x={ANCHO - DER + 3} y={y(ultimo) + 3} fill={c.css} fontSize="9">
                {c.emblema}
              </text>
              {senalado !== null && (
                <circle cx={x(senalado)} cy={y(punto.territorios[id] ?? 0)} r="3.5" fill={c.css} />
              )}
            </g>
          );
        })}
      </svg>
      <ul className="evolucion-leyenda">
        {orden.map((id) => {
          const j = jugadores[id];
          if (!j) return null;
          return (
            <li key={id}>
              <button type="button" aria-pressed={elegido === id} onClick={() => alElegir(id)}>
                <Jugador color={j.color} nombre={j.name} />
                <b>{punto.territorios[id] ?? 0}</b>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
