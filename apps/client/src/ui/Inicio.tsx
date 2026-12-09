import { useRef, useState } from "react";
import { descartarPartida, hayPartidaGuardada } from "../almacen/almacen";
import { useApp } from "../estado/app";
import { crearSala, ErrorApi } from "../net/api";
import { guardarApodo, leerApodo } from "../net/enlace";
import { MAX_APODO } from "../sesion/comun/lobby";
import { FondoMundo } from "./FondoMundo";

/**
 * Pantalla de inicio: nueva partida local (y continuar la guardada) y jugar en línea: apodo,
 * crear sala o unirse con código.
 */
export function Inicio() {
  const irAPreparar = useApp((s) => s.irAPreparar);
  const continuar = useApp((s) => s.continuar);
  const irAUnirse = useApp((s) => s.irAUnirse);
  const usarSalaEnLinea = useApp((s) => s.usarSalaEnLinea);
  const [apodo, setApodo] = useState(leerApodo);
  const [creando, setCreando] = useState(false);
  /** Cerrojo síncrono: dos toques seguidos no crean dos salas (el estado tarda en repintar). */
  const enCurso = useRef(false);
  const [errorLinea, setErrorLinea] = useState<string | null>(null);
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

  function cambiarApodo(texto: string) {
    setApodo(texto);
    guardarApodo(texto);
    setErrorLinea(null);
  }

  async function crear() {
    const nombre = apodo.trim();
    if (nombre === "") {
      setErrorLinea("Escribe tu apodo para jugar en línea.");
      return;
    }
    if (enCurso.current) return;
    enCurso.current = true;
    setCreando(true);
    setErrorLinea(null);
    try {
      const { codigo } = await crearSala();
      usarSalaEnLinea(codigo, { nombre });
    } catch (error) {
      setErrorLinea(error instanceof ErrorApi ? error.message : "No se pudo crear la sala.");
      setCreando(false);
      enCurso.current = false;
    }
  }

  function unirse() {
    guardarApodo(apodo.trim());
    irAUnirse();
  }

  return (
    <main className="pantalla inicio">
      <FondoMundo />
      <header className="logo">
        <span className="logo-emblema" aria-hidden="true">
          ♜
        </span>
        <h1>Bastión</h1>
        <p className="subtitulo">
          Conquista el mundo por turnos: en este dispositivo o en línea con tus amigos.
        </p>
      </header>
      <div className="acciones-columna menu-principal">
        <button type="button" className="boton primario" onClick={nueva}>
          Nueva partida
        </button>
        {hayGuardada && (
          <button type="button" className="boton" onClick={continuarPartida}>
            Continuar partida
          </button>
        )}
      </div>

      <section className="en-linea" aria-labelledby="titulo-en-linea">
        <h2 id="titulo-en-linea">Jugar en línea</h2>
        <label className="campo">
          <span>Tu apodo</span>
          <input
            type="text"
            value={apodo}
            maxLength={MAX_APODO}
            autoComplete="nickname"
            onChange={(e) => cambiarApodo(e.target.value)}
          />
        </label>
        <div className="acciones-fila">
          <button type="button" className="boton primario" disabled={creando} onClick={crear}>
            {creando ? "Creando la sala…" : "Crear sala"}
          </button>
          <button type="button" className="boton" onClick={unirse}>
            Unirse con código
          </button>
        </div>
        <div aria-live="polite">
          {errorLinea && (
            <p className="aviso error" role="alert">
              {errorLinea}
            </p>
          )}
        </div>
      </section>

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
