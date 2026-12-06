import { useEffect } from "react";

export interface BotonPrincipalProps {
  texto: string;
  onClick(): void;
  deshabilitado?: boolean;
  /** Registra el manejador del botón para `Intro` (atajo): es el mismo que el del clic. */
  registrar(f: (() => void) | null): void;
}

/** El botón grande principal del panel de acciones; repite `Intro` como pista en pantallas anchas. */
export function BotonPrincipal({ texto, onClick, deshabilitado, registrar }: BotonPrincipalProps) {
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
      onClick={onClick}
    >
      {texto}
      <kbd className="pista" aria-hidden="true">
        Intro
      </kbd>
    </button>
  );
}
