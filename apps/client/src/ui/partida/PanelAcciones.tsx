import { accionesDe, enFaseRefuerzo, objetivosColocar, objetivosNeutrales } from "../../flujo/paso";
import type { EstadoUI, EventoUI, Paso } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { infoColor } from "../colores";
import { BotonPrincipal } from "./BotonPrincipal";
import { PanelAtaque } from "./PanelAtaque";
import { AvisoEliminacion, PanelConquista } from "./PanelConquista";
import { PanelDefensa } from "./PanelDefensa";
import { PanelMover } from "./PanelMover";
import type { AtaqueRecibido, Eliminacion, ResumenTirada } from "./resumen";
import { CanjeCartas } from "./PanelCartas";
import { RuedaAjuste } from "./RuedaAjuste";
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
  /** Lo que acaba de pasar y el panel muestra (todo público). */
  extras?: ExtrasPanel;
}

export interface ExtrasPanel {
  /** Resultado de la última tirada del jugador en este turno. */
  tirada: ResumenTirada | null;
  /** Eliminación hecha en el turno (conquista y canje obligatorio posterior). */
  eliminacion: Eliminacion | null;
  /** Eliminación hecha con la conquista pendiente. */
  eliminacionConquista: Eliminacion | null;
  /** El defensor: de dónde le atacan. */
  ataqueRecibido: AtaqueRecibido | null;
  /** El jugador robó una carta al terminar su turno (no se dice cuál). */
  cartaRobada: boolean;
}

const SIN_EXTRAS: ExtrasPanel = {
  tirada: null,
  eliminacion: null,
  eliminacionConquista: null,
  ataqueRecibido: null,
  cartaRobada: false,
};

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
  extras = SIN_EXTRAS,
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
      const colocado =
        sel === null ? 0 : esNeutral ? (ui.neutrales[sel] ?? 0) : (ui.pendientes[sel] ?? 0);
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
              <RuedaAjuste
                puedeSubir={quedan > 0}
                puedeBajar={colocado > 0}
                onSubir={() => despachar({ tipo: "sumar", id: sel })}
                onBajar={() => despachar({ tipo: "restar", id: sel })}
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
              <button
                type="button"
                className="boton"
                onClick={() => despachar({ tipo: "sugerir" })}
              >
                Sugerir
              </button>
            )}
            {puedeCanjear && (
              <button
                type="button"
                className="boton"
                onClick={() => despachar({ tipo: "abrirCanje" })}
              >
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
          {extras.cartaRobada && (
            <p className="aviso" role="status">
              Robaste una carta.
            </p>
          )}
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
          <ul className="calculo" aria-hidden="true">
            {[
              { texto: "Territorios", n: d.territorios },
              ...d.continentes.map((x) => ({ texto: nombres.continente(x.id), n: x.bono })),
              ...(d.canje > 0 ? [{ texto: "Canje", n: d.canje }] : []),
            ].map((f, i) => (
              <li key={f.texto} style={{ animationDelay: `${0.25 + i * 0.45}s` }}>
                <span>{f.texto}</span> <strong>+{f.n}</strong>
              </li>
            ))}
          </ul>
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
          {paso.obligatorio && extras.eliminacion && (
            <AvisoEliminacion eliminacion={extras.eliminacion} vista={vista} />
          )}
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
          {extras.cartaRobada && (
            <p className="aviso" role="status">
              Robaste una carta.
            </p>
          )}
          <h2 className="panel-titulo">{esperaA ? `Espera a ${esperaA}` : "Espera tu turno"}</h2>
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
    case "ataque-menu":
    case "ataque-origen":
    case "ataque-destino":
    case "ataque-opciones":
      return (
        <PanelAtaque
          paso={paso}
          vista={vista}
          ui={ui}
          nombres={nombres}
          despachar={despachar}
          registrarPrincipal={registrarPrincipal}
          tirada={extras.tirada}
        />
      );
    case "defensa":
      return (
        <PanelDefensa
          vista={vista}
          nombres={nombres}
          despachar={despachar}
          registrarPrincipal={registrarPrincipal}
          ataque={extras.ataqueRecibido}
        />
      );
    case "conquista":
      return (
        <PanelConquista
          paso={paso}
          vista={vista}
          ui={ui}
          nombres={nombres}
          despachar={despachar}
          registrarPrincipal={registrarPrincipal}
          eliminacion={extras.eliminacionConquista}
          tirada={extras.tirada}
        />
      );
    case "mover-pregunta":
    case "mover-origen":
    case "mover-destino":
    case "mover-cantidad":
      return (
        <PanelMover
          paso={paso}
          vista={vista}
          ui={ui}
          nombres={nombres}
          despachar={despachar}
          registrarPrincipal={registrarPrincipal}
        />
      );
  }
}
