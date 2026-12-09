import type { Vista } from "../../sesion/tipos";
import type { ResumenTirada } from "./resumen";
import { plural, type Nombres } from "./textos";

function Dados({ valores, etiqueta }: { valores: number[]; etiqueta: string }) {
  return (
    <span className="dados" role="img" aria-label={`${etiqueta}: ${valores.join(", ")}`}>
      {valores.map((v, i) => (
        <span key={i} className="dado" aria-hidden="true">
          {v}
        </span>
      ))}
    </span>
  );
}

export interface ResultadoTiradaProps {
  resumen: ResumenTirada;
  vista: Vista;
  nombres: Nombres;
  /** Solo la conquista y las bajas (sin los dados): para paneles que ya ocupan mucho. */
  compacto?: boolean;
}

/** Dados y bajas de la última tirada (o del último auto-ataque, con sus bajas sumadas). */
export function ResultadoTirada({
  resumen: r,
  vista,
  nombres,
  compacto = false,
}: ResultadoTiradaProps) {
  const dueno = vista.publico.territories[r.destino]?.owner;
  const defensor =
    dueno && dueno !== "neutral"
      ? (vista.publico.players[dueno]?.name ?? "el defensor")
      : "el defensor";
  return (
    <div className="resultado-tirada" role="status" aria-live="polite">
      {
        <div className={compacto ? "solo-lector" : undefined}>
          <p className="resultado-titulo">
            {r.tiradas === 1 ? "Resultado de la tirada" : `Resultado de ${r.tiradas} tiradas`}
          </p>
          <p className="resultado-dados">
            {r.tiradas > 1 ? "Última tirada: " : ""}
            Tus dados <Dados valores={r.dadosAtacante} etiqueta="Tus dados" /> contra{" "}
            <Dados valores={r.dadosDefensor} etiqueta="Dados del defensor" />
          </p>
        </div>
      }
      {r.conquistado && (
        <p className="resultado-conquista">¡Conquistaste {nombres.territorio(r.destino)}!</p>
      )}
      <p className="solo-lector">
        Bajas: tú{" "}
        {r.bajasAtacante === 0 ? "ninguna" : plural(r.bajasAtacante, "ejército", "ejércitos")};{" "}
        {defensor}{" "}
        {r.bajasDefensor === 0 ? "ninguna" : plural(r.bajasDefensor, "ejército", "ejércitos")}.
      </p>
      <p className="resultado-bajas" aria-hidden="true">
        {r.bajasAtacante === 0 ? "" : `Tú −${r.bajasAtacante}`}
        {r.bajasAtacante > 0 && r.bajasDefensor > 0 ? " · " : ""}
        {r.bajasDefensor === 0 ? "" : `${defensor} −${r.bajasDefensor}`}
      </p>
    </div>
  );
}
