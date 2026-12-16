// Configuración de la partida (mapa, reglas, modo y, en línea, ajustes de la sala), con la
// validación en vivo. La usan `Preparar` (partida local) y el lobby (solo el anfitrión la edita;
// los demás la ven en lectura, sin controles).
import { useMemo, type ReactNode } from "react";
import type { GameConfig, GameMode, PlayerColor } from "@territorios/shared";
import {
  construirConfig,
  MAX_RONDAS,
  nombreDeModo,
  opcionesDeMapa,
  presets,
  validarPreparacion,
} from "../../sesion/local/preparacion";
import { MAPA_REINOS } from "../../sesion/comun/reinos";
import { modoDeAjustes, type AjustesPartida, type AjustesSala } from "../../sesion/comun/lobby";
import { VistaMapa } from "../VistaMapa";

const TIPOS_MODO: GameMode["type"][] = [
  "world-conquest",
  "secret-missions",
  "headquarters",
  "turn-limit",
  "reinos",
];

const DESCRIPCION_MODO: Record<GameMode["type"], string> = {
  "world-conquest": "Gana quien elimina a todos los demás.",
  "secret-missions": "Cada jugador recibe una misión secreta; gana quien la cumple primero.",
  headquarters: "Cada jugador oculta un cuartel; gana quien captura los de los rivales.",
  "turn-limit": "Termina tras un número de rondas; gana quien tiene más territorios.",
  reinos:
    "Otro juego: cartas secretas, castillos, oro y cuatro tropas. Gana quien reúne las coronas. Hasta 6 jugadores, en Europa.",
};

/** Opciones del tiempo por turno (segundos; `null` = sin límite). */
const TEMPORIZADORES: { valor: number | null; texto: string }[] = [
  { valor: null, texto: "Sin límite" },
  { valor: 30, texto: "30 segundos" },
  { valor: 60, texto: "1 minuto" },
  { valor: 120, texto: "2 minutos" },
  { valor: 300, texto: "5 minutos" },
];

/** Texto del tiempo por turno, también para valores que no están en la lista. */
function textoTemporizador(valor: number | null): string {
  if (valor === null) return "Sin límite";
  return TEMPORIZADORES.find((t) => t.valor === valor)?.texto ?? `${valor} segundos`;
}

export interface JugadorValidable {
  nombre: string;
  color: PlayerColor;
  bot: boolean;
}

export interface ConfiguracionPartidaProps {
  ajustes: AjustesPartida;
  alCambiar(cambio: Partial<AjustesPartida>): void;
  /** Los jugadores de ahora: de ellos depende qué modos se pueden elegir. */
  jugadores: readonly JugadorValidable[];
  /** Sin controles: solo el resumen (los que no son anfitrión). */
  soloLectura?: boolean;
  /** Ajustes propios de la sala en línea (cupo, tiempo por turno, espectadores). */
  sala?: { ajustes: AjustesSala; alCambiar(cambio: Partial<AjustesSala>): void };
  /** Se llamó al terminar de escribir las rondas (al salir del campo; sin atajos de teclado, ADR-0025). */
  alConfirmarRondas?: () => void;
  /** Contenido propio de la pantalla que va entre el mapa y las reglas (la lista de jugadores de Preparar). */
  entreMapaYReglas?: ReactNode;
  /** Reparto de territorios y ejércitos iniciales (partida local; en línea lo pone la sala). */
  reparto?: {
    territorios: GameConfig["territoryDistribution"];
    colocacion: GameConfig["initialPlacement"];
    alCambiar(c: {
      territorios?: GameConfig["territoryDistribution"];
      colocacion?: GameConfig["initialPlacement"];
    }): void;
  };
  /** Muestra solo esa parte (las etapas de Preparar); sin él, todo junto (el lobby). */
  solo?: "mapa" | "reglas" | "modo";
}

