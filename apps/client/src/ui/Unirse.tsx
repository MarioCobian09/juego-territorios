import { useRef, useState, type FormEvent } from "react";
import { useApp } from "../estado/app";
import { consultarSala, ErrorApi } from "../net/api";
import { esCodigoValido, guardarApodo, leerApodo, normalizarCodigo } from "../net/enlace";
import { leerAsiento } from "../net/identidad";
import { MAX_APODO } from "../sesion/comun/lobby";

/** Textos de los motivos por los que no se puede entrar (SPEC-UX-001 §8). */
export const TEXTO_SALA_NO_ENCONTRADA = "No encontramos esa sala";
export const TEXTO_SALA_LLENA = "La sala está llena";
export const TEXTO_PARTIDA_EMPEZADA = "La partida ya empezó: puedes mirar como espectador";
const TEXTO_CODIGO_MAL = "El código tiene 6 caracteres: letras y números, sin 0, 1, I, L ni O.";

/**
 * Pantalla «Unirse a una sala»: apodo y código de 6 caracteres. El código se normaliza al escribir
 * o pegar (mayúsculas, sin espacios, también acepta el enlace entero) y uno mal formado se rechaza
 * sin llamar a la red. Si este dispositivo ya tiene asiento en la sala, reentra sin preguntar.
 */
export function Unirse() {
  const irAInicio = useApp((s) => s.irAInicio);
  const usarSalaEnLinea = useApp((s) => s.usarSalaEnLinea);
  const codigoInicial = useApp((s) => s.codigoInicial);
  const avisoInicial = useApp((s) => s.avisoUnirse);
  const [apodo, setApodo] = useState(leerApodo);
  const [codigo, setCodigo] = useState(() => normalizarCodigo(codigoInicial));
  const [error, setError] = useState<string | null>(avisoInicial || null);
  const [puedeMirar, setPuedeMirar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const enCurso = useRef(false);

  function cambiarCodigo(texto: string) {
    setCodigo(normalizarCodigo(texto));
    setError(null);
    setPuedeMirar(false);
  }

  function entrar(espectador: boolean) {
    usarSalaEnLinea(codigo, { nombre: apodo.trim(), espectador });
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (enCurso.current) return;
    setPuedeMirar(false);
    if (!esCodigoValido(codigo)) {
      setError(TEXTO_CODIGO_MAL);
      return;
    }
    const nombre = apodo.trim();
    if (nombre === "") {
      setError("Escribe tu apodo para entrar a la sala.");
      return;
    }
    guardarApodo(nombre);
    // Con asiento guardado de esta sala se reentra directo (PRD CA-3): el servidor reconoce el token.
    const asiento = leerAsiento(codigo);
    if (asiento) {
      usarSalaEnLinea(codigo, { nombre, reentrada: true });
      return;
    }
    enCurso.current = true;
    setOcupado(true);
    setError(null);
    try {
      const sala = await consultarSala(codigo);
      if (sala === null) {
        setError(TEXTO_SALA_NO_ENCONTRADA);
      } else if (sala.fase === "terminada") {
        setError("La partida ya terminó");
      } else if (sala.fase === "en-curso") {
        setError(
          sala.admiteEspectadores
            ? TEXTO_PARTIDA_EMPEZADA
            : "La partida ya empezó y no admite espectadores",
        );
        setPuedeMirar(sala.admiteEspectadores);
      } else if (sala.jugadores >= sala.maxPlayers) {
        setError(TEXTO_SALA_LLENA);
        setPuedeMirar(sala.admiteEspectadores);
      } else {
        entrar(false);
        return;
      }
    } catch (e) {
      setError(e instanceof ErrorApi ? e.message : "No se pudo consultar la sala.");
    }
    enCurso.current = false;
    setOcupado(false);
  }

  return (
    <main className="pantalla unirse">
      <h1>Unirse a una sala</h1>
      <form className="formulario" onSubmit={enviar} noValidate>
        <label className="campo">
          <span>Tu apodo</span>
          <input
            type="text"
            value={apodo}
            maxLength={MAX_APODO}
            autoComplete="nickname"
            onChange={(e) => {
              setApodo(e.target.value);
              setError(null);
            }}
          />
        </label>
        <label className="campo">
          <span>Código de la sala</span>
          <input
            type="text"
            className="codigo-sala"
            value={codigo}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            aria-describedby="ayuda-codigo"
            onChange={(e) => cambiarCodigo(e.target.value)}
          />
          <small id="ayuda-codigo" className="detalle">
            Son 6 caracteres. También puedes pegar el enlace que te pasaron.
          </small>
        </label>
        <p className="detalle aviso-navegador">
          Abre el enlace en Safari o Chrome y no cambies de navegador durante la partida.
        </p>
        <div aria-live="polite">
          {error && (
            <p className="aviso error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="acciones-fila">
          <button type="submit" className="boton primario grande" disabled={ocupado}>
            {ocupado ? "Buscando la sala…" : "Unirse"}
          </button>
          {puedeMirar && (
            <button type="button" className="boton" onClick={() => entrar(true)}>
              Mirar como espectador
            </button>
          )}
          <button type="button" className="boton" onClick={irAInicio}>
            Volver al inicio
          </button>
        </div>
      </form>
    </main>
  );
}
