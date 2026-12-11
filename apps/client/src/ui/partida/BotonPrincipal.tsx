import type { ReactNode } from "react";
import { useEffect } from "react";

export interface BotonPrincipalProps {
  texto: ReactNode;
  /** Nombre accesible si difiere del texto visible (p. ej. «¡Atacar!» = «Tirar una vez»). */
  nombre?: string;
  onClick(): void;
  deshabilitado?: boolean;
  /** Registra el manejador del botón para `Intro` (atajo): es el mismo que el del clic. */
  registrar(f: (() => void) | null): void;
}

/** El botón grande principal del panel de acciones; repite `Intro` como pista en pantallas anchas. */
export function BotonPrincipal({
  texto,
  nombre,
  onClick,
  deshabilitado,
  registrar,
}: BotonPrincipalProps) {
  useEffect(() => {
    registrar(deshabilitado ? null : onClick);
    return () => registrar(null);
  });
  return (
    <button
      type="button"
      className="boton primario grande"
      disabled={deshabilitado}
      aria-keyshortcuts="Enter"
      aria-label={nombre}
      onClick={onClick}
    >
      {texto}
      <kbd className="pista" aria-hidden="true">
        Intro
      </kbd>
    </button>
  );
}
