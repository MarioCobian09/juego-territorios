// Resplandor de la costa sin filtro en vivo. El SVG del mapa dibuja la costa con un filtro
// (`#costa`: dos dilataciones y un desenfoque) que el navegador recalcula en cada cuadro de la
// cámara y cuesta más cuanto más zoom: era lo que trababa las animaciones de zoom. Aquí se separa:
// - el resplandor (desenfocado) se pinta una vez en una imagen y va debajo como <image>;
// - el borde claro (dilatar 2 = trazo de 4) queda como vector, nítido a cualquier zoom.
// Hasta que la imagen está lista sigue el filtro original; si algo falla, también.

const NS = "http://www.w3.org/2000/svg";
/** Resolución de la imagen del resplandor (px por unidad del mapa): es un desenfoque, basta poca. */
const RESOLUCION = 1.25;

/** Sustituye el filtro de costa de `raiz` (si lo hay) por imagen + borde vectorial. Devuelve la baja. */
export function aligerarCosta(raiz: SVGSVGElement): () => void {
  const grupo = raiz.querySelector<SVGGElement>('g#costa[filter="url(#costa)"]');
  const filtro = raiz.querySelector("filter#costa");
  if (!grupo || !filtro) return () => {};
  const x = Number(filtro.getAttribute("x"));
  const y = Number(filtro.getAttribute("y"));
  const ancho = Number(filtro.getAttribute("width"));
  const alto = Number(filtro.getAttribute("height"));
  if (![x, y, ancho, alto].every(Number.isFinite) || ancho <= 0 || alto <= 0) return () => {};

  let vivo = true;
  const fuente = `<svg xmlns="${NS}" width="${Math.round(ancho * RESOLUCION)}" height="${Math.round(alto * RESOLUCION)}" viewBox="${x} ${y} ${ancho} ${alto}">
<defs><filter id="b" filterUnits="userSpaceOnUse" x="${x}" y="${y}" width="${ancho}" height="${alto}" color-interpolation-filters="sRGB">
<feMorphology in="SourceAlpha" operator="dilate" radius="4" result="d"/>
<feGaussianBlur in="d" stdDeviation="7" result="b"/>
<feFlood flood-color="#8ff0ff" flood-opacity="0.45"/><feComposite in2="b" operator="in"/>
</filter></defs><g filter="url(#b)" fill="#000">${grupo.innerHTML}</g></svg>`;
  // URLs data: (la política de seguridad de la página no admite blob: en imágenes).
  const urlSvg = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fuente)}`;
  const img = new Image();
  img.onload = () => {
    if (!vivo) return;
    const lienzo = document.createElement("canvas");
    lienzo.width = img.width;
    lienzo.height = img.height;
    const ctx = lienzo.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    let url: string;
    try {
      url = lienzo.toDataURL("image/png");
    } catch {
      return; // lienzo no exportable: sigue el filtro original
    }
    {
      const imagen = document.createElementNS(NS, "image");
      imagen.setAttribute("href", url);
      imagen.setAttribute("x", String(x));
      imagen.setAttribute("y", String(y));
      imagen.setAttribute("width", String(ancho));
      imagen.setAttribute("height", String(alto));
      imagen.setAttribute("preserveAspectRatio", "none");
      imagen.setAttribute("pointer-events", "none");
      grupo.before(imagen);
      // El borde: lo que cubría «dilatar 2» con #e9fdff al 85 %, como relleno + trazo de 4.
      grupo.removeAttribute("filter");
      grupo.setAttribute("fill", "#e9fdff");
      grupo.setAttribute("stroke", "#e9fdff");
      grupo.setAttribute("stroke-width", "4");
      grupo.setAttribute("stroke-linejoin", "round");
      grupo.setAttribute("opacity", "0.85");
    }
  };
  img.src = urlSvg;
  return () => {
    vivo = false;
  };
}
