import type { PlayerId } from "@territorios/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Ambiente } from "../audio/ambiente";
import { ponerMusica } from "../audio/musica";
import type { Sesion } from "../sesion/tipos";
import { useApp, type DatosPartida } from "../estado/app";
import { borrarAsiento } from "../net/identidad";
import { infoColor } from "./colores";
import { Confeti } from "./Confeti";
import { misionCumplida } from "../sesion/comun/misionCumplida";
import { coronasDe } from "../sesion/comun/reinos";
import { Estadisticas } from "./Estadisticas";
import { Repeticion } from "./Repeticion";
import { useCronica } from "./useCronica";
import { crearNombres, describirMision } from "./partida/textos";
import { comoRemota } from "./usarSesion";
import { destacados, evolucion } from "./resultados/datos";
import { Destacados } from "./resultados/Destacados";
import { Evolucion } from "./resultados/Evolucion";
import { MapaFinal } from "./resultados/MapaFinal";
import { Ranking, type Fila } from "./resultados/Ranking";
import "./resultados/resultados.css";

const PESTANAS = ["Ranking", "Destacados", "Evolución"] as const;
type Pestana = (typeof PESTANAS)[number];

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

/** Pantalla final: el mapa como quedó, quién ganó y, al lado, ranking, destacados y evolución. */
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
  const [pestana, setPestana] = useState<Pestana>("Ranking");
  const [elegido, setElegido] = useState<PlayerId | null>(null);
  const alElegir = (id: PlayerId) => setElegido((antes) => (antes === id ? null : id));

  const ids = useMemo(
    () =>
      Object.keys(
        sesion && partida?.jugadores[0]
          ? sesion.vista(partida.jugadores[0].id).publico.players
          : {},
      ),
    [sesion, partida],
  );
  const puntos = useMemo(() => (cronica ? evolucion(cronica, ids) : []), [cronica, ids]);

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
  const filas: Fila[] = Object.entries(publico.players).map(([id, j]) => {
    let territorios = 0;
    let ejercitos = 0;
    for (const t of Object.values(publico.territories)) {
      if (t.owner === id) {
        territorios++;
        ejercitos += t.armies;
      }
    }
    const fila: Fila = {
      id,
      nombre: j.name,
      color: j.color,
      eliminado: j.eliminated,
      territorios,
      ejercitos,
    };
    if (publico.reinos) fila.coronas = coronasDe(publico.reinos, id);
    const mision = misiones?.[id];
    if (mision && nombres) {
      fila.mision = {
        texto: describirMision(mision, vista, nombres),
        cumplida:
          (ganador?.reason === "mission" && ganador.winner === id) ||
          misionCumplida(publico, id, mision),
      };
    }
    return fila;
  });
  // Quien ganó va primero; después, por coronas (Reinos), territorios y ejércitos.
  const puesto = (f: Fila) => (f.id === ganador?.winner ? 1 : 0);
  filas.sort(
    (a, b) =>
      puesto(b) - puesto(a) ||
      (b.coronas ?? 0) - (a.coronas ?? 0) ||
      b.territorios - a.territorios ||
      b.ejercitos - a.ejercitos,
  );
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

  const logros = cronica
    ? destacados(cronica, ids, (id) => publico.players[id]?.name ?? "un neutral").filter(
        (d) => publico.players[d.jugador],
      )
    : [];
  // Sin crónica (o en Reinos, que no la tiene de territorios) quedan el mapa y el ranking.
  const pestanas = PESTANAS.filter(
    (p) =>
      p === "Ranking" ||
      (p === "Destacados"
        ? cronica !== null && logros.length > 0
        : puntos.length > 1 && !publico.reinos),
  );
  const activa = pestanas.includes(pestana) ? pestana : "Ranking";
  const colorGanador = infoGanador ? infoColor(infoGanador.color).css : undefined;

  // Fuera de la pantalla: ocupa todo y ninguna animación de entrada encierra lo fijo.
  return createPortal(
    <main className="pantalla resultados final">
      {infoGanador && <Confeti colores={[colorGanador!, "#ffffff", "#f4c542"]} />}
      <section className="final-mapa" aria-label="Mapa final">
        <header className="final-ganador" style={{ borderColor: colorGanador }}>
          <h1>Fin de la partida</h1>
          <div aria-live="polite">
            {ganador && infoGanador ? (
              <p className="ganador">
                <span className="jugador-etiqueta" style={{ color: colorGanador }}>
                  <span aria-hidden="true">{infoColor(infoGanador.color).emblema}</span>{" "}
                  <strong>{infoGanador.name}</strong>
                </span>{" "}
                ganó: {TEXTO_MOTIVO[ganador.reason]}.
              </p>
            ) : (
              <p>La partida terminó sin ganador registrado.</p>
            )}
          </div>
        </header>
        <div className="final-lienzo">
          {partida && (
            <MapaFinal
              mapa={partida.mapa}
              publico={publico}
              elegido={elegido}
              alElegir={setElegido}
            />
          )}
        </div>
      </section>

      <aside className="final-panel">
        {pestanas.length > 1 && (
          <div className="final-pestanas" role="tablist">
            {pestanas.map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={p === activa}
                onClick={() => setPestana(p)}
              >
                {p}
              </button>
            ))}
          </div>
        )}
        <div className="final-contenido">
          {activa === "Ranking" && (
            <>
              <Ranking filas={filas} elegido={elegido} alElegir={alElegir} />
              {cronica && !publico.reinos && (
                <details className="final-detalle">
                  <summary>Batallas, dados y cartas</summary>
                  <Estadisticas
                    eventos={cronica}
                    jugadores={publico.players}
                    orden={filas.map((f) => f.id)}
                  />
                </details>
              )}
            </>
          )}
          {activa === "Destacados" && (
            <Destacados destacados={logros} jugadores={publico.players} alElegir={alElegir} />
          )}
          {activa === "Evolución" && (
            <Evolucion
              puntos={puntos}
              jugadores={publico.players}
              orden={filas.map((f) => f.id)}
              elegido={elegido}
              alElegir={alElegir}
            />
          )}
        </div>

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
        <div className="acciones-fila final-acciones">
          {remota === null && (
            <button type="button" className="boton primario" onClick={() => revancha()}>
              Revancha
            </button>
          )}
          {remota !== null && soyAnfitrion && (
            <button
              type="button"
              className="boton primario"
              disabled={creando}
              onClick={alRevancha}
            >
              {creando ? "Creando la sala…" : "Revancha"}
            </button>
          )}
          {cronica && partida && !publico.reinos && (
            <button type="button" className="boton" onClick={() => setRepitiendo(true)}>
              Ver repetición
            </button>
          )}
          <button type="button" className="boton" onClick={volver}>
            Volver al inicio
          </button>
        </div>
      </aside>
      {repitiendo && cronica && partida && (
        <Repeticion
          eventos={cronica}
          mapa={partida.mapa}
          jugadores={publico.players}
          alCerrar={() => setRepitiendo(false)}
        />
      )}
    </main>,
    document.body,
  );
}
