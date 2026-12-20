import { useState } from "react";
import { createPortal } from "react-dom";
import type { SiluetaCarta } from "../cartas/siluetasCartas";
import { SiluetaZona } from "./SiluetaZona";
import type { MisionEnMapa } from "./misionMapa";
import "./mision.css";

const DIBUJO = { territorios: "🚩", fortalezas: "🛡️", rival: "🎯" } as const;

/** La carta de tu misión: entra boca abajo, se voltea y la explica; «Entendido» la guarda en 🎯. */
export function RevelarMision({
  texto,
  info,
  siluetas,
  alVer,
  alGuardar,
}: {
  texto: string;
  info: MisionEnMapa;
  siluetas: Map<string, SiluetaCarta>;
  alVer(): void;
  alGuardar(): void;
}) {
  const [guardando, setGuardando] = useState(false);
  const guardar = () => {
    const reducir = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? true;
    if (reducir) return alGuardar();
    setGuardando(true);
    window.setTimeout(alGuardar, 420);
  };
  return createPortal(
    <div
      className={`mision-velo${guardando ? " guardando" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Tu misión secreta"
    >
      <div className="mision-carta">
        <div className="mision-giro">
          <div className="mision-dorso" aria-hidden="true">
            <span>?</span>
          </div>
          <div className="mision-frente">
            <p className="mision-rotulo">Tu misión secreta</p>
            {info.tipo === "zonas" ? (
              <ul className="mision-zonas">
                {info.partes.map((p) => (
                  <li key={p.id} style={{ "--z": p.color } as React.CSSProperties}>
                    <SiluetaZona territorios={p.territorios} siluetas={siluetas} color={p.color} />
                    <strong>{p.nombre}</strong>
                    <span>{p.opcional ? "o la que quieras" : `${p.total} territorios`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <span className="mision-dibujo" aria-hidden="true">
                {DIBUJO[info.tipo]}
              </span>
            )}
            <p className="mision-texto">{texto}</p>
          </div>
        </div>
      </div>
      <div className="mision-botones">
        <button type="button" className="mision-boton" onClick={alVer}>
          <span aria-hidden="true">🗺️</span> Ver en el mapa
        </button>
        <button type="button" className="mision-boton principal" onClick={guardar} autoFocus>
          <span aria-hidden="true">✔</span> Entendido
        </button>
      </div>
    </div>,
    document.body,
  );
}
