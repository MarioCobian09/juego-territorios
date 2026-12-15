import { useEffect, useState } from "react";
import { consultarSala } from "../net/api";
import { asientosGuardados, borrarAsiento } from "../net/identidad";
import { GuiaInicial, guiaVista } from "./GuiaInicial";
import { descartarPartida, hayPartidaGuardada } from "../almacen/almacen";
import { useApp } from "../estado/app";

/**
 * Pantalla de inicio: partida local (y continuar la guardada) o partida en línea.
 */
export function Inicio() {
  const irAPreparar = useApp((s) => s.irAPreparar);
  const continuar = useApp((s) => s.continuar);
  const irAEnLinea = useApp((s) => s.irAEnLinea);
  const [hayGuardada, setHayGuardada] = useState(hayPartidaGuardada);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guia, setGuia] = useState(() => !guiaVista());
  const usarSalaEnLinea = useApp((s) => s.usarSalaEnLinea);
  // Salas de las que saliste sin terminar: se vuelve con el mismo asiento (el servidor reconoce el token).
  // Solo se ofrecen las que el servidor confirma que siguen vivas; las que ya no existen se olvidan.
  const [salas, setSalas] = useState<{ codigo: string; nombre: string }[]>([]);
  useEffect(() => {
    let vigente = true;
    for (const x of asientosGuardados()) {
      consultarSala(x.codigo)
        .then((sala) => {
          if (sala === null || sala.fase === "terminada") borrarAsiento(x.codigo);
          else if (vigente) setSalas((s) => [...s.filter((y) => y.codigo !== x.codigo), x]);
        })
        .catch(() => {
          /* sin red: se conserva el asiento, pero no se ofrece un botón que no funcionaría */
        });
    }
    return () => {
      vigente = false;
    };
  }, []);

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
      <h1 className="solo-lector">Bastión</h1>
      <div className="acciones-columna menu-principal">
        <button type="button" className="boton primario" onClick={nueva}>
          Partida local
        </button>
        <button type="button" className="boton" onClick={irAEnLinea}>
          Partida en línea
        </button>
        {salas.map((x) => (
          <button
            key={x.codigo}
            type="button"
            className="boton"
            onClick={() => usarSalaEnLinea(x.codigo, { nombre: x.nombre, reentrada: true })}
          >
            Volver a la sala {x.codigo}
          </button>
        ))}
        <button type="button" className="boton" onClick={() => setGuia(true)}>
          Cómo se juega
        </button>
        {hayGuardada && (
          <button type="button" className="boton" onClick={continuarPartida}>
            Continuar partida
          </button>
        )}
      </div>

      {guia && <GuiaInicial alCerrar={() => setGuia(false)} />}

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
