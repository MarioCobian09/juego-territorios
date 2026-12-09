import { useRef, useState } from "react";
import { useApp } from "../estado/app";
import { crearSala, ErrorApi } from "../net/api";
import { guardarApodo, leerApodo } from "../net/enlace";
import { MAX_APODO } from "../sesion/comun/lobby";

/** Partida en línea: apodo y, a elegir, crear una sala o unirse con un código. */
export function EnLinea() {
  const irAUnirse = useApp((s) => s.irAUnirse);
  const usarSalaEnLinea = useApp((s) => s.usarSalaEnLinea);
  const [apodo, setApodo] = useState(leerApodo);
  const [creando, setCreando] = useState(false);
  /** Cerrojo síncrono: dos toques seguidos no crean dos salas (el estado tarda en repintar). */
  const enCurso = useRef(false);
  const [errorLinea, setErrorLinea] = useState<string | null>(null);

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
    <main className="pantalla en-linea-pantalla">
      <h1>Partida en línea</h1>
      <div className="dos-columnas">
        <div className="acciones-columna menu-principal">
          <button type="button" className="boton primario" disabled={creando} onClick={crear}>
            {creando ? "Creando la sala…" : "Crear sala"}
          </button>
          <button type="button" className="boton" onClick={unirse}>
            Unirse con código
          </button>
        </div>
        <section className="en-linea panel-lateral" aria-labelledby="titulo-apodo">
          <h2 id="titulo-apodo">Tu perfil</h2>
          <p className="subtitulo">
            Así te verán tus amigos. Crea una sala y comparte el código, o entra con el que te
            pasen.
          </p>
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
          <div aria-live="polite">
            {errorLinea && (
              <p className="aviso error" role="alert">
                {errorLinea}
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
