import { useSyncExternalStore } from "react";
import { useApp } from "../estado/app";
import type { Sesion } from "../sesion/tipos";
import type { SesionRemota } from "../sesion/remota/SesionRemota";

/** La parte de `SesionRemota` que lee el aviso (la sesión local no tiene red). */
type ConRed = Pick<
  SesionRemota,
  "conexion" | "caida" | "ultimoError" | "descartarError" | "suscribir"
>;

function conRed(s: Sesion | null): ConRed | null {
  const x = s as Partial<ConRed> | null;
  return x && typeof x.conexion === "function" && typeof x.ultimoError === "function"
    ? (x as ConRed)
    : null;
}

/** Resumen estable (una cadena) de lo que el aviso muestra, para `useSyncExternalStore`. */
function claveDe(red: ConRed): string {
  const e = red.ultimoError();
  return `${red.conexion()}|${red.caida()?.causa ?? ""}|${e ? `${e.code}:${e.ref ?? ""}:${e.mensaje}` : ""}`;
}

/**
 * Aviso de red de la partida en línea (D12): estado de la conexión y último error del
 * servidor. Vive fuera de `Partida`: los rechazos del servidor llegan aquí, no a la pantalla de
 * juego. Con una sesión local no muestra nada.
 */
export function AvisoRed({ sesion }: { sesion: Sesion | null }) {
  const red = conRed(sesion);
  const irAInicio = useApp((s) => s.irAInicio);
  useSyncExternalStore(
    (cb) => (red ? red.suscribir(cb) : () => {}),
    () => (red ? claveDe(red) : ""),
  );
  if (!red) return null;
  const conexion = red.conexion();
  const caida = red.caida();
  const error = red.ultimoError();
  return (
    <div aria-live="polite">
      {conexion === "conectando" && (
        <p className="aviso banda" role="status">
          Conectando con el servidor…
        </p>
      )}
      {conexion === "reconectando" && (
        <p className="aviso error banda" role="status">
          Se perdió la conexión. Reconectando…
        </p>
      )}
      {conexion === "caida" && (
        <p className="aviso error banda" role="alert">
          {caida?.mensaje ?? "Se cerró la conexión con el servidor."}{" "}
          <button type="button" className="boton primario" onClick={() => window.location.reload()}>
            Reintentar
          </button>{" "}
          <button type="button" className="boton" onClick={irAInicio}>
            Volver al inicio
          </button>
        </p>
      )}
      {error && conexion !== "caida" && (
        <div className="aviso error banda" role="alert">
          <p>{error.mensaje}</p>
          <button type="button" className="boton" onClick={() => red.descartarError()}>
            Entendido
          </button>
        </div>
      )}
    </div>
  );
}
