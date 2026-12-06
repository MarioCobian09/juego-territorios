import type { Vista } from "../../sesion/tipos";
import { infoColor } from "../colores";
import type { Nombres } from "./textos";

export interface FichaTerritorioProps {
  id: string;
  vista: Vista;
  nombres: Nombres;
  /** Continente al que pertenece el territorio. */
  continente: string;
  onCerrar(): void;
}

/** Ficha al tocar un territorio sin acción en curso: nombre, dueño, ejércitos y continente. */
export function FichaTerritorio({
  id,
  vista,
  nombres,
  continente,
  onCerrar,
}: FichaTerritorioProps) {
  const t = vista.publico.territories[id];
  if (!t) return null;
  const dueno = t.owner === null ? "Sin dueño" : t.owner === "neutral" ? "Neutral" : null;
  const p = t.owner && t.owner !== "neutral" ? vista.publico.players[t.owner] : undefined;
  const c = p ? infoColor(p.color) : null;
  return (
    <section className="ficha" aria-label={`Ficha de ${nombres.territorio(id)}`}>
      <div>
        <strong>{nombres.territorio(id)}</strong>
        <span className="detalle">
          {" "}
          · {nombres.continente(continente)} ·{" "}
          {c && p ? (
            <span style={{ color: c.css }}>
              <span aria-hidden="true">{c.emblema}</span> {p.name}
            </span>
          ) : (
            dueno
          )}{" "}
          · {t.armies} {t.armies === 1 ? "ejército" : "ejércitos"}
        </span>
      </div>
      <button type="button" className="boton" onClick={onCerrar}>
        Cerrar
      </button>
    </section>
  );
}
