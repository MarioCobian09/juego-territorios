// Carta del juego (ADR-0029): ícono de la unidad arriba, la silueta del territorio en el centro
// (del color del jugador si es suyo: da +2 al canjear) y el nombre abajo. Diseño propio, a juego
// con las tarjetas del HUD: rectángulo redondeado oscuro con un filo del color de la unidad.
import type { Card } from "@territorios/shared";
import type { SiluetaCarta } from "./siluetasCartas";

export const UNIDAD: Record<Card["symbol"], { nombre: string; clase: string }> = {
  infantry: { nombre: "Infantería", clase: "infanteria" },
  cavalry: { nombre: "Caballería", clase: "caballeria" },
  artillery: { nombre: "Artillería", clase: "artilleria" },
  wild: { nombre: "Comodín", clase: "comodin" },
};

/** Íconos propios (24×24) de cada unidad. */
export function Icono({ simbolo }: { simbolo: Card["symbol"] }) {
  switch (simbolo) {
    case "infantry": // soldado con casco
      return (
        <>
          <path d="M6.6 9.4a5.4 5.4 0 0 1 10.8 0z" />
          <path d="M5 9.2h14v1.9H5z" />
          <circle cx="12" cy="13.6" r="2.7" />
          <path d="M4.6 22c0-4 3.3-6.1 7.4-6.1s7.4 2.1 7.4 6.1z" />
        </>
      );
    case "cavalry": // cabeza de caballo
      return (
        <path d="M8.2 22 9.6 15.4 5.3 13.6a1.6 1.6 0 0 1-.8-2l2.2-5L10 3.2l.8 2.3 1.4-2.6 1.2 3.2c3.7 1.1 6.2 4.6 6.1 8.6L19.2 22zM9 8.6a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8z" />
      );
    case "artillery": // cañón con rueda
      return (
        <>
          <path d="M2.8 13.2 17.6 6.4l1.9 4.1L4.6 17.2z" />
          <path d="M17.4 5.3 21 3.7l1.6 3.6-3.6 1.6z" />
          <circle cx="9" cy="16.6" r="4.4" />
          <circle cx="9" cy="16.6" r="1.5" className="hueco" />
        </>
      );
    case "wild": // estrella
      return <path d="m12 2 2.9 6.6 7.1.6-5.4 4.7 1.6 7.1L12 17.3 5.8 21l1.6-7.1L2 9.2l7.1-.6z" />;
  }
}

export interface CartaProps {
  carta: Card;
  nombreTerritorio: string | null;
  silueta: SiluetaCarta | undefined;
  /** Color CSS del jugador si el territorio es suyo (null si no). */
  colorPropio: string | null;
  elegida?: boolean;
  /** Este territorio recibe el +2 del canje. */
  bono?: boolean;
  onClick?: () => void;
}

export function Carta({
  carta,
  nombreTerritorio,
  silueta,
  colorPropio,
  elegida = false,
  bono = false,
  onClick,
}: CartaProps) {
  const u = UNIDAD[carta.symbol];
  const etiqueta = nombreTerritorio ? `${u.nombre} · ${nombreTerritorio}` : u.nombre;
  const contenido = (
    <>
      <span className="carta-unidad" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <Icono simbolo={carta.symbol} />
        </svg>
      </span>
      <span className="carta-figura" aria-hidden="true">
        {silueta ? (
          <svg
            viewBox={silueta.caja.map((v, i) => (i < 2 ? v - 6 : v + 12)).join(" ")}
            preserveAspectRatio="xMidYMid meet"
          >
            <path d={silueta.d} style={colorPropio ? { fill: colorPropio } : undefined} />
          </svg>
        ) : carta.symbol === "wild" ? (
          <svg viewBox="0 0 24 24" className="carta-figura-comodin">
            <Icono simbolo="wild" />
          </svg>
        ) : null}
      </span>
      <span className="carta-nombre">{nombreTerritorio ?? u.nombre}</span>
      {bono && (
        <span className="carta-bono" aria-hidden="true">
          +2
        </span>
      )}
    </>
  );
  const clase = `carta-juego carta-${u.clase}${elegida ? " elegida" : ""}${colorPropio ? " propia" : ""}`;
  return onClick ? (
    <button
      type="button"
      className={clase}
      aria-pressed={elegida}
      aria-label={etiqueta}
      onClick={onClick}
    >
      {contenido}
    </button>
  ) : (
    <div className={clase} role="img" aria-label={etiqueta}>
      {contenido}
    </div>
  );
}
