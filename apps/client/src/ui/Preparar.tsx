import { useMemo, useState } from "react";
import type { GameConfig, GameMode, PlayerColor } from "@territorios/shared";
import { useApp } from "../estado/app";
import {
  construirConfig,
  opcionesDeMapa,
  validarPreparacion,
  type PresetId,
} from "../sesion/local/preparacion";
import { modoDeAjustes, type AjustesPartida } from "../sesion/comun/lobby";
import { MAPA_REINOS } from "../sesion/comun/reinos";
import { COLORES, infoColor } from "./colores";
import { FlechasColor } from "./FlechasColor";
import { ConfiguracionPartida } from "./configuracion/ConfiguracionPartida";
import type { CambioInicio } from "./configuracion/OpcionesInicio";
import { ResumenInicio } from "./configuracion/ResumenInicio";

interface JugadorForm {
  clave: number;
  nombre: string;
  color: PlayerColor;
  bot: boolean;
}

let contadorClaves = 0;
const siguienteClave = () => ++contadorClaves;

const ETAPAS = ["Modo", "Mapa", "Jugadores", "Preparación"] as const;

/** Un jugador y un bot: lo mínimo para empezar. */
function jugadoresIniciales(): JugadorForm[] {
  return [
    { clave: siguienteClave(), nombre: "Jugador 1", color: COLORES[0]!.id, bot: false },
    { clave: siguienteClave(), nombre: "Bot 1", color: COLORES[1]!.id, bot: true },
  ];
}

/** Menor número libre para nombrar «Jugador N» o «Bot N». */
function nombreLibre(actuales: JugadorForm[], prefijo: "Jugador" | "Bot"): string {
  let n = 1;
  while (actuales.some((j) => j.nombre === `${prefijo} ${n}`)) n++;
  return `${prefijo} ${n}`;
}

/** Agrega un jugador (o un bot): las personas van antes que los bots. */
function conNuevo(actuales: JugadorForm[], bot: boolean): JugadorForm[] {
  const usados = new Set(actuales.map((j) => j.color));
  const color = (COLORES.find((c) => !usados.has(c.id)) ?? COLORES[0])!.id;
  const nuevo: JugadorForm = {
    clave: siguienteClave(),
    nombre: nombreLibre(actuales, bot ? "Bot" : "Jugador"),
    color,
    bot,
  };
  if (bot) return [...actuales, nuevo];
  const primerBot = actuales.findIndex((j) => j.bot);
  if (primerBot === -1) return [...actuales, nuevo];
  return [...actuales.slice(0, primerBot), nuevo, ...actuales.slice(primerBot)];
}

