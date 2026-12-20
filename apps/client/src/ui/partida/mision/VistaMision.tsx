import type { MisionEnMapa } from "./misionMapa";
import "./mision.css";
import "../zonas.css";

/** Franja de abajo en la vista de misión: avance por parte y qué falta (el mapa enseña dónde). */
export function VistaMision({
  texto,
  info,
  elegida,
  cumplida,
  alElegir,
  alCerrar,
}: {
  texto: string;
  info: MisionEnMapa;
  elegida: string | null;
  cumplida: boolean;
  alElegir(id: string | null): void;
  alCerrar(): void;
}) {
  const parte = info.partes.find((p) => p.id === elegida) ?? null;
  return (
    <section className="barra-mision" aria-label="Misión">
      <h2>{texto}</h2>
      {cumplida && <p className="aviso">Misión cumplida.</p>}
      <div className="mision-partes">
        {info.partes.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === elegida}
            style={{ "--z": p.color } as React.CSSProperties}
            onClick={() => alElegir(p.id === elegida ? null : p.id)}
          >
            <span>
              {p.nombre}
              {p.opcional ? " (opcional)" : ""}
              {info.tipo !== "rival" && (
                <b>
                  {p.hechos}/{p.total}
                </b>
              )}
            </span>
            {info.tipo !== "rival" && (
              <i style={{ width: `${Math.min(100, (p.hechos / Math.max(1, p.total)) * 100)}%` }} />
            )}
          </button>
        ))}
      </div>
      {parte && parte.faltan.length > 0 && (
        <ul className="mision-faltan" aria-label="Lo que falta">
          {parte.faltan.map((f) => (
            <li key={f.id} style={{ "--j": f.color } as React.CSSProperties}>
              {f.nombre} <small>{f.dueno}</small>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="zonas-cerrar" aria-label="Cerrar" onClick={alCerrar}>
        ✕
      </button>
    </section>
  );
}
