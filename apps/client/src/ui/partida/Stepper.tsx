export interface AuxiliarStepper {
  texto: string;
  onClick(): void;
  deshabilitado?: boolean;
  /** Pista de la tecla que repite este botón (solo se ve en pantallas anchas). */
  pista?: string;
}

export interface StepperProps {
  /** Nombre accesible del contador (p. ej. «Ejércitos en Norte 1»). */
  etiqueta: string;
  valor: number;
  min: number;
  max: number;
  onBajar(): void;
  onSubir(): void;
  /** Botones auxiliares: «Todos aquí», «Mínimo», «La mitad»… */
  auxiliares?: AuxiliarStepper[];
}

/** `[−] n [+]` con límites y botones auxiliares. Con el foco dentro, `+` y `−` suman y restan 1 (atajos). */
export function Stepper({
  etiqueta,
  valor,
  min,
  max,
  onBajar,
  onSubir,
  auxiliares = [],
}: StepperProps) {
  return (
    <div className="stepper" role="group" aria-label={etiqueta} data-contador>
      <button
        type="button"
        className="boton stepper-boton"
        aria-label="Menos"
        disabled={valor <= min}
        onClick={onBajar}
      >
        −
      </button>
      <span className="stepper-valor" aria-live="polite" aria-atomic="true">
        {valor}
      </span>
      <button
        type="button"
        className="boton stepper-boton"
        aria-label="Más"
        disabled={valor >= max}
        onClick={onSubir}
      >
        +
      </button>
      {auxiliares.map((a) => (
        <button
          key={a.texto}
          type="button"
          className="boton"
          disabled={a.deshabilitado}
          onClick={a.onClick}
        >
          {a.texto}
        </button>
      ))}
    </div>
  );
}
