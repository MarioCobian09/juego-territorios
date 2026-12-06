import { useState } from "react";
import type { CardId, TerritoryId } from "@territorios/shared";
import { accionesDe } from "../../flujo/paso";
import type { EventoUI } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { BotonPrincipal } from "./BotonPrincipal";
import { nombreCarta, type Nombres } from "./textos";

/** Las cartas del jugador que mira (nunca las de otro). */
export function PanelCartas({ vista, nombres }: { vista: Vista; nombres: Nombres }) {
  return (
    <section className="panel-lateral" aria-label="Mis cartas">
      <h2>Mis cartas</h2>
      {vista.mano.length === 0 ? (
        <p className="detalle">No tienes cartas. Se roba una al conquistar un territorio en tu turno.</p>
      ) : (
        <ul className="lista-plana">
          {vista.mano.map((c) => (
            <li key={c.id} className="carta">
              {nombreCarta(c, nombres)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export interface CanjeCartasProps {
  vista: Vista;
  nombres: Nombres;
  obligatorio: boolean;
  despachar(e: EventoUI): void;
  /** Registra (o quita) el manejador de `Intro`: el del botón «Canjear». */
  registrarPrincipal(f: (() => void) | null): void;
}

const clave = (ids: readonly string[]) => [...ids].sort().join("|");

/**
 * Canje de cartas (SPEC-UX-001 §4.3): las cartas del jugador, con el mejor grupo preseleccionado
 * y el territorio del bono +2 sugerido. Solo se puede canjear un grupo que el motor acepte.
 */
export function CanjeCartas({
  vista,
  nombres,
  obligatorio,
  despachar,
  registrarPrincipal,
}: CanjeCartasProps) {
  const sugerido = vista.ayudas.canje();
  const [sel, setSel] = useState<CardId[]>(() => (sugerido ? [...sugerido.cartas] : []));
  const [bono, setBono] = useState<TerritoryId | null>(sugerido?.territorioBono ?? null);

  const validos = accionesDe(vista, "TRADE_CARDS");
  const valida = sel.length === 3 && validos.some((a) => clave(a.cardIds) === clave(sel));
  const candidatos = vista.mano
    .filter((c) => sel.includes(c.id) && c.territory !== null)
    .map((c) => c.territory as TerritoryId)
    .filter((t) => vista.publico.territories[t]?.owner === vista.yo);
  const bonoActual =
    bono !== null && candidatos.includes(bono) ? bono : (candidatos[0] ?? undefined);

  const alternar = (id: CardId) => {
    setBono(null);
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 3 ? [...s, id] : s));
  };
  const canjear = () => {
    if (!valida) return;
    const cartas = sel as [CardId, CardId, CardId];
    despachar(
      bonoActual === undefined
        ? { tipo: "canjear", cartas }
        : { tipo: "canjear", cartas, territorioBono: bonoActual },
    );
  };

  return (
    <div className="canje">
      <p>
        {obligatorio
          ? "Tienes demasiadas cartas: debes canjear un grupo antes de seguir."
          : "Elige 3 cartas para canjearlas por ejércitos."}
      </p>
      <ul className="lista-plana cartas-canje">
        {vista.mano.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`boton carta-boton${sel.includes(c.id) ? " elegida" : ""}`}
              aria-pressed={sel.includes(c.id)}
              onClick={() => alternar(c.id)}
            >
              {nombreCarta(c, nombres)}
            </button>
          </li>
        ))}
      </ul>
      {candidatos.length > 0 && (
        <fieldset className="bono">
          <legend>Territorio con +2 ejércitos</legend>
          {candidatos.map((t) => (
            <label key={t} className="casilla">
              <input
                type="radio"
                name="bono"
                checked={bonoActual === t}
                onChange={() => setBono(t)}
              />
              <span>{nombres.territorio(t)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="acciones-fila">
        <BotonPrincipal
          texto="Canjear"
          onClick={canjear}
          deshabilitado={!valida}
          registrar={registrarPrincipal}
        />
        {!obligatorio && (
          <button type="button" className="boton" onClick={() => despachar({ tipo: "ahoraNo" })}>
            Ahora no
          </button>
        )}
      </div>
    </div>
  );
}
