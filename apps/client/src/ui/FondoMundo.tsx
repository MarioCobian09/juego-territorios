import { useEffect, useState } from "react";
import { cargarRecursosMapa } from "../mapa/recursos";
import { extraerSiluetas, type Silueta } from "../mapa/siluetas";
import { REGION_INICIAL, REGIONES, transformacion, type PantallaConFondo } from "./camaras";
import "./fondo.css";

const MAPA_FONDO = "mundo";
const CAJA = "0 0 1600 937";
/** Cada cuánto cambia la zona del mapa, y lo que dura el fundido (debe coincidir con el CSS). */
const CADA_MS = 14000;
const FUNDIDO_MS = 800;

/**
 * Fondo decorativo: el mapa del mundo en azul, con poco aumento. Cada cierto tiempo, y al
 * cambiar de pantalla, la zona visible se desvanece y aparece otra (solo opacidad: barato). Encima,
 * una deriva muy lenta. Se carga aparte; mientras llega, o si falla, queda el degradado. Con
 * «reducir movimiento» no se anima nada.
 */
export function FondoMundo({ pantalla }: { pantalla: PantallaConFondo }) {
  const [siluetas, setSiluetas] = useState<Silueta[]>([]);
  const [vuelta, setVuelta] = useState(0);
  const objetivo = (REGION_INICIAL[pantalla] + vuelta) % REGIONES.length;
  const [mostrada, setMostrada] = useState(objetivo);
  const [montado, setMontado] = useState(false);
  /** Visible solo cuando la zona mostrada es la que toca: al cambiar el objetivo se desvanece. */
  const visible = montado && objetivo === mostrada;

  useEffect(() => {
    let vivo = true;
    cargarRecursosMapa(MAPA_FONDO)
      .then((r) => vivo && setSiluetas(extraerSiluetas(r.svg)))
      .catch(() => undefined); // solo decora: sin mapa se queda el degradado
    const reloj = setInterval(() => setVuelta((v) => v + 1), CADA_MS);
    return () => {
      vivo = false;
      clearInterval(reloj);
    };
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMontado(true)); // la primera vez entra con fundido
    return () => cancelAnimationFrame(id);
  }, []);

  // Con el mapa ya desvanecido se cambia de zona; entonces reaparece.
  useEffect(() => {
    if (objetivo === mostrada) return;
    const id = setTimeout(() => setMostrada(objetivo), FUNDIDO_MS);
    return () => clearTimeout(id);
  }, [objetivo, mostrada]);

  return (
    <div className="fondo-mundo" aria-hidden="true" data-testid="fondo-mundo">
      <svg viewBox={CAJA} preserveAspectRatio="xMidYMid slice" focusable="false">
        <g
          className={visible ? "fondo-camara visible" : "fondo-camara"}
          style={{ transform: transformacion(REGIONES[mostrada] ?? REGIONES[0]!) }}
        >
          <g className="fondo-deriva">
            {siluetas.map((s) => (
              <path key={s.id} d={s.d} className="fondo-tierra" data-continente={s.continente} />
            ))}
          </g>
        </g>
      </svg>
      <div className="fondo-brillo" />
    </div>
  );
}
