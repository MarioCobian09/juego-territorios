import { accionesDe } from "../../flujo/paso";
import type { EventoUI } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { BotonPrincipal } from "./BotonPrincipal";
import type { AtaqueRecibido } from "./resumen";
import type { Nombres } from "./textos";
import { PilaDados } from "./PilaDados";

export interface PanelDefensaProps {
  vista: Vista;
  nombres: Nombres;
  despachar(e: EventoUI): void;
  registrarPrincipal(f: (() => void) | null): void;
  ataque: AtaqueRecibido | null;
}

/** El defensor elige cuántos dados tira (SPEC-UX-001 §4.5, `defender-chooses`). */
export function PanelDefensa({
  vista,
  nombres,
  despachar,
  registrarPrincipal,
  ataque,
}: PanelDefensaProps) {
  const opciones = accionesDe(vista, "DEFEND")
    .map((a) => a.dice)
    .filter((d): d is 1 | 2 => d === 1 || d === 2)
    .sort((a, b) => a - b);
  const maximo = opciones[opciones.length - 1];
  const defendido = vista.publico.pendingDefense?.territory ?? ataque?.hasta ?? null;
  return (
    <>
      <h2 className="panel-titulo">Te atacan: elige tus dados</h2>
      {ataque ? (
        <p>
          Atacan {nombres.territorio(ataque.hasta)} desde {nombres.territorio(ataque.desde)} con{" "}
          {ataque.dados} {ataque.dados === 1 ? "dado" : "dados"}.
        </p>
      ) : (
        defendido !== null && <p>Atacan {nombres.territorio(defendido)}.</p>
      )}
      {/* Una pila de dados por opción (la misma del ataque); el máximo es la acción principal. */}
      <div className="acciones-fila defensa-dados">
        {opciones.map((d) => {
          const contenido = (
            <>
              <PilaDados n={d} />
              <span>{d === 1 ? "1 dado" : "2 dados"}</span>
            </>
          );
          return d === maximo ? (
            <BotonPrincipal
              key={d}
              texto={contenido}
              nombre={d === 1 ? "1 dado" : "2 dados"}
              onClick={() => despachar({ tipo: "defender", dados: d })}
              registrar={registrarPrincipal}
            />
          ) : (
            <button
              key={d}
              type="button"
              className="boton"
              onClick={() => despachar({ tipo: "defender", dados: d })}
            >
              {contenido}
            </button>
          );
        })}
      </div>
    </>
  );
}
