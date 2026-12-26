import { useEffect, useRef, useState } from "react";
import type { GameEvent, PlayerId } from "@territorios/shared";
import type { EstadoMapa } from "../../../mapa/tipos";
import type { Sesion } from "../../../sesion/tipos";
import { COLOR_NEUTRAL, infoColor } from "../../colores";
import { resumirTirada, type ResumenTirada } from "../resumen";
import { hayWebGL } from "./BatallaDados";

/**
 * Animación de una tirada por fases (ADR-0029): se abre con el mapa de antes, los dados 3D ruedan,
 * y al cerrarse el mapa pasa al estado real (bajas y conquista). La misma pieza sirve en local
 * (los eventos llegan al enviar) y en línea (llegan después, también a quien defiende).
 */
export interface Batalla {
  clave: number;
  resumen: ResumenTirada;
  colorAtacante: string;
  colorDefensor: string;
  /** Mapa de antes de la tirada: se muestra hasta que acaba la animación (bajas y conquista, después). */
  estadoAntes: EstadoMapa;
  /** Dueño del territorio atacado antes de la tirada (tarjeta del rival y etiqueta, hasta el final). */
  defensor: PlayerId | "neutral" | undefined;
}

/** Tiradas que pueden esperar a que acabe la que se anima. */
const MAX_COLA = 2;

export function useBatalla(sesion: Sesion, visor: PlayerId) {
  const [batalla, setBatalla] = useState<Batalla | null>(null);
  const contador = useRef(0);
  // Una tirada que llega mientras otra se anima espera su turno (antes la cortaba y se volvía a tirar).
  const activa = useRef(false);
  const cola = useRef<Batalla[]>([]);

  /** Ya no queda ninguna por ver: los bots del servidor pueden seguir (ADR-0048). */
  const alAcabar = () => sesion.visto?.();

  /** Abre la animación (sin WebGL no hay: el mapa pasa directo al estado nuevo). */
  function abrir(
    resumen: ResumenTirada,
    atacante: PlayerId,
    defensor: PlayerId | "neutral" | null | undefined,
    estadoAntes: EstadoMapa,
  ): void {
    if (!hayWebGL()) return alAcabar();
    const jugadores = sesion.vista(visor).publico.players;
    const jugadorAt = jugadores[atacante];
    const jugadorDef = defensor && defensor !== "neutral" ? jugadores[defensor] : undefined;
    const nueva: Batalla = {
      clave: ++contador.current,
      resumen,
      colorAtacante: jugadorAt ? infoColor(jugadorAt.color).css : "#4aa3e8",
      colorDefensor: jugadorDef ? infoColor(jugadorDef.color).css : COLOR_NEUTRAL,
      estadoAntes,
      defensor: defensor ?? undefined,
    };
    if (activa.current) {
      cola.current.push(nueva);
      // Si el otro tira más rápido de lo que aquí se anima, se saltan las más viejas: no se acumula retraso.
      if (cola.current.length > MAX_COLA) cola.current.shift();
      return;
    }
    activa.current = true;
    setBatalla(nueva);
  }

  function cerrar(): void {
    const siguiente = cola.current.shift();
    const veia = activa.current;
    activa.current = siguiente !== undefined;
    setBatalla(siguiente ?? null);
    if (veia && siguiente === undefined) alAcabar();
  }

  /** Cambiar de fase deja de mirar el combate: también se olvida lo que esperaba. */
  function cerrarTodo(): void {
    cola.current = [];
    cerrar();
  }

  return { batalla, abrir, cerrar, cerrarTodo };
}

/**
 * En línea: abre la batalla cuando llegan del servidor los eventos de una tirada en la que el visor
 * ataca o defiende. El mapa de antes es el del último render. En local no hace nada (no hay contador).
 */
export function useBatallaRemota(opciones: {
  contadorEventos: number | undefined;
  registro: readonly GameEvent[];
  visor: PlayerId;
  estado: EstadoMapa;
  alLlegar: (
    resumen: ResumenTirada,
    atacante: PlayerId,
    defensor: PlayerId | "neutral",
    estadoAntes: EstadoMapa,
  ) => void;
}): void {
  const { contadorEventos, registro, visor, estado } = opciones;
  const alLlegar = useRef(opciones.alLlegar);
  const estadoPrevio = useRef(estado);
  const vistos = useRef(contadorEventos);
  useEffect(() => {
    alLlegar.current = opciones.alLlegar;
    if (contadorEventos === undefined) return;
    const nuevos = contadorEventos - (vistos.current ?? contadorEventos);
    vistos.current = contadorEventos;
    if (nuevos <= 0) return;
    const recientes = registro.slice(-nuevos);
    const mia = recientes.find(
      (e) => e.type === "BATTLE_RESOLVED" && (e.attacker === visor || e.defender === visor),
    );
    const resumen = resumirTirada(recientes);
    if (resumen && mia?.type === "BATTLE_RESOLVED") {
      alLlegar.current(resumen, mia.attacker, mia.defender, estadoPrevio.current);
    }
  });
  useEffect(() => {
    estadoPrevio.current = estado;
  });
}
