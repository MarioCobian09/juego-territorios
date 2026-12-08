import type { PlayerId } from "@territorios/shared";
import { useApp } from "../estado/app";
import { infoColor } from "./colores";

type Motivo = "world-conquest" | "mission" | "headquarters" | "turn-limit";

const TEXTO_MOTIVO: Record<Motivo, string> = {
  "world-conquest": "conquistó el mundo",
  mission: "cumplió su misión secreta",
  headquarters: "capturó los cuarteles rivales",
  "turn-limit": "tenía más territorios al terminar las rondas",
};

/** Pantalla de resultados: ganador, motivo y estadísticas públicas (territorios y ejércitos). */
export function Resultados() {
  const sesion = useApp((s) => s.sesion);
  const partida = useApp((s) => s.partida);
  const irAInicio = useApp((s) => s.irAInicio);
  const revancha = useApp((s) => s.revancha);

  // Solo se lee estado público: vale cualquier jugador como punto de vista (se usa el primero).
  const yo: PlayerId | undefined = partida?.jugadores[0]?.id;
  if (!sesion || yo === undefined) {
    return (
      <main className="pantalla resultados">
        <h1>Resultados</h1>
        <p>No hay ninguna partida que mostrar.</p>
        <button type="button" className="boton primario" onClick={irAInicio}>
          Volver al inicio
        </button>
      </main>
    );
  }

  // Solo estado público: aquí nunca se muestran cartas ni misiones de nadie.
  const publico = sesion.vista(yo).publico;
  const fin = sesion
    .eventos()
    .reverse()
    .find((e) => e.type === "GAME_OVER");
  const ganador = fin?.type === "GAME_OVER" ? { winner: fin.winner, reason: fin.reason } : null;
  const filas = Object.entries(publico.players).map(([id, j]) => {
    let territorios = 0;
    let ejercitos = 0;
    for (const t of Object.values(publico.territories)) {
      if (t.owner === id) {
        territorios++;
        ejercitos += t.armies;
      }
    }
    return { id, nombre: j.name, color: j.color, eliminado: j.eliminated, territorios, ejercitos };
  });
  filas.sort((a, b) => b.territorios - a.territorios || b.ejercitos - a.ejercitos);
  const infoGanador = ganador ? publico.players[ganador.winner] : undefined;

  return (
    <main className="pantalla resultados">
      <h1>Fin de la partida</h1>
      <div aria-live="polite">
        {ganador && infoGanador ? (
          <p className="ganador">
            <span className="jugador-etiqueta" style={{ color: infoColor(infoGanador.color).css }}>
              <span aria-hidden="true">{infoColor(infoGanador.color).emblema}</span>{" "}
              <strong>{infoGanador.name}</strong>
            </span>{" "}
            ganó: {TEXTO_MOTIVO[ganador.reason]}.
          </p>
        ) : (
          <p>La partida terminó sin ganador registrado.</p>
        )}
      </div>

      <div className="tabla-envoltura">
        <table>
          <caption>Territorios y ejércitos por jugador</caption>
          <thead>
            <tr>
              <th scope="col">Jugador</th>
              <th scope="col">Territorios</th>
              <th scope="col">Ejércitos</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const c = infoColor(f.color);
              return (
                <tr key={f.id}>
                  <th scope="row">
                    <span className="jugador-etiqueta" style={{ color: c.css }}>
                      <span aria-hidden="true">{c.emblema}</span>
                    </span>{" "}
                    {f.nombre}
                    {f.eliminado ? " (eliminado)" : ""}
                  </th>
                  <td>{f.territorios}</td>
                  <td>{f.ejercitos}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="acciones-fila">
        <button type="button" className="boton primario" onClick={() => revancha()}>
          Revancha
        </button>
        <button type="button" className="boton" onClick={irAInicio}>
          Volver al inicio
        </button>
      </div>
    </main>
  );
}
