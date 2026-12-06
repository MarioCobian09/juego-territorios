import { accionesDe, enFaseRefuerzo, objetivosColocar, objetivosNeutrales } from "../../flujo/paso";
import type { EstadoUI, EventoUI, Paso } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { infoColor } from "../colores";
import { BotonPrincipal } from "./BotonPrincipal";
import { CanjeCartas } from "./PanelCartas";
import { Stepper } from "./Stepper";
import { plural, type Nombres } from "./textos";

export interface PanelAccionesProps {
  paso: Paso;
  vista: Vista;
  /** EstadoUI ya alineado con la vista. */
  ui: EstadoUI;
  nombres: Nombres;
  despachar(e: EventoUI): void;
  /** Registra el manejador de `Intro` (el del botón principal que se esté mostrando). */
  registrarPrincipal(f: (() => void) | null): void;
  /** A quién se espera cuando el jugador no tiene nada que hacer. */
  esperaA: string | null;
}

/** Panel de acciones (SPEC-UX-001 §3, §4): pregunta y botones grandes según el paso. */
export function PanelAcciones(props: PanelAccionesProps) {
  const { paso } = props;
  return (
    <section className="panel-acciones" aria-label="Acciones" data-paso={paso.tipo}>
      <Contenido {...props} />
    </section>
  );
}

