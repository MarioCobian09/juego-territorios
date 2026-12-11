import { cantidadActual, limitesCantidad } from "../../flujo/paso";
import type { EstadoUI, EventoUI, Paso } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { BotonPrincipal } from "./BotonPrincipal";
import { ResultadoTirada } from "./ResultadoTirada";
import type { Eliminacion, ResumenTirada } from "./resumen";
import { Stepper } from "./Stepper";
import { plural, type Nombres } from "./textos";

export interface PanelConquistaProps {
  paso: Extract<Paso, { tipo: "conquista" }>;
  vista: Vista;
  ui: EstadoUI;
  nombres: Nombres;
  despachar(e: EventoUI): void;
  registrarPrincipal(f: (() => void) | null): void;
  /** Jugador eliminado con esta conquista, si lo hubo. */
  eliminacion: Eliminacion | null;
  /** Resultado de la tirada que conquistó el territorio. */
  tirada: ResumenTirada | null;
}

/** Aviso de eliminación: quién cae y cuántas cartas se heredan (solo el número, nunca cuáles). */
export function AvisoEliminacion({
  eliminacion,
  vista,
}: {
  eliminacion: Eliminacion;
  vista: Vista;
}) {
  const nombre = vista.publico.players[eliminacion.jugador]?.name ?? "un jugador";
  return (
    <p className="aviso" role="status">
      Eliminaste a <strong>{nombre}</strong>.{" "}
      {eliminacion.cartas > 0
        ? `Heredas ${plural(eliminacion.cartas, "carta", "cartas")} suyas.`
        : "No tenía cartas."}
    </p>
  );
}

/** «¿Cuántos ejércitos mueves?» tras conquistar un territorio (SPEC-UX-001 §4.5). */
export function PanelConquista({
  paso,
  vista,
  ui,
  nombres,
  despachar,
  registrarPrincipal,
  eliminacion,
  tirada,
}: PanelConquistaProps) {
  const pendiente = vista.publico.pendingConquestMove;
  const cantidad = cantidadActual(paso, ui, vista) ?? paso.minimo;
  const lim = limitesCantidad(paso, vista) ?? { min: paso.minimo, max: paso.maximo };
  const fijo = lim.min === lim.max;
  return (
    <>
      {tirada && (
        <div className="oculto-en-mapa">
          <ResultadoTirada resumen={tirada} vista={vista} nombres={nombres} compacto />
        </div>
      )}
      {eliminacion && <AvisoEliminacion eliminacion={eliminacion} vista={vista} />}
      <h2 className="panel-titulo oculto-en-mapa">¿Cuántos ejércitos mueves?</h2>
      {pendiente && (
        <p className="oculto-en-mapa">
          Pasas tropas de {nombres.territorio(pendiente.from)} a {nombres.territorio(pendiente.to)}.
        </p>
      )}
      {/* El reparto se hace con − / + sobre el territorio conquistado; esto, para lectores. */}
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
              texto: `Mínimo ${lim.min}`,
              deshabilitado: fijo,
              onClick: () => despachar({ tipo: "moverMinimo" }),
            },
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
      {/* Se confirma con el ✓ junto al − / + del territorio; este botón queda para teclado y lectores. */}
      <div className="acciones-fila oculto-en-mapa">
        <BotonPrincipal
          texto="Mover"
          onClick={() => despachar({ tipo: "confirmarMover" })}
          registrar={registrarPrincipal}
        />
      </div>
    </>
  );
}
