import { useApp } from "../estado/app";

/** Marcador de la pantalla de partida: la Tarea 6 lo sustituye por el mapa y los paneles. */
export function Partida() {
  const irAInicio = useApp((s) => s.irAInicio);
  return (
    <main className="pantalla partida">
      <h1>Partida en curso</h1>
      <button type="button" className="boton" onClick={irAInicio}>
        Volver al inicio
      </button>
    </main>
  );
}
