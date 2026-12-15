import { useEffect, useRef, useState } from "react";
import type { MensajeChat, PublicGameState } from "@territorios/shared";
import { sonar } from "../audio/efectos";
import { MAX_CHAT } from "../sesion/comun/chat";
import type { SesionRemota } from "../sesion/remota/SesionRemota";
import { infoColor } from "./colores";
import "./chat.css";

/** Chat de la sala: los mensajes y el campo para escribir (lobby y partida). */
export function Chat({
  sesion,
  jugadores,
}: {
  sesion: SesionRemota;
  jugadores: PublicGameState["players"];
}) {
  const mensajes = sesion.chat();
  const [texto, setTexto] = useState("");
  const lista = useRef<HTMLOListElement>(null);
  const ultimo = mensajes.at(-1)?.id;
  useEffect(() => {
    const el = lista.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ultimo]);

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const limpio = texto.trim();
    // Sin conexión el texto se queda en el campo para intentarlo después.
    if (limpio !== "" && sesion.enviarChat(limpio)) setTexto("");
  }

  return (
    <section className="panel-lateral chat" aria-label="Chat">
      <h2>Chat</h2>
      <ol ref={lista} className="lista-plana chat-mensajes" aria-live="polite">
        {mensajes.length === 0 && <li className="detalle">Aún no hay mensajes.</li>}
        {mensajes.map((m) => {
          const j = m.player !== null ? jugadores[m.player] : undefined;
          return (
            <li key={m.id}>
              <strong
                style={
                  j
                    ? { color: `color-mix(in srgb, ${infoColor(j.color).css} 55%, #fff)` }
                    : undefined
                }
              >
                {m.nombre}
              </strong>{" "}
              <span>{m.texto}</span>
            </li>
          );
        })}
      </ol>
      <form className="chat-escribir" onSubmit={enviar}>
        <input
          type="text"
          aria-label="Escribe un mensaje"
          placeholder="Escribe un mensaje"
          maxLength={MAX_CHAT}
          autoComplete="off"
          enterKeyHint="send"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
        />
        <button
          type="submit"
          className="boton primario"
          aria-label="Enviar"
          disabled={texto.trim() === ""}
        >
          ➤
        </button>
      </form>
    </section>
  );
}

/** Cuánto se ve sobre el mapa un mensaje recién llegado. */
const GLOBO_MS = 5000;

/**
 * Mensajes sin leer y el que acaba de llegar (para el globo). Con el chat `abierto` todo cuenta como
 * leído; los que ya estaban al entrar, también.
 */
export function useChatNuevo(
  sesion: SesionRemota | null,
  abierto: boolean,
): { sinLeer: number; globo: MensajeChat | null } {
  const mensajes = sesion?.chat?.() ?? [];
  const ultimo = mensajes.at(-1) ?? null;
  const idUltimo = ultimo?.id ?? 0;
  const [leido, setLeido] = useState(idUltimo);
  const [visto, setVisto] = useState(idUltimo);
  if (abierto && leido !== idUltimo) {
    setLeido(idUltimo);
    setVisto(idUltimo);
  }
  const yo = sesion?.yo() ?? "";
  const propio = ultimo !== null && ultimo.player !== null && ultimo.player === yo;
  const hayGlobo = !abierto && !propio && idUltimo > visto;
  useEffect(() => {
    if (!hayGlobo) return;
    sonar("toque");
    const t = window.setTimeout(() => setVisto(idUltimo), GLOBO_MS);
    return () => window.clearTimeout(t);
  }, [hayGlobo, idUltimo]);
  return {
    sinLeer: mensajes.filter((m) => m.id > leido && m.player !== yo).length,
    globo: hayGlobo ? ultimo : null,
  };
}