/** Pantalla «Preparar partida»: mapa, jugadores, reglas y modo, con validación en vivo. */
export function Preparar() {
  const empezar = useApp((s) => s.empezar);
  const mapas = useMemo(() => opcionesDeMapa(), []);

  const [mapaId, setMapaId] = useState(mapas[0]?.id ?? "clasico");
  const [jugadores, setJugadores] = useState<JugadorForm[]>(jugadoresIniciales);
  const [preset, setPreset] = useState<PresetId>("recommended");
  const [tipoModo, setTipoModo] = useState<GameMode["type"]>("world-conquest");
  const [rondas, setRondas] = useState("20");
  const [cuartelCorto, setCuartelCorto] = useState(false);
  const [etapa, setEtapa] = useState(0);
  // Reparto elegido a mano; mientras sea null manda el reglamento elegido.
  const [reparto, setReparto] = useState<GameConfig["territoryDistribution"] | null>(null);
  const [colocacion, setColocacion] = useState<GameConfig["initialPlacement"] | null>(null);
  const [dados, setDados] = useState<GameConfig["defenderDice"] | null>(null);
  const [capital, setCapital] = useState<NonNullable<GameConfig["hqChoice"]> | null>(null);
  const [dinamicas, setDinamicas] = useState(false);

  const mapa = mapas.find((m) => m.id === mapaId);
  const minJug = mapa?.jugadoresMin ?? 2;
  const maxJug = mapa?.jugadoresMax ?? 6;

  const ajustes: AjustesPartida = {
    mapa: mapaId,
    preset,
    modo: tipoModo,
    rondas,
    cuartelCorto,
  };
  const configDe = (tipo: GameMode["type"]) =>
    construirConfig({
      mapa: mapaId,
      preset,
      modo: modoDeAjustes({ ...ajustes, modo: tipo }),
      jugadores: jugadores.length,
      ...(reparto ? { reparto } : {}),
      ...(colocacion ? { colocacion } : {}),
      ...(dados ? { dados } : {}),
      ...(capital ? { capital } : {}),
      ...(dinamicas ? { dinamicas } : {}),
    });
  const validacion = validarPreparacion(configDe(tipoModo), jugadores);

  function alCambiarAjustes(c: Partial<AjustesPartida>) {
    if (c.mapa !== undefined) {
      elegirMapa(c.mapa);
      if (tipoModo === "reinos" && c.mapa !== MAPA_REINOS) setTipoModo("world-conquest");
    }
    if (c.preset !== undefined && c.preset !== "custom") {
      setPreset(c.preset);
      olvidarCambios();
    }
    if (c.modo !== undefined) {
      setTipoModo(c.modo);
      if (c.modo === "reinos") elegirMapa(MAPA_REINOS);
      // Misiones y Cuartel General son de 3 o más: se añade el bot que falta.
      if (c.modo === "secret-missions" || c.modo === "headquarters") {
        setJugadores((js) => (js.length < 3 ? conNuevo(js, true) : js));
      }
    }
    if (c.rondas !== undefined) setRondas(c.rondas);
    if (c.cuartelCorto !== undefined) setCuartelCorto(c.cuartelCorto);
  }

  /** Vuelve a lo que diga la preparación elegida. */
  function olvidarCambios() {
    setReparto(null);
    setColocacion(null);
    setDados(null);
    setCapital(null);
  }

  function elegirMapa(id: string) {
    setMapaId(id);
    const m = mapas.find((x) => x.id === id);
    if (!m) return;
    setJugadores((js) => {
      const tope = m.jugadoresMax;
      let nuevos = js.slice(0, tope);
      while (nuevos.length < m.jugadoresMin) nuevos = conNuevo(nuevos, true);
      return nuevos;
    });
  }

  function cambiar(clave: number, cambio: Partial<JugadorForm>) {
    setJugadores((js) => js.map((j) => (j.clave === clave ? { ...j, ...cambio } : j)));
  }

  function alEmpezar() {
    if (!validacion.ok) return;
    empezar({
      mapa: mapaId,
      jugadores: jugadores.map((j, i) => ({
        id: `j${i + 1}`,
        nombre: j.nombre.trim(),
        color: j.color,
        bot: j.bot,
      })),
      config: configDe(tipoModo),
    });
  }

  const ultima = etapa === ETAPAS.length - 1;
  const efectiva = configDe(tipoModo);
  const propsConfig = {
    ajustes,
    alCambiar: alCambiarAjustes,
    jugadores,
    inicio: {
      config: efectiva,
      alElegir: (p: PresetId) => {
        setPreset(p);
        olvidarCambios();
      },
      alCambiar: (c: CambioInicio) => {
        if (c.reparto) setReparto(c.reparto);
        if (c.colocacion) setColocacion(c.colocacion);
        if (c.dadosDefensor) setDados(c.dadosDefensor);
        if (c.capital) setCapital(c.capital);
        if (c.dinamicas !== undefined) setDinamicas(c.dinamicas);
      },
    },
  };

  const jugadoresUI = (
    <fieldset>
      <legend>
        Jugadores ({jugadores.length} de {maxJug})
      </legend>
      <p className="ayuda">
        Cada persona escribe su nombre. Los bots (🤖) los juega la computadora. Con las flechas
        eliges el color y su símbolo.
      </p>
      <ul className="lista-jugadores">
        {jugadores.map((j, i) => {
          const c = infoColor(j.color);
          const nombre = j.nombre || `jugador ${i + 1}`;
          return (
            <li
              key={j.clave}
              className="fila-jugador"
              style={{ "--c": c.css, "--tinta": c.tinta } as React.CSSProperties}
            >
              <div className="fila-sup">
                {j.bot ? (
                  <span className="nombre-jugador nombre-fijo">
                    <span aria-hidden="true">🤖</span> {j.nombre}
                  </span>
                ) : (
                  <label className="nombre-jugador">
                    <span className="solo-lector">Nombre del jugador {i + 1}</span>
                    <input
                      type="text"
                      value={j.nombre}
                      maxLength={20}
                      onChange={(e) => cambiar(j.clave, { nombre: e.target.value })}
                    />
                  </label>
                )}
                <button
                  type="button"
                  className="quitar-jugador"
                  disabled={jugadores.length <= minJug}
                  aria-label={`Quitar a ${nombre}`}
                  onClick={() => setJugadores((js) => js.filter((x) => x.clave !== j.clave))}
                >
                  ✕
                </button>
              </div>
              <div className="fila-inf">
                <FlechasColor
                  nombre={nombre}
                  color={j.color}
                  enUso={new Set(jugadores.filter((x) => x.clave !== j.clave).map((x) => x.color))}
                  alCambiar={(color) => cambiar(j.clave, { color })}
                />
              </div>
            </li>
          );
        })}
      </ul>
      {jugadores.length < maxJug && (
        <div className="anadir-fila">
          <button
            type="button"
            className="anadir-jugador"
            onClick={() => setJugadores((js) => conNuevo(js, false))}
          >
            <span aria-hidden="true">＋</span> Añadir jugador
          </button>
          <button
            type="button"
            className="anadir-jugador"
            onClick={() => setJugadores((js) => conNuevo(js, true))}
          >
            <span aria-hidden="true">＋</span> Añadir bot
          </button>
        </div>
      )}
    </fieldset>
  );

  return (
    <main className="pantalla preparar">
      <h1>Preparar partida</h1>
      <nav aria-label="Etapas" className="etapas">
        <p className="etapa-actual">
          Paso {etapa + 1} de {ETAPAS.length}: {ETAPAS[etapa]}
        </p>
        <ol className="etapa-puntos" aria-hidden="true">
          {ETAPAS.map((e, i) => (
            <li key={e} className={i === etapa ? "actual" : i < etapa ? "hecha" : ""} />
          ))}
        </ol>
      </nav>

      {etapa === 0 && <ConfiguracionPartida {...propsConfig} solo="modo" />}
      {etapa === 1 && <ConfiguracionPartida {...propsConfig} solo="mapa" />}
      {etapa === 2 && jugadoresUI}
      {etapa === 3 && <ConfiguracionPartida {...propsConfig} solo="preparacion" />}

      <ResumenInicio config={efectiva} jugadores={jugadores.length} />

      <div aria-live="polite" className="validacion">
        {!validacion.ok && (
          <p className="aviso error" role="status">
            {validacion.motivo}
          </p>
        )}
      </div>

      <div className="acciones-fila navegacion-etapas">
        {etapa > 0 && (
          <button type="button" className="boton" onClick={() => setEtapa(etapa - 1)}>
            Atrás
          </button>
        )}
        {ultima ? (
          <button
            type="button"
            className="boton primario grande"
            disabled={!validacion.ok}
            onClick={alEmpezar}
          >
            Empezar
          </button>
        ) : (
          <button
            type="button"
            className="boton primario grande"
            onClick={() => setEtapa(etapa + 1)}
          >
            Siguiente
          </button>
        )}
      </div>
    </main>
  );
}
