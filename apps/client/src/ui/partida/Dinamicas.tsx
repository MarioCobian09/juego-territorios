// Botones de las dinámicas de mapa (ADR-0043): tirar la bomba del arsenal y blindar un territorio.
// Solo salen cuando las reglas lo permiten; al pulsar se elige el objetivo en una lista.
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Action } from "@territorios/shared";
import type { Vista } from "../../sesion/tipos";
import { IconoHud } from "../iconos/IconoHud";
import type { Nombres } from "./textos";
import "./dinamicas.css";

const TIPOS = {
  BOMB: {
    nombre: "Bomba",
    icono: "bomba",
    titulo: "¿Dónde cae la bomba?",
    detalle: "Quita la mitad de los ejércitos de un enemigo vecino a tus tierras.",
  },
  SHIELD: {
    nombre: "Blindar",
    icono: "escudo",
    titulo: "¿Qué territorio blindas?",
    detalle: "Hasta tu próximo turno, quien lo defienda suma 1 a cada dado.",
  },
} as const;

type Tipo = keyof typeof TIPOS;

export function Dinamicas({
  vista,
  nombres,
  alElegir,
}: {
  vista: Vista;
  nombres: Nombres;
  alElegir(accion: Action): void;
}) {
  const [abierto, setAbierto] = useState<Tipo | null>(null);
  const objetivos = (tipo: Tipo) =>
    vista.acciones.flatMap((a) => (a.type === tipo ? [a.territory] : []));
  const disponibles = (Object.keys(TIPOS) as Tipo[]).filter((t) => objetivos(t).length > 0);
  const tipo = abierto !== null && disponibles.includes(abierto) ? abierto : null;
  const ejercitos = (t: string) => vista.publico.territories[t]?.armies ?? 0;
  return (
    <>
      {disponibles.map((t) => (
        <button
          key={t}
          type="button"
          className="hud-boton cuadrado dinamica"
          aria-label={TIPOS[t].nombre}
          title={TIPOS[t].nombre}
          aria-pressed={tipo === t}
          onClick={() => setAbierto(tipo === t ? null : t)}
        >
          <IconoHud nombre={TIPOS[t].icono} activo={tipo === t} />
        </button>
      ))}
      {tipo !== null &&
        createPortal(
          <div className="dinamica-velo" onClick={() => setAbierto(null)}>
            <section
              className="dinamica-hoja"
              role="dialog"
              aria-label={TIPOS[tipo].titulo}
              onClick={(e) => e.stopPropagation()}
            >
              <h2>{TIPOS[tipo].titulo}</h2>
              <p>{TIPOS[tipo].detalle}</p>
              <ul>
                {objetivos(tipo)
                  .sort((a, b) => ejercitos(b) - ejercitos(a))
                  .map((t) => (
                    <li key={t}>
                      <button
                        type="button"
                        className="boton"
                        onClick={() => {
                          setAbierto(null);
                          alElegir({ type: tipo, territory: t });
                        }}
                      >
                        {nombres.territorio(t)} <strong>{ejercitos(t)}</strong>
                      </button>
                    </li>
                  ))}
              </ul>
              <button type="button" className="boton" onClick={() => setAbierto(null)}>
                Cancelar
              </button>
            </section>
          </div>,
          document.body,
        )}
    </>
  );
}
