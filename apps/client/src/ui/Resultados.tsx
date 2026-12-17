import type { PlayerId } from "@territorios/shared";
import { useEffect, useRef, useState } from "react";
import type { Ambiente } from "../audio/ambiente";
import { ponerMusica } from "../audio/musica";
import type { Sesion } from "../sesion/tipos";
import { useApp, type DatosPartida } from "../estado/app";
import { borrarAsiento } from "../net/identidad";
import { infoColor } from "./colores";
import { Confeti } from "./Confeti";
import { Estadisticas } from "./Estadisticas";
import { Repeticion } from "./Repeticion";
import { useCronica } from "./useCronica";
import { crearNombres, describirMision } from "./partida/textos";
import { comoRemota } from "./usarSesion";

type Motivo = "world-conquest" | "mission" | "headquarters" | "turn-limit" | "reinos";

const TEXTO_MOTIVO: Record<Motivo, string> = {
  "world-conquest": "conquistó el mundo",
  mission: "cumplió su misión secreta",
  headquarters: "capturó los cuarteles rivales",
  "turn-limit": "tenía más territorios al terminar las rondas",
  reinos: "reunió las coronas de Europa",
};

/** Celebra si ganó quien mira (en un mismo dispositivo, si ganó alguna persona). */
function musicaFinal(sesion: Sesion | null, partida: DatosPartida | null): Ambiente {
  const fin = sesion
    ?.eventos()
    .reverse()
    .find((e) => e.type === "GAME_OVER");
  if (fin?.type !== "GAME_OVER" || !partida || partida.local === "") return "normal";
  const gano =
    partida.local !== undefined
      ? fin.winner === partida.local
      : partida.jugadores.some((j) => j.id === fin.winner && !j.bot);
  return gano ? "ganando" : "perdiendo";
}

/** Pantalla de resultados: ganador, motivo y estadísticas públicas (territorios y ejércitos). */
export function Resultados() {
  const sesion = useApp((s) => s.sesion);
  const partida = useApp((s) => s.partida);
  const irAInicio = useApp((s) => s.irAInicio);
  const revancha = useApp((s) => s.revancha);
  const sala = useApp((s) => s.sala);
  const revanchaEnLinea = useApp((s) => s.revanchaEnLinea);
  const [creando, setCreando] = useState(false);
  const enCurso = useRef(false);
  const [errorRevancha, setErrorRevancha] = useState<string | null>(null);

  const cronica = useCronica(sesion, sala?.codigo ?? null);
  const [repitiendo, setRepitiendo] = useState(false);

  const musica = musicaFinal(sesion, partida);
  useEffect(() => ponerMusica(repitiendo ? "normal" : musica), [repitiendo, musica]);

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

  // Solo estado público. Las misiones se revelan al terminar: vienen en el evento GAME_OVER.
  const vista = sesion.vista(yo);
  const publico = vista.publico;
  const fin = sesion
    .eventos()
    .reverse()
    .find((e) => e.type === "GAME_OVER");
  const ganador = fin?.type === "GAME_OVER" ? { winner: fin.winner, reason: fin.reason } : null;
  const misiones = fin?.type === "GAME_OVER" ? fin.missions : undefined;
  const nombres = misiones && partida ? crearNombres(partida.mapa) : null;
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
  // En línea: solo el anfitrión crea la revancha (sala nueva con el mismo grupo); salir libera el asiento.
  const remota = comoRemota(sesion);
  const soyAnfitrion = remota !== null && publico.players[remota.yo()]?.isHost === true;

  async function alRevancha() {
    if (enCurso.current) return;
    enCurso.current = true;
    setCreando(true);
    setErrorRevancha(null);
    const error = await revanchaEnLinea();
    if (error !== null) {
      setErrorRevancha(error);
      setCreando(false);
      enCurso.current = false;
    }
  }

  function volver() {
    if (sala) borrarAsiento(sala.codigo); // la partida terminó: el asiento ya no sirve
    irAInicio();
  }

  return (
    <main className="pantalla resultados">
      {infoGanador && (
        <Confeti colores={[infoColor(infoGanador.color).css, "#ffffff", "#f4c542"]} />
      )}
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
              {misiones && <th scope="col">Misión secreta</th>}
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
                  {misiones && nombres && (
                    <td>
                      {misiones[f.id] ? describirMision(misiones[f.id]!, vista, nombres) : "—"}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {cronica && (
        <Estadisticas
          eventos={cronica}
          jugadores={publico.players}
          orden={filas.map((f) => f.id)}
        />
      )}

      <div aria-live="polite">
        {errorRevancha && (
          <p className="aviso error" role="alert">
            {errorRevancha}
          </p>
        )}
      </div>
      {remota !== null && !soyAnfitrion && remota.rol() === "player" && (
        <p className="detalle">
          Si el anfitrión crea una revancha, te pasará un enlace nuevo para volver a entrar.
        </p>
      )}
      <div className="acciones-fila">
        {remota === null && (
          <button type="button" className="boton primario" onClick={() => revancha()}>
            Revancha
          </button>
        )}
        {remota !== null && soyAnfitrion && (
          <button type="button" className="boton primario" disabled={creando} onClick={alRevancha}>
            {creando ? "Creando la sala…" : "Revancha"}
          </button>
        )}
        {cronica && partida && (
          <button type="button" className="boton" onClick={() => setRepitiendo(true)}>
            Ver repetición
          </button>
        )}
        <button type="button" className="boton" onClick={volver}>
          Volver al inicio
        </button>
      </div>
      {repitiendo && cronica && partida && (
        <Repeticion
          eventos={cronica}
          mapa={partida.mapa}
          jugadores={publico.players}
          alCerrar={() => setRepitiendo(false)}
        />
      )}
    </main>
  );
}
