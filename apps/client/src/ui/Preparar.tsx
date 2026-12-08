import { useMemo, useState } from "react";
import type { GameMode, PlayerColor } from "@territorios/shared";
import { useApp } from "../estado/app";
import {
  construirConfig,
  MAX_RONDAS,
  nombreDeModo,
  opcionesDeMapa,
  presets,
  validarPreparacion,
  type PresetId,
} from "../sesion/local/preparacion";
import { COLORES, infoColor } from "./colores";

interface JugadorForm {
  clave: number;
  nombre: string;
  color: PlayerColor;
  bot: boolean;
}

const TIPOS_MODO: GameMode["type"][] = [
  "world-conquest",
  "secret-missions",
  "headquarters",
  "turn-limit",
];

const DESCRIPCION_MODO: Record<GameMode["type"], string> = {
  "world-conquest": "Gana quien elimina a todos los demás.",
  "secret-missions": "Cada jugador recibe una misión secreta; gana quien la cumple primero.",
  headquarters: "Cada jugador oculta un cuartel; gana quien captura los de los rivales.",
  "turn-limit": "Termina tras un número de rondas; gana quien tiene más territorios.",
};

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
  const listaPresets = useMemo(() => presets(), []);

  const [mapaId, setMapaId] = useState(mapas[0]?.id ?? "clasico");
  const [jugadores, setJugadores] = useState<JugadorForm[]>(() => jugadoresIniciales(2));
  const [preset, setPreset] = useState<PresetId>("recommended");
  const [tipoModo, setTipoModo] = useState<GameMode["type"]>("world-conquest");
  const [rondas, setRondas] = useState("20");
  const [cuartelCorto, setCuartelCorto] = useState(false);

  const mapa = mapas.find((m) => m.id === mapaId);
  const minJug = mapa?.jugadoresMin ?? 2;
  const maxJug = Math.min(6, mapa?.jugadoresMax ?? 6);

  function modoDe(tipo: GameMode["type"]): GameMode {
    switch (tipo) {
      case "headquarters":
        return { type: "headquarters", short: cuartelCorto };
      case "turn-limit":
        return { type: "turn-limit", rounds: Number(rondas) };
      case "secret-missions":
        return { type: "secret-missions" };
      default:
        return { type: "world-conquest" };
    }
  }

  const configDe = (tipo: GameMode["type"]) =>
    construirConfig({ mapa: mapaId, preset, modo: modoDe(tipo), jugadores: jugadores.length });
  const validacion = validarPreparacion(configDe(tipoModo), jugadores);
  // ¿Qué modos no se pueden elegir con estos jugadores? Solo cuenta lo propio del modo: si el
  // fallo es de otra parte (nombres, colores…), también falla el modo base y no se culpa al modo.
  const baseOk = validarPreparacion(configDe("world-conquest"), jugadores).ok;
  const motivoDeModo = (t: GameMode["type"]): string | null => {
    if (!baseOk) return null;
    const probe = construirConfig({
      mapa: mapaId,
      preset,
      modo: t === "turn-limit" ? { type: t, rounds: 20 } : modoDe(t),
      jugadores: jugadores.length,
    });
    const v = validarPreparacion(probe, jugadores);
    return v.ok ? null : v.motivo;
  };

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

      <fieldset>
        <legend>Mapa</legend>
        <div className="tarjetas">
          {mapas.map((m) => (
            <label key={m.id} className={`tarjeta${m.id === mapaId ? " elegida" : ""}`}>
              <input
                type="radio"
                name="mapa"
                value={m.id}
                checked={m.id === mapaId}
                onChange={() => elegirMapa(m.id)}
              />
              <span className="tarjeta-titulo">{m.nombre}</span>
              <span className="tarjeta-detalle">
                {m.territorios} territorios · {m.jugadoresMin} a {m.jugadoresMax} jugadores
              </span>
            </label>
          ))}
        </div>
      </fieldset>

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

      <fieldset>
        <legend>Reglas</legend>
        {listaPresets.map((p) => (
          <label key={p.id} className="opcion">
            <input
              type="radio"
              name="preset"
              value={p.id}
              checked={preset === p.id}
              onChange={() => setPreset(p.id)}
            />
            <span>
              <strong>{p.nombre}</strong>
              <small className="detalle">{p.descripcion}</small>
            </span>
          </label>
        ))}
      </fieldset>

      <fieldset>
        <legend>Modo de victoria</legend>
        {TIPOS_MODO.map((t) => {
          const motivo = motivoDeModo(t);
          const idMotivo = `motivo-${t}`;
          return (
            <div key={t}>
              <label className="opcion">
                <input
                  type="radio"
                  name="modo"
                  value={t}
                  checked={tipoModo === t}
                  disabled={motivo !== null && t !== tipoModo}
                  aria-describedby={idMotivo}
                  onChange={() => setTipoModo(t)}
                />
                <span>
                  <strong>{nombreDeModo(t)}</strong>
                  <small className="detalle">{DESCRIPCION_MODO[t]}</small>
                </span>
              </label>
              <small id={idMotivo} className="motivo">
                {motivo ?? ""}
              </small>
            </div>
          );
        })}
        {tipoModo === "turn-limit" && (
          <label className="campo">
            <span>Número de rondas</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_RONDAS}
              value={rondas}
              onChange={(e) => setRondas(e.target.value)}
            />
          </label>
        )}
        {tipoModo === "headquarters" && (
          <label className="casilla">
            <input
              type="checkbox"
              checked={cuartelCorto}
              onChange={(e) => setCuartelCorto(e.target.checked)}
            />
            <span>Objetivo reducido (partida más corta)</span>
          </label>
        )}
      </fieldset>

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
