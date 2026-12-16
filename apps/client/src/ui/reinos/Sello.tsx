import { useEffect, useRef } from "react";
import { sonar } from "../../audio/efectos";

/** Tras aparecer bajo el dedo, cuánto se ignoran los toques (el que lo hizo aparecer). */
const ESPERA_MS = 300;

/** Sello de lacre: confirma. Sin nada que confirmar queda sin estampar y no responde. */
export function Sello({
  listo,
  etiqueta,
  alTocar,
  className = "",
}: {
  listo: boolean;
  etiqueta: string;
  alTocar(): void;
  className?: string;
}) {
  const desde = useRef(0);
  useEffect(() => {
    desde.current = performance.now();
  }, []);
  return (
    <button
      type="button"
      className={`rn-sello ${className}`}
      disabled={!listo}
      aria-label={etiqueta}
      title={etiqueta}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        if (performance.now() - desde.current < ESPERA_MS) return;
        sonar("sello");
        alTocar();
      }}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path
          className="rn-cera"
          d="M32 3c6 0 8 4 13 5s9 5 11 10 5 8 5 14-3 8-5 13-6 9-11 11-7 5-13 5-8-3-13-5-9-6-11-11-5-7-5-13 3-9 5-14 6-9 11-10 7-5 13-5z"
        />
        <circle className="rn-cera-aro" cx="32" cy="32" r="19" />
        <path className="rn-cera-marca" d="M22 33l7 8 14-17" />
      </svg>
    </button>
  );
}
