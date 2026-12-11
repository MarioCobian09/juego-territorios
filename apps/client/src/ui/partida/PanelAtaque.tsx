import { accionesDe, dadosActuales, dadosMaximos, pararActual } from "../../flujo/paso";
import type { EventoUI, Paso } from "../../flujo/tipos";
import type { Vista } from "../../sesion/tipos";
import { BotonPrincipal } from "./BotonPrincipal";
import { ResultadoTirada } from "./ResultadoTirada";
import type { ResumenTirada } from "./resumen";
import { Stepper } from "./Stepper";
import type { Nombres } from "./textos";
import type { EstadoUI } from "../../flujo/tipos";

export interface PanelAtaqueProps {
  paso: Extract<
    Paso,
    { tipo: "ataque-menu" | "ataque-origen" | "ataque-destino" | "ataque-opciones" }
  >;
  vista: Vista;
  ui: EstadoUI;
  nombres: Nombres;
  despachar(e: EventoUI): void;
  registrarPrincipal(f: (() => void) | null): void;
  /** Resultado de la última tirada de este turno, si lo hay. */
  tirada: ResumenTirada | null;
}

const ejercitosDe = (vista: Vista, t: string): number => vista.publico.territories[t]?.armies ?? 0;

/** Panel de ataque (SPEC-UX-001 §4.5): menú, elección de origen y destino y opciones de tirada. */
export function PanelAtaque({
  paso,
  vista,
  ui,
  nombres,
  despachar,
  registrarPrincipal,
  tirada,
}: PanelAtaqueProps) {
  // El resultado ya lo cuentan los dados: en pantalla no se repite (queda para lectores).
  const resultado = tirada ? (
    <div className="oculto-en-mapa">
      <ResultadoTirada resumen={tirada} vista={vista} nombres={nombres} compacto />
    </div>
  ) : null;
  const cancelar = (
    <button
      type="button"
      className={`boton boton-cancelar${paso.tipo === "ataque-opciones" ? "" : " oculto-en-mapa"}`}
      aria-label="Cancelar"
      title="Cancelar"
      onClick={() => despachar({ tipo: "cancelar" })}
    >
      <span aria-hidden="true">✕</span>
      <kbd className="pista" aria-hidden="true">
        Esc
      </kbd>
    </button>
  );

  switch (paso.tipo) {
    case "ataque-menu": {
      const terminar = (principal: boolean) =>
        principal ? (
          <BotonPrincipal
            texto="Terminar turno"
            onClick={() => despachar({ tipo: "terminarTurno" })}
            registrar={registrarPrincipal}
          />
        ) : (
          <button
            type="button"
            className="boton"
            onClick={() => despachar({ tipo: "terminarTurno" })}
          >
            Terminar turno
          </button>
        );
      const mover = (principal: boolean) =>
        principal ? (
          <BotonPrincipal
            texto="Mover tropas"
            onClick={() => despachar({ tipo: "elegirMoverTropas" })}
            registrar={registrarPrincipal}
          />
        ) : (
          <button
            type="button"
            className="boton"
            onClick={() => despachar({ tipo: "elegirMoverTropas" })}
          >
            Mover tropas
          </button>
        );
      return (
        <>
          {resultado}
          <p className="pista-ataque oculto-en-mapa">
            {paso.puedeAtacar
              ? "Toca uno de tus territorios para atacar"
              : "No hay ataques posibles"}
          </p>
          {/* Respaldo accesible (y de las pruebas): en pantalla el avance va en la barra de arriba. */}
          <h2 className="panel-titulo oculto-en-mapa">¿Qué quieres hacer?</h2>
          {!paso.puedeAtacar && (
            <p className="oculto-en-mapa">
              No hay ningún ataque posible.{" "}
              {paso.puedeMover
                ? "Puedes mover tropas o terminar tu turno."
                : "Puedes terminar tu turno."}
            </p>
          )}
          <div className="acciones-fila oculto-en-mapa">
            {paso.puedeAtacar && (
              <BotonPrincipal
                texto="Atacar"
                onClick={() => despachar({ tipo: "elegirAtacar" })}
                registrar={registrarPrincipal}
              />
            )}
            {paso.puedeMover && mover(!paso.puedeAtacar)}
            {terminar(!paso.puedeAtacar && !paso.puedeMover)}
          </div>
        </>
      );
    }
    case "ataque-origen":
      return (
        <>
          {resultado}
          <h2 className="panel-titulo oculto-en-mapa">¿Desde dónde atacas?</h2>
          <p className="oculto-en-mapa">Toca uno de tus territorios.</p>
          <div className="acciones-fila">{cancelar}</div>
        </>
      );
    case "ataque-destino":
      return (
        <>
          {resultado}
          <h2 className="panel-titulo oculto-en-mapa">¿A quién atacas?</h2>
          <p className="oculto-en-mapa">Toca el territorio enemigo.</p>
          <div className="acciones-fila">{cancelar}</div>
        </>
      );
    case "ataque-opciones": {
      const { origen, destino } = paso;
      const maxDados = dadosMaximos(vista, origen, destino);
      const dados = dadosActuales(paso, ui, vista);
      const sugerido = vista.ayudas.dados(origen);
      const parar = pararActual(paso, ui, vista) ?? 1;
      const limiteParar = Math.max(1, ejercitosDe(vista, origen) - 1);
      const auto = accionesDe(vista, "AUTO_ATTACK").some(
        (a) => a.from === origen && a.to === destino,
      );
      return (
        <>
          {resultado}
          <h2 className="panel-titulo ataque-objetivo oculto-en-mapa">
            {nombres.territorio(origen)} ({ejercitosDe(vista, origen)}){" "}
            <span aria-hidden="true">──►</span>
            <span className="solo-lector"> ataca a </span> {nombres.territorio(destino)} (
            {ejercitosDe(vista, destino)})
          </h2>
          <p className="solo-lector">
            Probabilidad de conquista:{" "}
            <strong>{Math.round(vista.ayudas.probabilidad(origen, destino) * 100)} %</strong>
          </p>
          <div
            className="dados-elegir oculto-en-mapa"
            role="group"
            aria-label="Dados con los que atacas"
          >
            <span>Dados:</span>
            {[1, 2, 3].map((n) => (
              <button
                key={n}
                type="button"
                className="boton dado-boton"
                aria-pressed={dados === n}
                aria-label={`${n} ${n === 1 ? "dado" : "dados"}${sugerido === n ? " (sugerido)" : ""}`}
                disabled={n > maxDados}
                onClick={() => despachar({ tipo: "elegirDados", dados: n as 1 | 2 | 3 })}
              >
                {n}
                {sugerido === n && <span className="sugerido"> · sugerido</span>}
              </button>
            ))}
          </div>
          {/* Dados con ilustración y flechas (ratón y táctil; los botones 1-2-3 son el respaldo),
              con «¡Atacar!» al lado. */}
          <div className="acciones-fila fila-ataque">
            {/* Selector compacto: una pila de dados; el de delante muestra en su cara cuántos se
                tiran (1, 2 o 3 puntos). Tocar la pila pasa al siguiente (1 → 2 → 3 → 1). */}
            <div className="selector-pila" aria-hidden="true">
              <button
                type="button"
                className="flecha-dados"
                tabIndex={-1}
                disabled={dados === null || dados <= 1}
                onClick={() =>
                  dados && despachar({ tipo: "elegirDados", dados: (dados - 1) as 1 | 2 | 3 })
                }
              >
                ◀
              </button>
              <button
                type="button"
                className="selector-dados pila-dados"
                tabIndex={-1}
                disabled={dados === null || maxDados <= 1}
                data-n={dados ?? 0}
                onClick={() =>
                  dados &&
                  despachar({
                    tipo: "elegirDados",
                    dados: (dados >= maxDados ? 1 : dados + 1) as 1 | 2 | 3,
                  })
                }
              >
                {Array.from({ length: dados ?? 0 }, (_, i) => (
                  <span key={i} className="pila-dado" style={{ "--i": i } as React.CSSProperties}>
                    {i === (dados ?? 1) - 1 &&
                      Array.from({ length: dados ?? 0 }, (_, k) => (
                        <span key={k} className="pip" />
                      ))}
                  </span>
                ))}
              </button>
              <button
                type="button"
                className="flecha-dados"
                tabIndex={-1}
                disabled={dados === null || dados >= maxDados}
                onClick={() =>
                  dados && despachar({ tipo: "elegirDados", dados: (dados + 1) as 1 | 2 | 3 })
                }
              >
                ▶
              </button>
            </div>
            <BotonPrincipal
              texto="¡Atacar!"
              nombre="Tirar una vez"
              deshabilitado={dados === null}
              onClick={() => despachar({ tipo: "tirarUnaVez" })}
              registrar={registrarPrincipal}
            />
            {auto && (
              <button
                type="button"
                className="boton boton-hasta-ganar"
                aria-label="Hasta ganar"
                title="Hasta ganar"
                onClick={() => despachar({ tipo: "hastaGanar" })}
              >
                <span aria-hidden="true">⚔ ∞</span>
              </button>
            )}
            {cancelar}
          </div>
          {auto && (
            <div className="hasta-quedarme oculto-en-mapa">
              <button
                type="button"
                className="boton"
                onClick={() => despachar({ tipo: "hastaQuedarme", n: parar })}
              >
                Hasta quedarme con {parar}
              </button>
              <Stepper
                etiqueta="Ejércitos con los que parar"
                valor={parar}
                min={1}
                max={limiteParar}
                onBajar={() => despachar({ tipo: "elegirCantidad", n: parar - 1 })}
                onSubir={() => despachar({ tipo: "elegirCantidad", n: parar + 1 })}
              />
            </div>
          )}
        </>
      );
    }
  }
}
