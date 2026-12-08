import { useState } from "react";
import { descartarPartida, hayPartidaGuardada } from "../almacen/almacen";
import { useApp } from "../estado/app";

/** Pantalla de inicio: nueva partida y, si hay una guardada, continuarla. */
export function Inicio() {
  const irAPreparar = useApp((s) => s.irAPreparar);
  const continuar = useApp((s) => s.continuar);
  const [hayGuardada, setHayGuardada] = useState(hayPartidaGuardada);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function nueva() {
    if (hayGuardada) setConfirmando(true);
    else irAPreparar();
  }

  function descartarYEmpezar() {
    descartarPartida();
    setHayGuardada(false);
    setConfirmando(false);
    irAPreparar();
  }

  function descartarSolo() {
    descartarPartida();
    setHayGuardada(false);
    setError(null);
  }

  function continuarPartida() {
    if (!continuar()) {
      setError(
        "No se pudo recuperar la partida guardada (está dañada o es de otra versión del juego).",
      );
    }
  }

  return (
    <main className="pantalla inicio">
      <h1>Territorios</h1>
      <p className="subtitulo">Juego de conquista por turnos para jugar en este dispositivo.</p>
      <div className="acciones-columna">
        <button type="button" className="boton primario" onClick={nueva}>
          Nueva partida
        </button>
        {hayGuardada && (
          <button type="button" className="boton" onClick={continuarPartida}>
            Continuar partida
          </button>
        )}
      </div>

      {confirmando && (
        <section className="aviso" role="alertdialog" aria-labelledby="titulo-descartar">
          <h2 id="titulo-descartar">¿Descartar la partida guardada?</h2>
          <p>
            Si empiezas una partida nueva, la partida guardada se perderá y no se podrá recuperar.
          </p>
          <div className="acciones-fila">
            <button type="button" className="boton peligro" onClick={descartarYEmpezar}>
              Descartar y empezar una nueva
            </button>
            <button type="button" className="boton" autoFocus onClick={() => setConfirmando(false)}>
              Cancelar
            </button>
          </div>
        </section>
      )}

      <div aria-live="polite">
        {error && (
          <section className="aviso error" role="alert">
            <p>{error}</p>
            <button type="button" className="boton" onClick={descartarSolo}>
              Descartar la partida guardada
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
