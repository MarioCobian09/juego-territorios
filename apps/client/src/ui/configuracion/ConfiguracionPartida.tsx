// Configuración de la partida (modo, mapa, preparación y, en línea, ajustes de la sala), con la
// validación en vivo. La usan `Preparar` (partida local) y el lobby (solo el anfitrión la edita;
// los demás la ven en lectura, sin controles).
import { useMemo, type ReactNode } from "react";
import type { GameMode, PlayerColor } from "@territorios/shared";
import {
  construirConfig,
  nombreDeModo,
  opcionesDeMapa,
  validarPreparacion,
} from "../../sesion/local/preparacion";
import { MAPA_REINOS } from "../../sesion/comun/reinos";
import { modoDeAjustes, type AjustesPartida, type AjustesSala } from "../../sesion/comun/lobby";
import { preparacionDe, TEXTO_PREPARACION } from "../../sesion/comun/opcionesPartida";
import { VistaMapa } from "../VistaMapa";
import { OpcionesInicio, type InicioProps } from "./OpcionesInicio";
import { TarjetasMapa } from "./TarjetasMapa";
import { TarjetasModo } from "./TarjetasModo";
import "./configuracion.css";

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
  /** Cómo empezará la partida y cómo cambiarlo. */
  inicio: InicioProps;
  /** Muestra solo esa parte (las etapas de Preparar); sin él, todo junto (el lobby). */
  solo?: "modo" | "mapa" | "preparacion";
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
  alConfirmarRondas,
  inicio,
  solo,
}: ConfiguracionPartidaProps) {
  const ver = (parte: "modo" | "mapa" | "preparacion") => solo === undefined || solo === parte;
  const mapas = useMemo(() => opcionesDeMapa(), []);
  const mapa = mapas.find((m) => m.id === ajustes.mapa);

  if (soloLectura) {
    return (
      <section className="config-lectura" aria-label="Configuración de la partida">
        <h2>Configuración</h2>
        <dl className="datos">
          <dt>Mapa</dt>
          <dd>
            {mapa?.nombre ?? ajustes.mapa}
            <VistaMapa mapa={ajustes.mapa} nombre={mapa?.nombre ?? ajustes.mapa} />
          </dd>
          <dt>Preparación</dt>
          <dd>{TEXTO_PREPARACION[preparacionDe(inicio.config)].nombre}</dd>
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
              <dt>Lugares especiales</dt>
              <dd>{sala.ajustes.dinamicas ? "Sí, al azar" : "No"}</dd>
              <dt>Espectadores</dt>
              <dd>{sala.ajustes.espectadores ? "Permitidos" : "No permitidos"}</dd>
            </>
          )}
        </dl>
      </section>
    );
  }

  // En un mismo dispositivo elegir un modo de 3 añade el bot que falta: no se bloquea por eso.
  const paraModos =
    sala || jugadores.length >= 3
      ? jugadores
      : [...jugadores, { nombre: "Otro", color: "black" as PlayerColor, bot: true }];
  const configDe = (modo: GameMode) =>
    construirConfig({
      // Elegir Reinos cambia solo el mapa a Europa: no se bloquea por estar en otro.
      mapa: modo.type === "reinos" ? MAPA_REINOS : ajustes.mapa,
      preset: ajustes.preset === "custom" ? "recommended" : ajustes.preset,
      modo,
      jugadores: paraModos.length,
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
    const v = validarPreparacion(configDe(modo), paraModos);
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
      {ver("modo") && (
        <Apartado
          titulo="Modo de victoria"
          valor={`${nombreDeModo(ajustes.modo)}${ajustes.modo === "turn-limit" ? ` · ${ajustes.rondas} rondas` : ""}`}
          plegable={plegable}
        >
          <TarjetasModo
            ajustes={ajustes}
            alCambiar={alCambiar}
            motivo={motivoDeModo}
            {...(alConfirmarRondas ? { alConfirmarRondas } : {})}
          />
        </Apartado>
      )}

      {ver("mapa") && (
        <Apartado titulo="Mapa" valor={mapa?.nombre ?? ajustes.mapa} plegable={plegable}>
          <TarjetasMapa
            mapas={mapas}
            elegido={ajustes.mapa}
            // En línea elegir otro mapa deja Reinos (lo hace el servidor): no se bloquean.
            modo={sala ? "world-conquest" : ajustes.modo}
            jugadores={jugadores.length}
            alElegir={(m) => alCambiar({ mapa: m })}
          />
        </Apartado>
      )}

      {ver("preparacion") && (
        <Apartado
          titulo="Preparación"
          valor={TEXTO_PREPARACION[preparacionDe(inicio.config)].nombre}
          plegable={plegable}
        >
          <OpcionesInicio inicio={inicio} jugadores={jugadores.length} />
        </Apartado>
      )}

      {sala && solo === undefined && (
        <Apartado
          titulo="Turnos y sala"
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
