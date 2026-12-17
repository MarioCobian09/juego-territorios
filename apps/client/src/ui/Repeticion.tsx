import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { GameEvent, PublicGameState } from "@territorios/shared";
import { MapView } from "../mapa/MapView";
import type { EstadoMapa } from "../mapa/tipos";
import { cuadrosDe } from "../sesion/comun/cronica";
import { COLOR_NEUTRAL, infoColor } from "./colores";
import { lineaRegistro } from "./partida/resumen";
import { crearNombres } from "./partida/textos";
import "./repeticion.css";

/** Cuánto se ve cada momento a velocidad 1. */
const CUADRO_MS = 700;
const VELOCIDADES = [1, 2, 4, 8] as const;

const sinHacer = () => undefined;

/** Repetición de una partida terminada: el mapa, momento a momento, con controles de reproductor. */
export function Repeticion({
  eventos,
  mapa,
  jugadores,
  alCerrar,
}: {
  eventos: readonly GameEvent[];
  mapa: string;
  jugadores: PublicGameState["players"];
  alCerrar: () => void;
}) {
  const cuadros = useMemo(() => cuadrosDe(eventos), [eventos]);
  // La preparación coloca ejércitos uno a uno: se empieza en el primer turno (se puede rebobinar).
  const inicio = useMemo(
    () =>
      Math.max(
        0,
        cuadros.findIndex((c) => c.evento.type === "TURN_STARTED"),
      ),
    [cuadros],
  );
  const [i, setI] = useState(inicio);
  const [enMarcha, setEnMarcha] = useState(true);
  const [velocidad, setVelocidad] = useState<(typeof VELOCIDADES)[number]>(2);
  const ultimo = cuadros.length - 1;
  const andando = enMarcha && i < ultimo;

  useEffect(() => {
    if (!andando) return;
    const t = window.setTimeout(() => setI(i + 1), CUADRO_MS / velocidad);
    return () => window.clearTimeout(t);
  }, [andando, i, velocidad]);

  const nombres = useMemo(() => crearNombres(mapa), [mapa]);
  const cuadro = cuadros[i];
  const estado = useMemo<EstadoMapa>(() => {
    const r: EstadoMapa = {};
    for (const [id, t] of Object.entries(cuadro?.tablero ?? {})) {
      const j = jugadores[t.owner];
      const c = j ? infoColor(j.color) : null;
      r[id] = {
        color: c?.css ?? COLOR_NEUTRAL,
        ejercitos: t.armies,
        emblema: c?.emblema ?? "○",
        ...(c?.filo ? { filo: c.filo } : {}),
      };
    }
    return r;
  }, [cuadro, jugadores]);
  if (!cuadro) return null;
  const turnoDe = cuadro.jugador !== null ? jugadores[cuadro.jugador] : undefined;
  const jugador = (id: string) =>
    id === "neutral" ? "Los neutrales" : (jugadores[id]?.name ?? id);
  const e = cuadro.evento;
  const linea =
    e.type === "ARMIES_PLACED"
      ? `${jugador(e.player)} coloca ${e.count} en ${nombres.territorio(e.territory)}.`
      : e.type === "TURN_STARTED"
        ? "Empieza el turno."
        : lineaRegistro(e, { jugador, territorio: nombres.territorio });
  const ir = (n: number) => {
    setEnMarcha(false);
    setI(Math.max(0, Math.min(ultimo, n)));
  };

  // Fuera de la pantalla: su animación de entrada encerraría aquí dentro lo que es `position: fixed`.
  return createPortal(
    <div className="repeticion" role="dialog" aria-modal="true" aria-label="Repetición">
      <div className="repeticion-mapa">
        <MapView mapaId={mapa} estado={estado} onToque={sinHacer} llenar margenMar={0.3} />
      </div>
      <button
        type="button"
        className="repeticion-cerrar"
        aria-label="Cerrar la repetición"
        onClick={alCerrar}
      >
        ✕
      </button>
      <div className="repeticion-controles">
        <p>
          <strong style={turnoDe ? { color: infoColor(turnoDe.color).css } : undefined}>
            {turnoDe ? `Turno ${cuadro.turno} · ${turnoDe.name}` : "Preparación"}
          </strong>{" "}
          <span>{linea}</span>
        </p>
        <input
          type="range"
          min={0}
          max={ultimo}
          value={i}
          aria-label="Momento de la partida"
          onChange={(e) => ir(Number(e.target.value))}
        />
        <div className="repeticion-botones">
          <button type="button" aria-label="Momento anterior" onClick={() => ir(i - 1)}>
            ⏮
          </button>
          <button
            type="button"
            aria-label={andando ? "Pausar" : "Reproducir"}
            onClick={() => {
              if (i >= ultimo) setI(inicio); // al final, vuelve a empezar
              setEnMarcha(!andando);
            }}
          >
            {andando ? "⏸" : "▶"}
          </button>
          <button type="button" aria-label="Momento siguiente" onClick={() => ir(i + 1)}>
            ⏭
          </button>
          <button
            type="button"
            aria-label={`Velocidad ×${velocidad}`}
            onClick={() =>
              setVelocidad(VELOCIDADES[(VELOCIDADES.indexOf(velocidad) + 1) % VELOCIDADES.length]!)
            }
          >
            ×{velocidad}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
