import { useSyncExternalStore, type ReactNode } from "react";
import { sonar } from "../../audio/efectos";
import {
  alCambiarAudio,
  cambiarAudio,
  preferenciasAudio,
  type PreferenciasAudio,
} from "../../audio/preferencias";
import {
  alCambiarTutorial,
  memoriaTutorial,
  repetirTutorial,
  saltarTutorial,
} from "../tutorial/memoria";
import "./transicion.css";

/** Menú de la partida: volumen de la música y de los efectos, silencio y salir (ADR-0030). */
export function PanelAjustes({
  alCerrar,
  alSalir,
  children,
}: {
  alCerrar(): void;
  alSalir(): void;
  /** La sección «Partida» del anfitrión. */
  children?: ReactNode;
}) {
  const p = useSyncExternalStore(alCambiarAudio, preferenciasAudio, preferenciasAudio);
  const tutorial = useSyncExternalStore(alCambiarTutorial, memoriaTutorial, memoriaTutorial);
  const barra = (clave: "musica" | "efectos", texto: string) => (
    <label>
      {texto}
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(p[clave] * 100)}
        onChange={(e) => {
          const cambio: Partial<PreferenciasAudio> = { silencio: false };
          cambio[clave] = Number(e.target.value) / 100;
          cambiarAudio(cambio);
          if (clave === "efectos") sonar("toque"); // se oye cómo queda
        }}
      />
      <output>{p.silencio ? "—" : `${Math.round(p[clave] * 100)} %`}</output>
    </label>
  );
  return (
    <div
      className="ajustes-velo"
      onClick={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <section className="ajustes" role="dialog" aria-modal="true" aria-label="Ajustes">
        <h2>Ajustes</h2>
        {barra("musica", "Música")}
        {barra("efectos", "Efectos")}
        <button
          type="button"
          className="boton"
          aria-pressed={p.silencio}
          onClick={() => cambiarAudio({ silencio: !p.silencio })}
        >
          {p.silencio ? "Activar el sonido" : "Silenciar todo"}
        </button>
        <button
          type="button"
          className="boton"
          onClick={() => {
            if (tutorial.sabeJugar) repetirTutorial();
            else saltarTutorial();
            alCerrar();
          }}
        >
          {tutorial.sabeJugar ? "Ver el tutorial en mi turno" : "Saltar el tutorial"}
        </button>
        {children}
        <div className="ajustes-fila">
          <button type="button" className="boton" onClick={alSalir}>
            Salir al inicio
          </button>
          <button type="button" className="boton primario" onClick={alCerrar} autoFocus>
            Seguir jugando
          </button>
        </div>
      </section>
    </div>
  );
}