/** Un apartado de la configuración; plegable (la sala) enseña lo elegido y se abre al tocarlo. */
function Apartado({
  titulo,
  valor,
  plegable,
  children,
}: {
  titulo: string;
  valor: string;
  plegable: boolean;
  children: ReactNode;
}) {
  const campos = (
    <fieldset>
      <legend className={plegable ? "solo-lector" : undefined}>{titulo}</legend>
      {children}
    </fieldset>
  );
  if (!plegable) return campos;
  return (
    <details className="apartado" name="configuracion-sala">
      <summary>
        <span className="apartado-titulo">{titulo}</span>
        <span className="apartado-valor">{valor}</span>
      </summary>
      {campos}
    </details>
  );
}

const TEXTO_COLOCACION: Record<AjustesSala["colocacion"], string> = {
  automatic: "Se reparten solos (cada quien empieza con sus ejércitos ya puestos)",
  "one-by-one": "Cada quien los coloca, por turnos (todos lo ven)",
  simultaneous: "Todos a la vez (en secreto hasta que todos confirmen)",
};

const TEXTO_REPARTO: Record<AjustesSala["reparto"], string> = {
  random: "Se reparten al azar",
  draft: "Cada quien elige los suyos, por turnos",
};

const TEXTO_DADOS_DEFENSOR: Record<AjustesSala["dadosDefensor"], string> = {
  "defender-chooses": "El defensor elige (1 o 2 dados)",
  "auto-max": "Siempre el máximo (2 dados si puede)",
};

