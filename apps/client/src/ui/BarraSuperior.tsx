import { useApp } from "../estado/app";
import { borrarAsiento } from "../net/identidad";
import type { PantallaConFondo } from "./camaras";
import { Logo } from "./Logo";

/**
 * Cabecera común de las pantallas con fondo de mapa: el logo (grande en el inicio; al entrar a
 * una opción sube y se achica un poco, siempre centrado) y un botón grande de salida, fijo
 * arriba a la derecha y fácil de alcanzar con el pulgar. En el inicio no hay a dónde salir.
 */
export function BarraSuperior({ pantalla }: { pantalla: PantallaConFondo }) {
  const irAInicio = useApp((s) => s.irAInicio);
  const sala = useApp((s) => s.sala);

  function salir() {
    if (pantalla === "sala" && sala) borrarAsiento(sala.codigo);
    irAInicio();
  }

  const etiqueta = pantalla === "sala" ? "Salir de la sala" : "Ir al inicio";
  return (
    <header className="cabecera">
      {pantalla !== "inicio" && (
        <button type="button" className="boton barra-salir" onClick={salir} aria-label={etiqueta}>
          <span aria-hidden="true">✕</span> {pantalla === "sala" ? "Salir" : "Inicio"}
        </button>
      )}
      <Logo grande={pantalla === "inicio"} />
    </header>
  );
}
