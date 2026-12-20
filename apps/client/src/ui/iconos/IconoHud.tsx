// Dibujo de los botones cuadrados de la partida. Las imágenes (globo, cartas, barras, ×1/×2) son del
// grupo; las demás son nuestras, sobre la misma base gris (ADR-0040).
import cartas from "./cartas.webp";
import cartasSel from "./cartas-sel.webp";
import estadisticas from "./estadisticas.webp";
import estadisticasSel from "./estadisticas-sel.webp";
import mundo from "./mundo.webp";
import mundoSel from "./mundo-sel.webp";
import x1 from "./x1.webp";
import x1Sel from "./x1-sel.webp";
import x2 from "./x2.webp";
import x2Sel from "./x2-sel.webp";
import "./iconos.css";

const IMAGENES = {
  cartas: [cartas, cartasSel],
  estadisticas: [estadisticas, estadisticasSel],
  mundo: [mundo, mundoSel],
  x1: [x1, x1Sel],
  x2: [x2, x2Sel],
} as const;

const DIBUJOS = {
  jugadores: (
    <>
      <circle cx="11" cy="11" r="5" fill="#3b55b0" />
      <path d="M2 27c0-6 4-9 9-9s9 3 9 9z" fill="#3b55b0" />
      <circle cx="22" cy="12" r="4" fill="#d6423b" />
      <path d="M19 19c6-1 11 2 11 8h-8c0-3-1-6-3-8z" fill="#d6423b" />
    </>
  ),
  bonos: (
    <>
      <path d="M9 3h6l3 9h-6z" fill="#3b55b0" />
      <path d="M23 3h-6l-3 9h6z" fill="#d6423b" />
      <circle cx="16" cy="20" r="9" fill="#e9a91f" />
      <path d="M16 14l2 4 4 .5-3 3 1 4.5-4-2.4-4 2.4 1-4.5-3-3 4-.5z" fill="#fff" />
    </>
  ),
  bomba: (
    <>
      <circle cx="14" cy="20" r="9" fill="#2b2f3a" />
      <rect x="17" y="8" width="6" height="6" rx="1" fill="#2b2f3a" transform="rotate(40 20 11)" />
      <path d="M22 9c2-4 5-3 6-1" stroke="#8a5a2b" strokeWidth="2" fill="none" />
      <circle cx="28" cy="8" r="3" fill="#f08a1d" />
      <circle cx="11" cy="17" r="2.5" fill="#fff" opacity="0.6" />
    </>
  ),
  escudo: (
    <>
      <path d="M16 3l11 4v8c0 7-4.5 11.5-11 14C9.5 26.5 5 22 5 15V7z" fill="#3b55b0" />
      <path d="M16 8l6 2.2V15c0 4-2.5 7-6 8.6z" fill="#8ea2e6" />
    </>
  ),
  mision: (
    <>
      <circle cx="16" cy="16" r="13" fill="#d6423b" />
      <circle cx="16" cy="16" r="8.5" fill="#fff" />
      <circle cx="16" cy="16" r="4" fill="#d6423b" />
    </>
  ),
  chat: (
    <>
      <path d="M3 6h26v16H15l-8 7v-7H3z" fill="#3b55b0" />
      <path d="M8 12h16M8 17h11" stroke="#fff" strokeWidth="2.5" />
    </>
  ),
  ajustes: (
    <>
      <path
        d="M14 2h4l1 4 3 1 3-2 3 3-2 3 1 3 4 1v4l-4 1-1 3 2 3-3 3-3-2-3 1-1 4h-4l-1-4-3-1-3 2-3-3 2-3-1-3-4-1v-4l4-1 1-3-2-3 3-3 3 2 3-1z"
        fill="#5b6472"
      />
      <circle cx="16" cy="17" r="5" fill="#e4e4e4" />
    </>
  ),
} as const;

export type NombreIcono = keyof typeof IMAGENES | keyof typeof DIBUJOS;

export function IconoHud({ nombre, activo = false }: { nombre: NombreIcono; activo?: boolean }) {
  if (nombre in IMAGENES) {
    const [normal, pulsado] = IMAGENES[nombre as keyof typeof IMAGENES];
    return <img src={activo ? pulsado : normal} alt="" draggable={false} />;
  }
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      {DIBUJOS[nombre as keyof typeof DIBUJOS]}
    </svg>
  );
}