export function ConfiguracionPartida({
  ajustes,
  alCambiar,
  jugadores,
  soloLectura = false,
  sala,
  reparto,
  alConfirmarRondas,
  entreMapaYReglas,
  solo,
}: ConfiguracionPartidaProps) {
  const ver = (parte: "mapa" | "reglas" | "modo") => solo === undefined || solo === parte;
  const mapas = useMemo(() => opcionesDeMapa(), []);
  const listaPresets = useMemo(() => presets(), []);
  const mapa = mapas.find((m) => m.id === ajustes.mapa);

  if (soloLectura) {
    const preset = listaPresets.find((p) => p.id === ajustes.preset);
    return (
      <section className="config-lectura" aria-label="Configuración de la partida">
        <h2>Configuración</h2>
        <dl className="datos">
          <dt>Mapa</dt>
          <dd>
            {mapa?.nombre ?? ajustes.mapa}
            <VistaMapa mapa={ajustes.mapa} nombre={mapa?.nombre ?? ajustes.mapa} />
          </dd>
          <dt>Reglas</dt>
          <dd>{preset?.nombre ?? "Personalizadas"}</dd>
          <dt>Modo de victoria</dt>
          <dd>
            {nombreDeModo(ajustes.modo)}
            {ajustes.modo === "turn-limit" ? ` (${ajustes.rondas} rondas)` : ""}
            {ajustes.modo === "headquarters" && ajustes.cuartelCorto ? " (objetivo reducido)" : ""}
          </dd>
          {sala && (
            <>
              <dt>Máximo de jugadores</dt>
              <dd>{sala.ajustes.cupo}</dd>
              <dt>Tiempo por turno</dt>
              <dd>{textoTemporizador(sala.ajustes.temporizador)}</dd>
              <dt>Territorios</dt>
              <dd>{TEXTO_REPARTO[sala.ajustes.reparto]}</dd>
              <dt>Ejércitos iniciales</dt>
              <dd>{TEXTO_COLOCACION[sala.ajustes.colocacion]}</dd>
              <dt>Dados del defensor</dt>
              <dd>{TEXTO_DADOS_DEFENSOR[sala.ajustes.dadosDefensor]}</dd>
              <dt>Espectadores</dt>
              <dd>{sala.ajustes.espectadores ? "Permitidos" : "No permitidos"}</dd>
            </>
          )}
        </dl>
      </section>
    );
  }

  const configDe = (modo: GameMode) =>
    construirConfig({
      // Elegir Reinos cambia solo el mapa a Europa: no se bloquea por estar en otro.
      mapa: modo.type === "reinos" ? MAPA_REINOS : ajustes.mapa,
      preset: ajustes.preset === "custom" ? "recommended" : ajustes.preset,
      modo,
      jugadores: jugadores.length,
    });
  // ¿Qué modos no se pueden elegir con estos jugadores? Solo cuenta lo propio del modo: si el
  // fallo es de otra parte (nombres, colores…), también falla el modo base y no se culpa al modo.
  const baseOk = validarPreparacion(configDe({ type: "world-conquest" }), jugadores).ok;
  const motivoDeModo = (t: GameMode["type"]): string | null => {
    if (!baseOk) return null;
    const modo =
      t === "turn-limit"
        ? ({ type: t, rounds: 20 } as const)
        : modoDeAjustes({ ...ajustes, modo: t });
    const v = validarPreparacion(configDe(modo), jugadores);
    return v.ok ? null : v.motivo;
  };

  const cupoMin = Math.max(2, mapa?.jugadoresMin ?? 2, jugadores.length);
  const cupoMax = mapa?.jugadoresMax ?? 6;
  const cupos = Array.from({ length: Math.max(0, cupoMax - cupoMin + 1) }, (_, i) => cupoMin + i);
  const temporizadores = TEMPORIZADORES.some((t) => t.valor === sala?.ajustes.temporizador)
    ? TEMPORIZADORES
    : [
        ...TEMPORIZADORES,
        {
          valor: sala?.ajustes.temporizador ?? null,
          texto: textoTemporizador(sala?.ajustes.temporizador ?? null),
        },
      ];

  const plegable = sala !== undefined && solo === undefined;
  return (
    <>
      {ver("mapa") && (
        <Apartado titulo="Mapa" valor={mapa?.nombre ?? ajustes.mapa} plegable={plegable}>
          <div className="tarjetas">
            {mapas.map((m) => {
              const excede = sala !== undefined && m.jugadoresMax < jugadores.length;
              return (
                <label
                  key={m.id}
                  className={`tarjeta${m.id === ajustes.mapa ? " elegida" : ""}`}
                  aria-disabled={excede || undefined}
                >
                  <input
                    type="radio"
                    name="mapa"
                    value={m.id}
                    checked={m.id === ajustes.mapa}
                    disabled={excede}
                    onChange={() => alCambiar({ mapa: m.id })}
                  />
                  <span className="tarjeta-titulo">{m.nombre}</span>
                  <span className="tarjeta-detalle">
                    {m.territorios} territorios · {m.jugadoresMin} a {m.jugadoresMax} jugadores
                  </span>
                  {excede && (
                    <span className="tarjeta-detalle motivo-tarjeta">
                      No caben todos los de la sala.
                    </span>
                  )}
                </label>
              );
            })}
          </div>
          <VistaMapa mapa={ajustes.mapa} nombre={mapa?.nombre ?? ajustes.mapa} />
        </Apartado>
      )}

      {solo === undefined && entreMapaYReglas}

      {ver("reglas") && (
        <Apartado
          titulo="Reglas"
          valor={listaPresets.find((p) => p.id === ajustes.preset)?.nombre ?? "Personalizadas"}
          plegable={plegable}
        >
          {listaPresets.map((p) => (
            <label key={p.id} className="opcion">
              <input
                type="radio"
                name="preset"
                value={p.id}
                checked={ajustes.preset === p.id}
                onChange={() => alCambiar({ preset: p.id })}
              />
              <span>
                <strong>{p.nombre}</strong>
                <small className="detalle">{p.descripcion}</small>
              </span>
            </label>
          ))}
          {ajustes.preset === "custom" && (
            <p className="detalle">Reglas personalizadas: elige un preset para volver a uno.</p>
          )}
          {reparto && (
            <>
              <label className="campo">
                <span>Territorios</span>
                <select
                  value={reparto.territorios}
                  onChange={(e) =>
                    reparto.alCambiar({
                      territorios: e.target.value as GameConfig["territoryDistribution"],
                    })
                  }
                >
                  <option value="random">Se reparten al azar</option>
                  <option value="draft">Cada quien elige los suyos, por turnos</option>
                </select>
              </label>
              <label className="campo">
                <span>Ejércitos iniciales</span>
                <select
                  value={reparto.colocacion}
                  onChange={(e) =>
                    reparto.alCambiar({
                      colocacion: e.target.value as GameConfig["initialPlacement"],
                    })
                  }
                >
                  {(Object.keys(TEXTO_COLOCACION) as AjustesSala["colocacion"][]).map((k) => (
                    <option key={k} value={k}>
                      {TEXTO_COLOCACION[k]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </Apartado>
      )}

      {ver("modo") && (
        <Apartado
          titulo="Modo de victoria"
          valor={`${nombreDeModo(ajustes.modo)}${ajustes.modo === "turn-limit" ? ` · ${ajustes.rondas} rondas` : ""}`}
          plegable={plegable}
        >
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
                    checked={ajustes.modo === t}
                    disabled={motivo !== null && t !== ajustes.modo}
                    aria-describedby={idMotivo}
                    onChange={() => alCambiar({ modo: t })}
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
          {ajustes.modo === "turn-limit" && (
            <label className="campo">
              <span>Número de rondas</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={MAX_RONDAS}
                value={ajustes.rondas}
                onChange={(e) => alCambiar({ rondas: e.target.value })}
                onBlur={alConfirmarRondas}
              />
            </label>
          )}
          {ajustes.modo === "headquarters" && (
            <label className="casilla">
              <input
                type="checkbox"
                checked={ajustes.cuartelCorto}
                onChange={(e) => alCambiar({ cuartelCorto: e.target.checked })}
              />
              <span>Objetivo reducido (partida más corta)</span>
            </label>
          )}
        </Apartado>
      )}

      {sala && solo === undefined && (
        <Apartado
          titulo="Turnos y reparto"
          valor={`Hasta ${sala.ajustes.cupo} · ${textoTemporizador(sala.ajustes.temporizador)}`}
          plegable={plegable}
        >
          <label className="campo">
            <span>Máximo de jugadores</span>
            <select
              value={sala.ajustes.cupo}
              onChange={(e) => sala.alCambiar({ cupo: Number(e.target.value) })}
            >
              {cupos.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Territorios</span>
            <select
              value={sala.ajustes.reparto}
              onChange={(e) =>
                sala.alCambiar({ reparto: e.target.value as AjustesSala["reparto"] })
              }
            >
              {(Object.keys(TEXTO_REPARTO) as AjustesSala["reparto"][]).map((k) => (
                <option key={k} value={k}>
                  {TEXTO_REPARTO[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Ejércitos iniciales</span>
            <select
              value={sala.ajustes.colocacion}
              onChange={(e) =>
                sala.alCambiar({ colocacion: e.target.value as AjustesSala["colocacion"] })
              }
            >
              {(Object.keys(TEXTO_COLOCACION) as AjustesSala["colocacion"][]).map((k) => (
                <option key={k} value={k}>
                  {TEXTO_COLOCACION[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Dados del defensor</span>
            <select
              value={sala.ajustes.dadosDefensor}
              onChange={(e) =>
                sala.alCambiar({ dadosDefensor: e.target.value as AjustesSala["dadosDefensor"] })
              }
            >
              {(Object.keys(TEXTO_DADOS_DEFENSOR) as AjustesSala["dadosDefensor"][]).map((k) => (
                <option key={k} value={k}>
                  {TEXTO_DADOS_DEFENSOR[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Tiempo por turno</span>
            <select
              value={String(sala.ajustes.temporizador)}
              onChange={(e) =>
                sala.alCambiar({
                  temporizador: e.target.value === "null" ? null : Number(e.target.value),
                })
              }
            >
              {temporizadores.map((t) => (
                <option key={String(t.valor)} value={String(t.valor)}>
                  {t.texto}
                </option>
              ))}
            </select>
          </label>
          <label className="casilla">
            <input
              type="checkbox"
              checked={sala.ajustes.espectadores}
              onChange={(e) => sala.alCambiar({ espectadores: e.target.checked })}
            />
            <span>Permitir espectadores</span>
          </label>
        </Apartado>
      )}
    </>
  );
}
