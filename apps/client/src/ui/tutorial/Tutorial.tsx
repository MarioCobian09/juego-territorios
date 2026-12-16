import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { GameMode } from "@territorios/shared";
import { alCambiarTutorial, aprender, memoriaTutorial, saltarTutorial } from "./memoria";
import { LECCION_ZONAS, objetivoDe, type Leccion } from "./lecciones";
import { colocarGlobo, quietas, type Caja } from "./colocar";
import "./tutorial.css";

/** Cada cuánto se vuelve a medir lo iluminado (el mapa se mueve y hace zoom). */
const MEDIR_MS = 100;
/** Medidas seguidas sin moverse para dar por acabada la animación del mapa. */
const QUIETAS = 3;
/** Si algo no para de moverse o no aparece, se muestra igual pasado este tiempo. */
const ESPERA_MS = 3000;

/** Cajas en pantalla de lo que ilumina la lección. */
function medir(l: Leccion): Caja[] {
  const cajas: Caja[] = [];
  const poner = (e: Element | null, aire: number, redondo: boolean) => {
    const r = e?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    cajas.push({
      x: r.left - aire,
      y: r.top - aire,
      ancho: r.width + aire * 2,
      alto: r.height + aire * 2,
      redondo,
    });
  };
  for (const id of l.territorios ?? [])
    poner(
      document.querySelector(`.mapa-vista .insignia[data-territorio="${CSS.escape(id)}"] rect`),
      9,
      true,
    );
  if (l.selector) poner(document.querySelector(l.selector), 8, false);
  return cajas;
}

/**
 * Tutorial mientras se juega: en el turno de quien aún no sabe, oscurece la pantalla, ilumina lo que toca
 * pulsar y lo explica. No bloquea nada (lo oscuro deja pasar los toques) y se puede saltar.
 */
export function Tutorial({
  modo,
  leccion,
  previas,
}: {
  modo: GameMode;
  leccion: Leccion | null;
  /** Lo que se cuenta antes de la primera lección (sin ellas, el objetivo del modo y las zonas). */
  previas?: readonly Leccion[];
}) {
  const memoria = useSyncExternalStore(alCambiarTutorial, memoriaTutorial, memoriaTutorial);
  const hecha = (id: string) => memoria.aprendidas.includes(id);
  const actual =
    memoria.sabeJugar || leccion === null
      ? null
      : ([...(previas ?? [objetivoDe(modo), LECCION_ZONAS]), leccion].find((l) => !hecha(l.id)) ??
        null);

  // Pasar a otro paso es haber hecho lo que se pedía: esa lección no se repite.
  const idPaso = actual !== null && !actual.soloLeer ? actual.id : null;
  const anterior = useRef<string | null>(null);
  useEffect(() => {
    if (anterior.current !== null && anterior.current !== idPaso) aprender(anterior.current);
    anterior.current = idPaso;
  }, [idPaso]);

  if (actual === null) return null;
  return createPortal(<Foco key={actual.id} leccion={actual} />, document.body);
}

function Foco({ leccion }: { leccion: Leccion }) {
  const [cajas, setCajas] = useState<Caja[]>([]);
  const señala = (leccion.territorios?.length ?? 0) > 0 || leccion.selector !== undefined;
  // Mientras la cámara se mueve no se oscurece ni se ilumina nada: aparece cuando el mapa ya llegó.
  const [listo, setListo] = useState(!señala);
  const [tam, setTam] = useState({ ancho: 0, alto: 0 });
  const globo = useRef<HTMLDivElement>(null);
  const ultima = useRef(leccion);
  useEffect(() => {
    ultima.current = leccion;
  });
  useEffect(() => {
    if (!señala) return;
    let previas = medir(ultima.current);
    let seguidas = 0;
    let puestas: Caja[] | null = null;
    let desde = performance.now();
    const t = window.setInterval(() => {
      const nuevas = medir(ultima.current);
      seguidas = quietas(previas, nuevas) ? seguidas + 1 : 0;
      previas = nuevas;
      if (puestas !== null) {
        if (quietas(puestas, nuevas)) return;
        puestas = null;
        desde = performance.now();
        setListo(false);
      }
      const tarde = performance.now() - desde > ESPERA_MS;
      if ((seguidas >= QUIETAS && nuevas.length > 0) || tarde) {
        puestas = nuevas;
        setCajas(nuevas);
        setListo(true);
      }
    }, MEDIR_MS);
    return () => window.clearInterval(t);
  }, [señala]);
  useLayoutEffect(() => {
    const r = globo.current?.getBoundingClientRect();
    if (r) setTam({ ancho: r.width, alto: r.height });
  }, [leccion.id]);
  const pantalla = { ancho: window.innerWidth, alto: window.innerHeight };
  const p = colocarGlobo(tam, cajas, pantalla);
  return (
    <div className={listo ? "tutorial" : "tutorial espera"}>
      <svg className="tutorial-velo" aria-hidden="true">
        <defs>
          <mask id="tutorial-huecos">
            <rect width="100%" height="100%" fill="#fff" />
            {cajas.map((c, i) => (
              <Hueco key={i} caja={c} className="tutorial-hueco" />
            ))}
          </mask>
        </defs>
        <rect width="100%" height="100%" className="tutorial-sombra" mask="url(#tutorial-huecos)" />
        {cajas.map((c, i) => (
          <Hueco key={i} caja={c} className="tutorial-aro" />
        ))}
      </svg>
      <div
        ref={globo}
        className="tutorial-globo"
        role="dialog"
        aria-label="Tutorial"
        aria-live="polite"
        style={{ left: p.x, top: p.y }}
      >
        <strong>{leccion.titulo}</strong>
        <p>{leccion.texto}</p>
        <div className="tutorial-pie">
          <button type="button" onClick={saltarTutorial}>
            Saltar tutorial
          </button>
          <button type="button" className="sigue" onClick={() => aprender(leccion.id)}>
            {leccion.soloLeer ? "Siguiente" : "Ocultar"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Hueco({ caja, className }: { caja: Caja; className: string }) {
  return (
    <rect
      className={className}
      x={caja.x}
      y={caja.y}
      width={caja.ancho}
      height={caja.alto}
      rx={caja.redondo ? caja.alto / 2 : 14}
    />
  );
}
