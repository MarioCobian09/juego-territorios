import { useEffect, useState } from "react";
import type { Card, CardId, TerritoryId } from "@territorios/shared";
import { accionesDe, candidatosBono } from "../../flujo/paso";
import type { EventoUI } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { infoColor } from "../colores";
import { Carta } from "./cartas/Carta";
import { useSiluetasCartas } from "./cartas/siluetasCartas";
import type { Nombres } from "./textos";

/** Color del jugador que mira si el territorio de la carta es suyo (da +2 al canjear). */
function colorSiEsMio(vista: Vista, c: Card): string | null {
  if (c.territory === null || vista.publico.territories[c.territory]?.owner !== vista.yo)
    return null;
  const yo = vista.publico.players[vista.yo];
  return yo ? infoColor(yo.color).css : null;
}

/** Las cartas del jugador que mira (nunca las de otro). */
export function PanelCartas({ vista, nombres }: { vista: Vista; nombres: Nombres }) {
  const siluetas = useSiluetasCartas(vista.publico.config.mapId);
  const valor = vista.ayudas.valorCanje(vista.publico.tradesCount);
  return (
    <section className="panel-lateral panel-cartas" aria-label="Mis cartas">
      <h2>Mis cartas</h2>
      {vista.mano.length === 0 ? (
        <p className="detalle">
          No tienes cartas. Se roba una al conquistar un territorio en tu turno.
        </p>
      ) : (
        <>
          <ul className="lista-plana mano-cartas">
            {vista.mano.map((c) => (
              <li key={c.id}>
                <Carta
                  carta={c}
                  nombreTerritorio={c.territory ? nombres.territorio(c.territory) : null}
                  silueta={c.territory ? siluetas.get(c.territory) : undefined}
                  colorPropio={colorSiEsMio(vista, c)}
                />
              </li>
            ))}
          </ul>
          <p className="detalle">
            Tres iguales o una de cada tipo (el comodín vale por cualquiera) se canjean por{" "}
            <strong>{valor} ejércitos</strong>. Las de territorios tuyos (en color) dan +2 en ese
            territorio.
          </p>
        </>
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
  const candidatos = candidatosBono(vista, sel);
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

  // Intro canjea (si el grupo es válido).
  useEffect(() => {
    registrarPrincipal(valida ? canjear : null);
    return () => registrarPrincipal(null);
  });
  const siluetas = useSiluetasCartas(vista.publico.config.mapId);
  const valor = vista.ayudas.valorCanje(vista.publico.tradesCount);
  // Si hay un grupo válido, el botón de canjear aparece con un pequeño salto.
  const [listo, setListo] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setListo(valida));
    return () => cancelAnimationFrame(id);
  }, [valida]);

  return (
    <div className="canje bandeja-cartas">
      <p className="bandeja-titulo">
        {valida ? (
          <>
            Canjea por <strong>{valor} ejércitos</strong>
            {bonoActual !== undefined && <> y +2 en {nombres.territorio(bonoActual)}</>}
          </>
        ) : obligatorio ? (
          "Tienes demasiadas cartas: elige 3 para canjear"
        ) : (
          <>
            Elige 3 cartas para canjear por <strong>{valor} ejércitos</strong>
          </>
        )}
      </p>
      <ul className="lista-plana cartas-canje">
        {vista.mano.map((c) => (
          <li key={c.id}>
            <Carta
              carta={c}
              nombreTerritorio={c.territory ? nombres.territorio(c.territory) : null}
              silueta={c.territory ? siluetas.get(c.territory) : undefined}
              colorPropio={colorSiEsMio(vista, c)}
              elegida={sel.includes(c.id)}
              bono={c.territory !== null && c.territory === bonoActual}
              onClick={() => alternar(c.id)}
            />
            {/* Varias cartas propias elegidas: tocar su «+2» elige dónde va el bono. */}
            {candidatos.length > 1 &&
              c.territory !== null &&
              c.territory !== bonoActual &&
              candidatos.includes(c.territory) && (
                <button
                  type="button"
                  className="carta-bono-elegir"
                  aria-hidden="true"
                  tabIndex={-1}
                  onClick={() => setBono(c.territory)}
                >
                  +2
                </button>
              )}
          </li>
        ))}
      </ul>
      {candidatos.length > 0 && (
        <fieldset className="bono solo-lector">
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
      <button
        type="button"
        className={`bandeja-canjear${listo && valida ? " visible" : ""}`}
        aria-label="Canjear"
        disabled={!valida}
        onClick={canjear}
      >
        <span aria-hidden="true">✓</span>
        <span className="bandeja-canjear-n" aria-hidden="true">
          +{valor}
        </span>
      </button>
      {!obligatorio && (
        <button
          type="button"
          className="bandeja-cerrar"
          aria-label="Ahora no"
          title="Ahora no"
          onClick={() => despachar({ tipo: "ahoraNo" })}
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
    </div>
  );
}
