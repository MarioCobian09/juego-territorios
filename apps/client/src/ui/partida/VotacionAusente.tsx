import { useEffect, useState } from "react";
import type { PlayerId, PublicGameState, Substitute } from "@territorios/shared";
import { votersFor } from "../../sesion/comun/ausencias";
import type { Sesion } from "../../sesion/tipos";
import { infoColor } from "../colores";

/** Lo que la sesión remota sabe del reloj del servidor (la local no tiene votaciones). */
type ConReloj = Sesion & { restanteHasta?: (hora: number) => number };

const OPCIONES: { valor: Substitute; texto: string }[] = [
  { valor: "bot", texto: "Que juegue un bot" },
  { valor: "skip", texto: "Saltar sus turnos" },
];

/**
 * «Beto se desconectó» (o tiene la partida en segundo plano y le toca, ADR-0048): los demás votan si juega un bot por él o si se saltan sus turnos (ADR-0031).
 * No para la partida: es una tarjeta bajo la barra de fases. Quien no puede votar solo la lee.
 */
export function VotacionAusente({
  publico,
  visor,
  sesion,
}: {
  publico: PublicGameState;
  visor: PlayerId;
  sesion: Sesion;
}) {
  const [, repintar] = useState(0);
  const abierta = Object.entries(publico.absences ?? {})[0];
  const hay = abierta !== undefined && publico.status !== "GAME_OVER";
  useEffect(() => {
    if (!hay) return;
    const id = setInterval(() => repintar((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [hay]);
  if (!hay) return null;
  const [ausente, { deadline, votes }] = abierta;
  const jugador = publico.players[ausente];
  if (!jugador) return null;
  const votantes = votersFor(publico, ausente);
  const puedo = votantes.includes(visor);
  const restante = (sesion as ConReloj).restanteHasta?.(deadline) ?? 0;
  return (
    <section
      className="votacion-ausente"
      role="region"
      aria-label={`Votación sobre ${jugador.name}`}
      style={{ "--c": infoColor(jugador.color).css } as React.CSSProperties}
    >
      <p className="votacion-titulo" role="status">
        <strong>{jugador.name}</strong>{" "}
        {jugador.connection === "connected" ? "no está mirando la partida" : "se desconectó"}
      </p>
      <p className="votacion-detalle">
        {puedo ? "¿Qué hacemos mientras vuelve?" : "Los jugadores están votando qué hacer."}{" "}
        <span className="votacion-tiempo">{Math.ceil(restante / 1000)} s</span>
      </p>
      <div className="votacion-opciones">
        {OPCIONES.map(({ valor, texto }) => {
          const n = votantes.filter((v) => votes[v] === valor).length;
          return (
            <button
              key={valor}
              type="button"
              className="votacion-boton"
              aria-pressed={votes[visor] === valor}
              disabled={!puedo}
              onClick={() =>
                sesion.enviar(visor, { type: "VOTE_ABSENT", player: ausente, choice: valor })
              }
            >
              {texto}
              <span className="votacion-cuenta" aria-label={`${n} de ${votantes.length} votos`}>
                {n}/{votantes.length}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
