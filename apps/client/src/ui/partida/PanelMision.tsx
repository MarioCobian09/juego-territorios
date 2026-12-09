import type { Vista } from "../../sesion/tipos";
import { describirMision, type Nombres } from "./textos";

/** La misión secreta del jugador que mira, con su progreso (que ya trae la Vista). */
export function PanelMision({ vista, nombres }: { vista: Vista; nombres: Nombres }) {
  return (
    <section className="panel-lateral" aria-label="Misión">
      <h2>Misión</h2>
      {vista.mision === null ? (
        <p className="detalle">
          {vista.publico.config.mode.type === "secret-missions"
            ? "Tu misión se te dará al empezar el primer turno."
            : "Este modo de juego no usa misiones secretas."}
        </p>
      ) : (
        <>
          <p>{describirMision(vista.mision, vista, nombres)}</p>
          {vista.progreso && (
            <ul className="lista-plana">
              {vista.progreso.parts.map((p) => (
                <li key={p.label}>
                  {p.label}: {p.current} de {p.target}
                </li>
              ))}
            </ul>
          )}
          {vista.progreso?.complete && <p className="aviso">Misión cumplida.</p>}
        </>
      )}
    </section>
  );
}
