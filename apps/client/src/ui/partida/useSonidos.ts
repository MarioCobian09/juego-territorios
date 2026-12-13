// Qué suena y cuándo (ADR-0030): se deduce de lo que cambia en pantalla. Lo propio de cada gesto (tocar
// un territorio, colocar, los dados) suena donde ocurre; aquí va lo que pasa solo.
import { useEffect, useRef } from "react";
import { sonar } from "../../audio/efectos";
import { instalarAudio } from "../../audio/motor";
import { ponerMusica } from "../../audio/musica";
import type { AtaqueBot } from "./ataqueBot";

/** Llama a `f` cuando `valor` cambia (no al montar). */
function useAlCambiar<T>(valor: T, f: (ahora: T, antes: T) => void): void {
  const previo = useRef(valor);
  const alCambiar = useRef(f);
  useEffect(() => {
    alCambiar.current = f;
  });
  useEffect(() => {
    if (Object.is(previo.current, valor)) return;
    const antes = previo.current;
    previo.current = valor;
    alCambiar.current(valor, antes);
  }, [valor]);
}

export function useSonidos(o: {
  fase: string;
  menuAbierto: boolean;
  /** Se acerca la cámara a una pelea (antes de que caigan los dados). */
  luchando: boolean;
  deBot: AtaqueBot;
}): void {
  useEffect(() => {
    instalarAudio();
    const parar = ponerMusica();
    // Un toque de botón suena igual en todas partes; los que tienen su propio sonido se excluyen.
    const alPulsar = (e: MouseEvent) => {
      const b = e.target instanceof Element ? e.target.closest("button") : null;
      if (b && !b.disabled && !b.closest(".botones-circulo, .hud-botones, .hud-fases"))
        sonar("boton");
    };
    document.addEventListener("click", alPulsar);
    return () => {
      parar();
      document.removeEventListener("click", alPulsar);
    };
  }, []);
  useAlCambiar(o.fase, () => sonar("fase"));
  useAlCambiar(o.menuAbierto, (abierto) => sonar(abierto ? "menuAbrir" : "menuCerrar"));
  useAlCambiar(o.luchando, (si) => {
    if (si) sonar("suspenso");
  });
  useAlCambiar(o.deBot.estallidos?.clave ?? null, (clave) => {
    if (clave !== null) sonar("explosionLejana");
  });
  useAlCambiar(o.deBot.colocacion?.clave ?? null, (clave) => {
    if (clave !== null) sonar("tropas", o.deBot.colocacion?.n ?? 1);
  });
}
