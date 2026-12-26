// Los poderes del mapa, abajo y siempre a la vista (ADR-0048): un botón por poder que se tiene, con su
// estado, y otro más pequeño por cada lugar que funciona solo. No hay listas: al pulsar uno listo se elige
// el objetivo en el propio mapa.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { IconoHud } from "../iconos/IconoHud";
import { alCambiarTutorial, aprender, memoriaTutorial } from "../tutorial/memoria";
import { EXPLICACION, TITULO, usable, type NombrePoder, type Poder } from "./poderes";
import "./poderes.css";

const ESTADOS: Record<Poder["estado"], string> = {
  listo: "listo",
  recarga: "recargando",
  activo: "en uso",
  espera: "ahora no",
  siempre: "siempre activo",
};

export function BarraPoderes({
  poderes,
  apuntando,
  nota,
  alPulsar,
}: {
  poderes: readonly Poder[];
  apuntando: NombrePoder | null;
  /** Frase del momento (por qué no se puede, qué es un lugar del mapa). */
  nota: string | null;
  alPulsar(nombre: NombrePoder): void;
}) {
  // La primera vez que se consigue cada poder se explica qué hace; luego, solo si se pregunta.
  const { aprendidas } = useSyncExternalStore(alCambiarTutorial, memoriaTutorial);
  const nuevo =
    apuntando === null ? poderes.find((p) => !aprendidas.includes(`poder-${p.nombre}`)) : undefined;
  const boton = (p: Poder) => {
    const cuantos = p.estado === "siempre" ? p.lugares.length : p.listos.length;
    return (
      <button
        key={p.nombre}
        type="button"
        className="poder"
        data-estado={p.estado}
        aria-label={`${TITULO[p.nombre]}: ${ESTADOS[p.estado]}`}
        title={p.motivo}
        aria-pressed={apuntando === p.nombre}
        onClick={() => {
          aprender(`poder-${p.nombre}`);
          alPulsar(p.nombre);
        }}
      >
        <IconoHud nombre={p.nombre} activo={apuntando === p.nombre} />
        {p.turnos !== undefined ? (
          <span className="poder-turnos">{p.turnos}</span>
        ) : (
          cuantos > 1 && <span className="poder-turnos">×{cuantos}</span>
        )}
      </button>
    );
  };
  const filas = [
    poderes.filter((p) => !usable(p.nombre)),
    poderes.filter((p) => usable(p.nombre)),
  ].filter((f) => f.length > 0);
  return (
    <div className="poderes">
      {nuevo ? (
        <div className="poderes-nota" role="status">
          <strong>Nuevo poder: {TITULO[nuevo.nombre]}</strong>
          <span>{EXPLICACION[nuevo.nombre]}</span>
          <button type="button" className="boton" onClick={() => aprender(`poder-${nuevo.nombre}`)}>
            Entendido
          </button>
        </div>
      ) : (
        nota !== null && (
          <p className="poderes-nota" role="status">
            {nota}
          </p>
        )
      )}
      {filas.map((fila, i) => (
        <div className="poderes-fila" key={i}>
          {fila.map(boton)}
        </div>
      ))}
    </div>
  );
}

/** Tras aparecer, cuánto se ignoran los clics (el del propio toque que eligió el territorio). */
const ESPERA_FANTASMA_MS = 350;

function Decision({ texto, onSi, onNo }: { texto: string; onSi(): void; onNo(): void }) {
  const aparecio = useRef(0);
  useEffect(() => {
    aparecio.current = performance.now();
  }, []);
  const tras = (f: () => void) => () => {
    if (performance.now() - aparecio.current >= ESPERA_FANTASMA_MS) f();
  };
  return (
    <>
      <button
        type="button"
        className="circulo-boton circulo-confirmar"
        aria-label={texto}
        title={texto}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={tras(onSi)}
      >
        ✓
      </button>
      <button
        type="button"
        className="circulo-boton circulo-cancelar"
        aria-label="Cancelar"
        title="Cancelar"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={tras(onNo)}
      >
        ✕
      </button>
    </>
  );
}

/** Sobre el objetivo: qué pasaría y, si ya se tocó, confirmar o cancelar. */
export function Apuntado({
  nombre,
  resultado,
  elegido,
  onSi,
  onNo,
}: {
  nombre: "misil" | "escudo";
  resultado: string;
  elegido: boolean;
  onSi(): void;
  onNo(): void;
}) {
  return (
    <div className="apuntado">
      <IconoHud nombre={nombre} />
      <strong>{resultado}</strong>
      {elegido && (
        <Decision texto={nombre === "misil" ? "Lanzar" : "Proteger"} onSi={onSi} onNo={onNo} />
      )}
    </div>
  );
}
