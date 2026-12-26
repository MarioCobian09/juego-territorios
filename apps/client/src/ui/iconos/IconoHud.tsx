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
  jugadores: [estadisticas, estadisticasSel],
  mundo: [mundo, mundoSel],
  x1: [x1, x1Sel],
  x2: [x2, x2Sel],
} as const;

const DIBUJOS = {
  bonos: (
    <>
      <path d="M9 3h6l3 9h-6z" fill="#3b55b0" />
      <path d="M23 3h-6l-3 9h6z" fill="#d6423b" />
      <circle cx="16" cy="20" r="9" fill="#e9a91f" />
      <path d="M16 14l2 4 4 .5-3 3 1 4.5-4-2.4-4 2.4 1-4.5-3-3 4-.5z" fill="#fff" />
    </>
  ),
  misil: (
    <>
      <g transform="rotate(40 16 16)">
        <path d="M12.5 26h7L16 32z" fill="#f08a1d" />
        <path d="M11 17l-5 7v3l6-3zM21 17l5 7v3l-6-3z" fill="#d6423b" />
        <path d="M11 11h10v15H11z" fill="#eef1f5" stroke="#2b2f3a" strokeWidth="1.5" />
        <path d="M11 11c0-5 2.5-8 5-10 2.5 2 5 5 5 10z" fill="#d6423b" />
        <circle cx="16" cy="16" r="2.4" fill="#3b55b0" />
      </g>
    </>
  ),
  puerto: (
    <>
      <path d="M15 4v16H5z" fill="#eef1f5" stroke="#2b2f3a" strokeWidth="1.2" />
      <path d="M17 7v13h9z" fill="#d6423b" />
      <path d="M3 22h26l-4 7H7z" fill="#8a5a2b" />
    </>
  ),
  escudo: (
    <>
      <path d="M16 3l11 4v8c0 7-4.5 11.5-11 14C9.5 26.5 5 22 5 15V7z" fill="#3b55b0" />
      <path d="M16 8l6 2.2V15c0 4-2.5 7-6 8.6z" fill="#8ea2e6" />
    </>
  ),
  fabrica: (
    <>
      <path d="M21 4h3l1 14h-5zM26 7h3l1 11h-4z" fill="#eef1f5" />
      <path d="M21 4h3l.3 4h-3.5zM26 7h3l.3 3h-3.2z" fill="#d6423b" />
      <path d="M2 28V14l7-5v5l7-5v5l7-5v5h7v14z" fill="#e9a91f" />
      <path d="M6 28v-6h5v6zM14 20h4v3h-4zM21 20h4v3h-4z" fill="#2b2f3a" />
    </>
  ),
  aeropuerto: (
    <path
      transform="rotate(45 16 16)"
      d="M16 1c1.8 0 2.6 2.4 2.6 5v5L31 19v3l-12.4-3.6v6.4l3.6 3V30L16 28.4 9.8 30v-2.2l3.6-3v-6.4L1 22v-3l12.4-8V6c0-2.6.8-5 2.6-5z"
      fill="#eef1f5"
      stroke="#3b55b0"
      strokeWidth="1.4"
    />
  ),
  antimisiles: (
    <>
      <path d="M10 30l5-11 5 11z" fill="#8a94a3" />
      <g transform="rotate(-38 15 14)">
        <path d="M3 13a12 9 0 0 0 24 0z" fill="#eef1f5" />
        <ellipse cx="15" cy="13" rx="12" ry="3.4" fill="#3b55b0" />
        <path d="M14.2 13V5h1.6v8z" fill="#2b2f3a" />
        <circle cx="15" cy="4.5" r="2.4" fill="#d6423b" />
      </g>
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
