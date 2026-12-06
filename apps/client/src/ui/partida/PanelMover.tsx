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
  const cancelar = (
    <button type="button" className="boton" onClick={() => despachar({ tipo: "cancelar" })}>
      Cancelar
      <kbd className="pista" aria-hidden="true">
        Esc
      </kbd>
    </button>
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
                  texto="Sí, mover tropas"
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
          <h2 className="panel-titulo">¿De dónde salen las tropas?</h2>
          <p>Toca uno de tus territorios resaltados.</p>
          <div className="acciones-fila">{cancelar}</div>
        </>
      );
    case "mover-destino":
      return (
        <>
          <h2 className="panel-titulo">¿A dónde van?</h2>
          <p>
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
          <h2 className="panel-titulo">¿Cuántos ejércitos mueves?</h2>
          <p>
            De {nombres.territorio(paso.origen)} ({ejercitosDe(vista, paso.origen)}) a{" "}
            {nombres.territorio(paso.destino)} ({ejercitosDe(vista, paso.destino)}).
          </p>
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
          <div className="acciones-fila">
            <BotonPrincipal
              texto="Mover"
              onClick={() => despachar({ tipo: "confirmarMover" })}
              registrar={registrarPrincipal}
            />
            {cancelar}
          </div>
        </>
      );
    }
  }
}
