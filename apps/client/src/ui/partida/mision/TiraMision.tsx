import type { MisionEnMapa } from "./misionMapa";
import "./mision.css";

/** Tira pequeña siempre a la vista con el avance; se anima cuando cambia y abre la vista. */
export function TiraMision({ info, alAbrir }: { info: MisionEnMapa; alAbrir(): void }) {
  const avance = info.partes
    .filter((p) => !p.opcional)
    .map((p) =>
      info.tipo === "rival"
        ? p.nombre.replace("Territorios de ", "Elimina a ")
        : `${p.nombre} ${p.hechos}/${p.total}`,
    )
    .join(" · ");
  return (
    <button
      type="button"
      className="tira-mision"
      onClick={alAbrir}
      aria-label={`Avance de tu objetivo: ${avance}`}
    >
      <span aria-hidden="true">🎯</span>
      <span key={avance} className="tira-avance">
        {avance}
      </span>
    </button>
  );
}