function Contenido({
  paso,
  vista,
  ui,
  nombres,
  despachar,
  registrarPrincipal,
  esperaA,
}: PanelAccionesProps) {
  const toque = (id: string | null) => despachar({ tipo: "tocarTerritorio", id });

  switch (paso.tipo) {
    case "reclamar": {
      const sel = ui.seleccion;
      return (
        <>
          <h2 className="panel-titulo">Elige un territorio libre</h2>
          <p>
            {sel === null
              ? "Toca un territorio resaltado en el mapa."
              : `Has elegido ${nombres.territorio(sel)}.`}
          </p>
          <BotonPrincipal
            texto={sel === null ? "Reclamar" : `Reclamar ${nombres.territorio(sel)}`}
            deshabilitado={sel === null}
            onClick={() => despachar({ tipo: "confirmar" })}
            registrar={registrarPrincipal}
          />
        </>
      );
    }
    case "elegir-cuartel": {
      const sel = ui.seleccion;
      return (
        <>
          <h2 className="panel-titulo">Elige tu cuartel general</h2>
          <p>
            {sel === null
              ? "Toca uno de tus territorios. Tu elección es secreta."
              : `Has elegido ${nombres.territorio(sel)}.`}
          </p>
          <BotonPrincipal
            texto="Elegir cuartel"
            deshabilitado={sel === null}
            onClick={() => despachar({ tipo: "confirmar" })}
            registrar={registrarPrincipal}
          />
        </>
      );
    }
    case "colocar-inicial":
    case "refuerzo": {
      const inicial = paso.tipo === "colocar-inicial";
      const neutrales = inicial ? paso.neutrales : 0;
      const sel = ui.seleccion;
      const esNeutral = sel !== null && objetivosNeutrales(vista).includes(sel);
      const esPropio = sel !== null && objetivosColocar(vista).includes(sel);
      const colocado = sel === null ? 0 : esNeutral ? (ui.neutrales[sel] ?? 0) : (ui.pendientes[sel] ?? 0);
      const quedan = esNeutral ? neutrales : paso.faltan;
      const listo = paso.faltan === 0 && neutrales === 0;
      const puedeDeshacer = ui.historial.length > 0;
      const sugerencia = !inicial && vista.ayudas.refuerzos() !== null;
      const puedeCanjear = !inicial && accionesDe(vista, "TRADE_CARDS").length > 0;
      const reforzando = enFaseRefuerzo(vista);
      return (
        <>
          <h2 className="panel-titulo">
            {inicial ? "Coloca tus ejércitos iniciales" : "Refuerza tus territorios"}
          </h2>
          {sel === null && (
            <p>
              {paso.faltan > 0
                ? "Toca un territorio tuyo para colocar ejércitos."
                : neutrales > 0
                  ? "Toca territorios neutrales para colocar sus ejércitos."
                  : "No te queda nada por colocar."}
            </p>
          )}
          <p className="contador" aria-live="polite">
            Te quedan <strong>{paso.faltan}</strong> {paso.faltan === 1 ? "ejército" : "ejércitos"}
            {neutrales > 0 && (
              <>
                {" "}
                y <strong>{neutrales}</strong> {neutrales === 1 ? "neutral" : "neutrales"}
              </>
            )}
          </p>
          {sel !== null && (esPropio || esNeutral) && (
            <div className="colocar-sel">
              <span className="colocar-nombre">{nombres.territorio(sel)}</span>
              <Stepper
                etiqueta={`${esNeutral ? "Neutrales" : "Ejércitos"} en ${nombres.territorio(sel)}`}
                valor={colocado}
                min={0}
                max={colocado + quedan}
                onBajar={() => despachar({ tipo: "restar", id: sel })}
                onSubir={() => despachar({ tipo: "sumar", id: sel })}
                auxiliares={[
                  {
                    texto: "Todos aquí",
                    deshabilitado: quedan === 0,
                    onClick: () => despachar({ tipo: "todosAqui", id: sel }),
                  },
                ]}
              />
            </div>
          )}
          <div className="acciones-fila">
            <button
              type="button"
              className="boton"
              disabled={!puedeDeshacer}
              aria-keyshortcuts="Z"
              onClick={() => despachar({ tipo: "deshacer" })}
            >
              Deshacer
              <kbd className="pista" aria-hidden="true">
                Z
              </kbd>
            </button>
            {sugerencia && (
              <button type="button" className="boton" onClick={() => despachar({ tipo: "sugerir" })}>
                Sugerir
              </button>
            )}
            {puedeCanjear && (
              <button type="button" className="boton" onClick={() => despachar({ tipo: "abrirCanje" })}>
                Canjear cartas
              </button>
            )}
            {sel !== null && (esPropio || esNeutral) && (
              <button type="button" className="boton" onClick={() => toque(null)}>
                Quitar selección
                <kbd className="pista" aria-hidden="true">
                  Esc
                </kbd>
              </button>
            )}
            {listo && (
              <BotonPrincipal
                texto={inicial || !reforzando ? "Confirmar" : "Confirmar y atacar"}
                onClick={() => despachar({ tipo: "confirmar" })}
                registrar={registrarPrincipal}
              />
            )}
          </div>
        </>
      );
    }
    case "inicio-turno": {
      const d = paso.refuerzos;
      const yo = vista.publico.players[vista.yo];
      const c = yo ? infoColor(yo.color) : null;
      const partes = [
        `${d.territorios} por territorios`,
        ...d.continentes.map((x) => `${x.bono} por ${nombres.continente(x.id)}`),
        ...(d.canje > 0 ? [`${d.canje} por canje`] : []),
      ];
      return (
        <>
          <h2 className="panel-titulo">
            Tu turno
            {c && yo && (
              <>
                ,{" "}
                <span className="jugador-etiqueta" style={{ color: c.css }}>
                  <span aria-hidden="true">{c.emblema}</span> {yo.name}
                </span>
              </>
            )}
          </h2>
          <p>
            Recibes {plural(d.total, "ejército", "ejércitos")} ({partes.join(", ")}).
          </p>
          <BotonPrincipal
            texto="Empezar"
            onClick={() => despachar({ tipo: "empezarTurno" })}
            registrar={registrarPrincipal}
          />
        </>
      );
    }
    case "canje":
      return (
        <>
          <h2 className="panel-titulo">Canje de cartas</h2>
          <CanjeCartas
            key={vista.mano.map((c) => c.id).join(",")}
            vista={vista}
            nombres={nombres}
            obligatorio={paso.obligatorio}
            despachar={despachar}
            registrarPrincipal={registrarPrincipal}
          />
        </>
      );
    case "espera":
      return (
        <>
          <h2 className="panel-titulo">Espera tu turno</h2>
          <p>{esperaA ? `Está jugando ${esperaA}.` : "Esperando a los demás jugadores."}</p>
        </>
      );
    case "fin":
      return (
        <>
          <h2 className="panel-titulo">La partida ha terminado</h2>
          <p>Pasando a los resultados…</p>
        </>
      );
    default:
      return <PasoPendiente paso={paso} vista={vista} despachar={despachar} registrar={registrarPrincipal} />;
  }
}

/**
 * Panel genérico mínimo de los pasos de ataque, conquista, defensa y mover tropas: la Tarea 7
 * lo reemplaza. «Continuar» envía lo que el flujo permite para no dejar la partida atascada.
 */
function PasoPendiente({
  paso,
  vista,
  despachar,
  registrar,
}: {
  paso: Paso;
  vista: Vista;
  despachar(e: EventoUI): void;
  registrar(f: (() => void) | null): void;
}) {
  const continuar = (): void => {
    switch (paso.tipo) {
      case "ataque-menu":
      case "mover-pregunta":
        despachar({ tipo: "terminarTurno" });
        break;
      case "conquista":
        despachar({ tipo: "confirmarMover" });
        break;
      case "defensa": {
        const max = Math.max(0, ...accionesDe(vista, "DEFEND").map((a) => a.dice));
        if (max === 1 || max === 2) despachar({ tipo: "defender", dados: max });
        break;
      }
      default:
        despachar({ tipo: "cancelar" });
    }
  };
  return (
    <>
      <h2 className="panel-titulo">Siguiente paso</h2>
      <p>Este paso se completa en la siguiente tarea (pendiente: Tarea 7).</p>
      <BotonPrincipal texto="Continuar" onClick={continuar} registrar={registrar} />
    </>
  );
}
