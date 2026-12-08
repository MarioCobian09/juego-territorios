import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  /** Qué hacer al pulsar «Volver al inicio» (vuelve a la pantalla de inicio). */
  alVolver(): void;
}

/** Última red de seguridad: si una pantalla lanza un error, se avisa y se puede volver al inicio. */
export class ErrorBoundary extends Component<Props, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError(): { fallo: boolean } {
    return { fallo: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("La interfaz falló", error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.fallo) return this.props.children;
    return (
      <main className="pantalla">
        <h1>Algo salió mal</h1>
        <p role="alert">
          La pantalla dejó de funcionar por un error. Tu partida guardada no se ha tocado.
        </p>
        <button
          type="button"
          className="boton primario"
          onClick={() => {
            this.props.alVolver();
            this.setState({ fallo: false });
          }}
        >
          Volver al inicio
        </button>
      </main>
    );
  }
}
