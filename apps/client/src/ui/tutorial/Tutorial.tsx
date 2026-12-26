import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { GameMode } from "@territorios/shared";
import {
  alCambiarTutorial,
  aprender,
  memoriaTutorial,
  sabeElTutorial,
  saltarTutorial,
} from "./memoria";
import { LECCION_ZONAS, objetivoDe, type Leccion } from "./lecciones";
import { colocarGlobo, quietas, type Caja } from "./colocar";
import "./tutorial.css";

/** Cada cuánto se mira si la explicación tapa algo. */
const RECOLOCAR_MS = 150;
/** Lo que la explicación no debe tapar aunque no hable de ello. */
const EVITAR =
  ".rn-guia, .rn-ficha, .rn-puja, .rn-mano, .rn-explica, .rn-mercado, .rn-rueda, .rn-enjuego, .rn-pasar, .hud-botones";
const NS = "http://www.w3.org/2000/svg";

function caja(e: Element, aire = 0): Caja | null {
  const r = e.getBoundingClientRect();
  return r.width === 0
    ? null
    : {
        x: r.left - aire,
        y: r.top - aire,
        ancho: r.width + aire * 2,
        alto: r.height + aire * 2,
        redondo: e instanceof SVGElement,
      };
}
const cajasDe = (selector: string | undefined, aire = 0): Caja[] =>
  selector === undefined
    ? []
    : [...document.querySelectorAll(selector)].flatMap((e) => caja(e, aire) ?? []);
/** Dónde están los territorios de la lección, para no taparlos. */
const tierras = (l: Leccion): Caja[] =>
  (l.territorios ?? []).flatMap((id) =>
    cajasDe(`.mapa-vista .insignia[data-territorio="${CSS.escape(id)}"]`, 12),
  );

/**
 * Tutorial mientras se juega: en el turno de quien aún no sabe, explica lo que toca y lo señala con un halo.
 * Los territorios los ilumina el propio mapa. No oscurece ni bloquea nada y se puede saltar.
 */
export function Tutorial({
  modo,
  leccion,
  previas,
  reinos = false,
  pintar,
}: {
  modo: GameMode;
  leccion: Leccion | null;
  /** Lo que se cuenta antes de la primera lección (sin ellas, el objetivo del modo y las zonas). */
  previas?: readonly Leccion[];
  /** El modo Reinos tiene su propio tutorial: se salta y se recuerda aparte. */
  reinos?: boolean;
  /** El dibujo de cada fila de una lección. */
  pintar?: (de: string) => ReactNode;
}) {
  const memoria = useSyncExternalStore(alCambiarTutorial, memoriaTutorial, memoriaTutorial);
  const hecha = (id: string) => memoria.aprendidas.includes(id);
  const actual =
    sabeElTutorial(memoria, reinos) || leccion === null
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
  return createPortal(
    <Foco key={actual.id} leccion={actual} reinos={reinos} pintar={pintar} />,
    document.body,
  );
}

function Foco({
  leccion,
  reinos,
  pintar,
}: {
  leccion: Leccion;
  reinos: boolean;
  pintar: ((de: string) => ReactNode) | undefined;
}) {
  const [sitio, setSitio] = useState<{ x: number; y: number } | null>(null);
  const globo = useRef<HTMLDivElement>(null);
  const halos = useRef<SVGSVGElement>(null);
  const ultima = useRef(leccion);
  useEffect(() => {
    ultima.current = leccion;
  });

  // El halo va pegado a lo que señala en cada cuadro: el mapa puede moverse o acercarse debajo.
  useEffect(() => {
    let cuadro = 0;
    const seguir = () => {
      const capa = halos.current;
      if (capa) {
        const cajas = cajasDe(ultima.current.selector, 7);
        while (capa.childElementCount > cajas.length) capa.lastElementChild?.remove();
        cajas.forEach((c, i) => {
          let r = capa.children[i];
          if (!r) {
            r = document.createElementNS(NS, "rect");
            r.setAttribute("class", "tutorial-halo");
            capa.append(r);
          }
          const radio = c.redondo ? Math.min(c.ancho, c.alto) / 2 : 14;
          const nuevo = { x: c.x, y: c.y, width: c.ancho, height: c.alto, rx: radio };
          for (const [k, v] of Object.entries(nuevo)) r.setAttribute(k, v.toFixed(1));
        });
      }
      cuadro = requestAnimationFrame(seguir);
    };
    seguir();
    return () => cancelAnimationFrame(cuadro);
  }, []);

  // La explicación solo se cambia de sitio cuando todo está quieto, para poder leerla.
  useEffect(() => {
    let previas: Caja[] | null = null;
    let puestas: Caja[] | null = null;
    const mirar = () => {
      const r = globo.current?.getBoundingClientRect();
      if (!r) return;
      const señaladas = [...cajasDe(ultima.current.selector, 7), ...tierras(ultima.current)];
      const todas = [...señaladas, ...cajasDe(EVITAR)];
      const quieto = previas === null || quietas(previas, todas);
      previas = todas;
      if (!quieto || (puestas !== null && quietas(puestas, todas))) return;
      puestas = todas;
      const pantalla = { ancho: window.innerWidth, alto: window.innerHeight };
      const tam = { ancho: r.width, alto: r.height };
      setSitio(colocarGlobo(tam, señaladas, pantalla, cajasDe(EVITAR)));
    };
    mirar();
    const t = window.setInterval(mirar, RECOLOCAR_MS);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="tutorial">
      <svg ref={halos} className="tutorial-halos" aria-hidden="true" />
      <div
        ref={globo}
        className="tutorial-globo"
        role="dialog"
        aria-label="Tutorial"
        aria-live="polite"
        style={sitio ? { left: sitio.x, top: sitio.y } : { visibility: "hidden" }}
      >
        <strong>{leccion.titulo}</strong>
        <p>{leccion.texto}</p>
        {leccion.filas && (
          <ul className="tutorial-filas">
            {leccion.filas.map((f) => (
              <li key={f.texto}>
                {pintar?.(f.de)}
                <span>{f.texto}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="tutorial-pie">
          <button type="button" onClick={() => saltarTutorial(reinos)}>
            Saltar tutorial
          </button>
          <button type="button" className="sigue" onClick={() => aprender(leccion.id)}>
            {leccion.soloLeer ? "Siguiente" : "Entendido"}
          </button>
        </div>
      </div>
    </div>
  );
}
