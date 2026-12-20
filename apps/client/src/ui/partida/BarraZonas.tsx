import type { ContinenteMapa } from "../../sesion/comun/continentes";
import type { Vista } from "../../sesion/tipos";
import { colorDeZona, loQueFalta } from "./zonas";
import "./zonas.css";

/** Franja de abajo en la vista de zonas: elegir zona y qué falta para su bono. */
export function BarraZonas({
  zonas,
  elegida,
  vista,
  alElegir,
  alDetalles,
  alCerrar,
}: {
  zonas: readonly ContinenteMapa[];
  elegida: string | null;
  vista: Vista;
  alElegir(id: string | null): void;
  alDetalles(): void;
  alCerrar(): void;
}) {
  const zona = zonas.find((z) => z.id === elegida) ?? null;
  const falta = zona ? loQueFalta(zona, vista) : null;
  return (
    <section className="barra-zonas" aria-label="Zonas con bono">
      <div className="zonas-texto" aria-live="polite">
        {zona && falta ? (
          <>
            <strong>
              {zona.nombre}: +{zona.bono} por turno
            </strong>
            <p>
              {falta.faltan.length === 0
                ? "¡Es tuya! No pierdas ninguno de sus territorios."
                : `Tienes ${falta.mios} de ${zona.territorios.length}. Te ${falta.faltan.length === 1 ? "falta" : "faltan"}:`}
            </p>
            {falta.faltan.length > 0 && (
              <ul className="zonas-faltan">
                {falta.faltan.map((f) => (
                  <li key={f.nombre} style={{ "--j": f.color } as React.CSSProperties}>
                    {f.nombre} <small>{f.dueno}</small>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p>Cada color es una zona. Toca una para ver qué territorios te faltan.</p>
        )}
      </div>
      <div className="zonas-fichas">
        {zonas.map((z, i) => (
          <button
            key={z.id}
            type="button"
            aria-pressed={z.id === elegida}
            style={{ "--z": colorDeZona(zonas, i) } as React.CSSProperties}
            onClick={() => alElegir(z.id === elegida ? null : z.id)}
          >
            {z.nombre} <b>+{z.bono}</b>
          </button>
        ))}
        <button type="button" onClick={alDetalles}>
          Tabla
        </button>
      </div>
      <button type="button" className="zonas-cerrar" aria-label="Cerrar zonas" onClick={alCerrar}>
        ✕
      </button>
    </section>
  );
}
