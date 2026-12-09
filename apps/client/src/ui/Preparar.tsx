import { useMemo, useState } from "react";
import type { GameMode, PlayerColor } from "@territorios/shared";
import { useApp } from "../estado/app";
import {
  construirConfig,
  opcionesDeMapa,
  validarPreparacion,
  type PresetId,
} from "../sesion/local/preparacion";
import { modoDeAjustes, type AjustesPartida } from "../sesion/comun/lobby";
import { COLORES, infoColor } from "./colores";
import { ConfiguracionPartida } from "./configuracion/ConfiguracionPartida";

interface JugadorForm {
  clave: number;
  nombre: string;
  color: PlayerColor;
  bot: boolean;
}

let contadorClaves = 0;
const siguienteClave = () => ++contadorClaves;

function jugadoresIniciales(n: number): JugadorForm[] {
  return Array.from({ length: n }, (_, i) => ({
    clave: siguienteClave(),
    nombre: `Jugador ${i + 1}`,
    color: (COLORES[i] ?? COLORES[0])!.id,
    bot: i > 0,
  }));
}

/** Pantalla «Preparar partida»: mapa, jugadores, reglas y modo, con validación en vivo. */
export function Preparar() {
  const empezar = useApp((s) => s.empezar);
  const irAInicio = useApp((s) => s.irAInicio);
  const mapas = useMemo(() => opcionesDeMapa(), []);

  const [mapaId, setMapaId] = useState(mapas[0]?.id ?? "clasico");
  const [jugadores, setJugadores] = useState<JugadorForm[]>(() => jugadoresIniciales(2));
  const [preset, setPreset] = useState<PresetId>("recommended");
  const [tipoModo, setTipoModo] = useState<GameMode["type"]>("world-conquest");
  const [rondas, setRondas] = useState("20");
  const [cuartelCorto, setCuartelCorto] = useState(false);

  const mapa = mapas.find((m) => m.id === mapaId);
  const minJug = mapa?.jugadoresMin ?? 2;
  const maxJug = Math.min(6, mapa?.jugadoresMax ?? 6);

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
    });
  const validacion = validarPreparacion(configDe(tipoModo), jugadores);

  function alCambiarAjustes(c: Partial<AjustesPartida>) {
    if (c.mapa !== undefined) elegirMapa(c.mapa);
    if (c.preset !== undefined && c.preset !== "custom") setPreset(c.preset);
    if (c.modo !== undefined) setTipoModo(c.modo);
    if (c.rondas !== undefined) setRondas(c.rondas);
    if (c.cuartelCorto !== undefined) setCuartelCorto(c.cuartelCorto);
  }

  function elegirMapa(id: string) {
    setMapaId(id);
    const m = mapas.find((x) => x.id === id);
    if (!m) return;
    setJugadores((js) => {
      const tope = Math.min(6, m.jugadoresMax);
      let nuevos = js.slice(0, tope);
      while (nuevos.length < m.jugadoresMin) nuevos = [...nuevos, nuevoJugador(nuevos)];
      return nuevos;
    });
  }

  function nuevoJugador(actuales: JugadorForm[]): JugadorForm {
    const usados = new Set(actuales.map((j) => j.color));
    const color = (COLORES.find((c) => !usados.has(c.id)) ?? COLORES[0])!.id;
    let n = actuales.length + 1;
    while (actuales.some((j) => j.nombre === `Jugador ${n}`)) n++;
    return { clave: siguienteClave(), nombre: `Jugador ${n}`, color, bot: true };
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

  return (
    <main className="pantalla preparar">
      <h1>Preparar partida</h1>

      <ConfiguracionPartida
        ajustes={ajustes}
        alCambiar={alCambiarAjustes}
        jugadores={jugadores}
        entreMapaYReglas={
          <fieldset>
            <legend>Jugadores ({jugadores.length})</legend>
            <ul className="lista-jugadores">
              {jugadores.map((j, i) => {
                const c = infoColor(j.color);
                return (
                  <li key={j.clave} className="fila-jugador">
                    <span className="jugador-emblema" style={{ color: c.css }} aria-hidden="true">
                      {c.emblema}
                    </span>
                    <label className="campo">
                      <span>Nombre del jugador {i + 1}</span>
                      <input
                        type="text"
                        value={j.nombre}
                        maxLength={20}
                        onChange={(e) => cambiar(j.clave, { nombre: e.target.value })}
                      />
                    </label>
                    <label className="campo">
                      <span>Color de {j.nombre || `jugador ${i + 1}`}</span>
                      <select
                        value={j.color}
                        onChange={(e) => cambiar(j.clave, { color: e.target.value as PlayerColor })}
                      >
                        {COLORES.map((o) => {
                          const ocupado = jugadores.some(
                            (x) => x.clave !== j.clave && x.color === o.id,
                          );
                          return (
                            <option key={o.id} value={o.id} disabled={ocupado}>
                              {o.emblema} {o.nombre}
                              {ocupado ? " (en uso)" : ""}
                            </option>
                          );
                        })}
                      </select>
                    </label>
                    <label className="casilla">
                      <input
                        type="checkbox"
                        checked={j.bot}
                        onChange={(e) => cambiar(j.clave, { bot: e.target.checked })}
                      />
                      <span>Bot ({j.nombre || `jugador ${i + 1}`})</span>
                    </label>
                    <button
                      type="button"
                      className="boton"
                      disabled={jugadores.length <= minJug}
                      aria-label={`Quitar a ${j.nombre || `jugador ${i + 1}`}`}
                      onClick={() => setJugadores((js) => js.filter((x) => x.clave !== j.clave))}
                    >
                      Quitar
                    </button>
                  </li>
                );
              })}
            </ul>
            <button
              type="button"
              className="boton"
              disabled={jugadores.length >= maxJug}
              onClick={() => setJugadores((js) => [...js, nuevoJugador(js)])}
            >
              Añadir jugador
            </button>
          </fieldset>
        }
      />

      <div aria-live="polite" className="validacion">
        {!validacion.ok && (
          <p className="aviso error" role="status">
            {validacion.motivo}
          </p>
        )}
      </div>

      <div className="acciones-fila">
        <button
          type="button"
          className="boton primario grande"
          disabled={!validacion.ok}
          onClick={alEmpezar}
        >
          Empezar
        </button>
        <button type="button" className="boton" onClick={irAInicio}>
          Volver al inicio
        </button>
      </div>
    </main>
  );
}
