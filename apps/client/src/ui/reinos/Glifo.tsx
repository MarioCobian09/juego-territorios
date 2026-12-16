import { dibujo, type NombreGlifo } from "./glifos";

/** Un dibujo en tinta; `nombre` accesible solo si lo lleva (si no, es adorno). */
export function Glifo({
  de,
  color,
  etiqueta,
  className = "",
}: {
  de: NombreGlifo;
  color?: string | undefined;
  etiqueta?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={`glifo ${className}`}
      style={color ? { color } : undefined}
      {...(etiqueta ? { role: "img", "aria-label": etiqueta } : { "aria-hidden": true })}
      // Dibujos fijos de este mismo repositorio: nunca llevan texto de los jugadores.
      dangerouslySetInnerHTML={{ __html: dibujo(de) }}
    />
  );
}
