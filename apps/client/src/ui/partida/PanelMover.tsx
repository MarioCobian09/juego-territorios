import { cantidadActual, limitesCantidad } from "../../flujo/paso";
import type { EstadoUI, EventoUI, Paso } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { BotonPrincipal } from "./BotonPrincipal";
import { Stepper } from "./Stepper";
import type { Nombres } from "./textos";

export interface PanelMoverProps {
  paso: Extract<
    Paso,
    { tipo: "mover-pregunta" | "mover-origen" | "mover-destino" | "mover-cantidad" }
  >;
  vista: Vista;
  ui: EstadoUI;
  nombres: Nombres;
  despachar(e: EventoUI): void;
  registrarPrincipal(f: (() => void) | null): void;
}

const ejercitosDe = (vista: Vista, t: string): number => vista.publico.territories[t]?.armies ?? 0;

/** Mover tropas (SPEC-UX-001 §4.6): pregunta, origen, destino, cantidad y fin de turno. */
export function PanelMover({
  paso,
  vista,
  ui,
  nombres,
  despachar,
  registrarPrincipal,
}: PanelMoverProps) {
  // Al mover no hace falta «Cancelar» en pantalla (tocar fuera o Esc deshacen la elección; queda para
  // lectores); en su lugar, «Terminar turno» por si el jugador decide no mover.
  const cancelar = (
    <>
      <button
        type="button"
        className="boton oculto-en-mapa"
        onClick={() => despachar({ tipo: "cancelar" })}
      >
        Cancelar
        <kbd className="pista" aria-hidden="true">
          Esc
        </kbd>
      </button>
      <button
        type="button"
        className="boton boton-terminar-turno"
        onClick={() => despachar({ tipo: "terminarTurno" })}
      >
        Terminar turno
      </button>
    </>
  );
  switch (paso.tipo) {
    case "mover-pregunta":
      return (
        <>
          <h2 className="panel-titulo">¿Quieres mover tropas?</h2>
          {!paso.puedeMover && <p>No hay movimientos posibles.</p>}
          <p className="detalle">Solo se permite un movimiento por turno.</p>
          <div className="acciones-fila">
            {paso.puedeMover ? (
              <>
                <BotonPrincipal
                  texto="Sí"
                  onClick={() => despachar({ tipo: "elegirMoverTropas" })}
                  registrar={registrarPrincipal}
                />
                <button
                  type="button"
                  className="boton"
                  onClick={() => despachar({ tipo: "terminarTurno" })}
                >
                  Terminar turno
                </button>
              </>
            ) : (
              <BotonPrincipal
                texto="Terminar turno"
                onClick={() => despachar({ tipo: "terminarTurno" })}
                registrar={registrarPrincipal}
              />
            )}
          </div>
        </>
      );
    case "mover-origen":
      return (
        <>
          {/* Sin textos en pantalla (el mapa ya lo dice): quedan para lectores. */}
          <h2 className="panel-titulo oculto-en-mapa">¿De dónde salen las tropas?</h2>
          <p className="oculto-en-mapa">Toca uno de tus territorios resaltados.</p>
          <div className="acciones-fila">{cancelar}</div>
        </>
      );
    case "mover-destino":
      return (
        <>
          <h2 className="panel-titulo oculto-en-mapa">¿A dónde van?</h2>
          <p className="oculto-en-mapa">
            Salen de {nombres.territorio(paso.origen)} ({ejercitosDe(vista, paso.origen)}). Toca un
            territorio tuyo conectado.
          </p>
          <div className="acciones-fila">{cancelar}</div>
        </>
      );
    case "mover-cantidad": {
      const lim = limitesCantidad(paso, vista) ?? { min: 1, max: 1 };
      const cantidad = cantidadActual(paso, ui, vista) ?? lim.min;
      const fijo = lim.min === lim.max;
      return (
        <>
          {/* La cantidad se elige con − / + / ✓ sobre el destino; esto, para lectores y teclado. */}
          <h2 className="panel-titulo oculto-en-mapa">¿Cuántos ejércitos mueves?</h2>
          <p className="oculto-en-mapa">
            De {nombres.territorio(paso.origen)} ({ejercitosDe(vista, paso.origen)}) a{" "}
            {nombres.territorio(paso.destino)} ({ejercitosDe(vista, paso.destino)}).
          </p>
          <div className="oculto-en-mapa">
            <Stepper
              etiqueta="Ejércitos a mover"
              valor={cantidad}
              min={lim.min}
              max={lim.max}
              onBajar={() => despachar({ tipo: "elegirCantidad", n: cantidad - 1 })}
              onSubir={() => despachar({ tipo: "elegirCantidad", n: cantidad + 1 })}
              auxiliares={[
                {
                  texto: "La mitad",
                  deshabilitado: fijo,
                  onClick: () => despachar({ tipo: "moverMitad" }),
                },
                {
                  texto: "Todos menos 1",
                  deshabilitado: fijo,
                  onClick: () => despachar({ tipo: "moverTodosMenosUno" }),
                },
              ]}
            />
          </div>
          <div className="acciones-fila">
            <span className="oculto-en-mapa">
              <BotonPrincipal
                texto="Mover"
                onClick={() => despachar({ tipo: "confirmarMover" })}
                registrar={registrarPrincipal}
              />
            </span>
            {cancelar}
          </div>
        </>
      );
    }
  }
}
