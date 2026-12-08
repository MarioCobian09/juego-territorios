import { useState } from "react";
import type { GameEvent } from "@territorios/shared";
import type { Vista } from "../../sesion/tipos";
import { lineasRegistro } from "./resumen";
import type { Nombres } from "./textos";

export interface RegistroProps {
  eventos: readonly GameEvent[];
  vista: Vista;
  nombres: Nombres;
  /** El asiento de este dispositivo en una partida en línea: «Robaste una carta» al dueño de la mano. */
  yo?: string;
}

/** En pantallas anchas el registro empieza abierto; en celular, plegado. */
function abiertoPorDefecto(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(min-width: 900px)").matches
    : false;
}

/** Lista corta de lo último que pasó en la partida (no es el chat); plegable. */
export function Registro({ eventos, vista, nombres, yo }: RegistroProps) {
  const [abierto, setAbierto] = useState(abiertoPorDefecto);
  const lineas = lineasRegistro(
    eventos,
    {
      jugador: (id) =>
        id === "neutral" ? "Los neutrales" : (vista.publico.players[id]?.name ?? id),
      territorio: nombres.territorio,
      ...(yo !== undefined ? { yo } : {}),
    },
    8,
  );
  return (
    <section className="registro" aria-label="Registro">
      <button
        type="button"
        className="boton registro-boton"
        aria-expanded={abierto}
        onClick={() => setAbierto(!abierto)}
      >
        Registro ({lineas.length})
      </button>
      {abierto &&
        (lineas.length === 0 ? (
          <p className="detalle">Todavía no ha pasado nada.</p>
        ) : (
          <ol className="lista-plana registro-lista" reversed>
            {lineas.map((l, i) => (
              <li key={`${i}-${l}`}>{l}</li>
            ))}
          </ol>
        ))}
    </section>
  );
}
