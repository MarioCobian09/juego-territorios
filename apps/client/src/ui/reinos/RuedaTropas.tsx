import { conColor } from "../colores";
import { useEffect, useRef } from "react";
import type { Tropa, Unidad } from "@territorios/shared";
import { UNIDADES } from "../../sesion/comun/reinos";
import { sonar } from "../../audio/efectos";
import { NOMBRE_UNIDAD } from "./glifos";
import { Glifo } from "./Glifo";
import { Sello } from "./Sello";
import { useDespejado } from "./useDespejado";

/** Solo el sello, pegado al territorio elegido. */
export function SelloSolo({ listo, alConfirmar }: { listo: boolean; alConfirmar(): void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDespejado(ref);
  return (
    <div ref={ref} className="rn-rueda solo">
      <Sello listo={listo} etiqueta="Confirmar" alTocar={alConfirmar} />
    </div>
  );
}

/**
 * Quién marcha: un medallón por tipo de tropa. Tocarlo suma uno; su cinta «−», resta; el estandarte manda a
 * todos. Va pegada al territorio de destino.
 */
export function RuedaTropas({
  tropas,
  hay,
  color,
  cabe,
  alCambiar,
  alTodos,
  listo,
  alConfirmar,
}: {
  tropas: Tropa;
  /** Tipos que hay en el origen. */
  hay: Tropa;
  color: string;
  cabe(u: Unidad, n: 1 | -1): boolean;
  alCambiar(u: Unidad, n: 1 | -1): void;
  alTodos?: (() => void) | undefined;
  listo: boolean;
  alConfirmar(): void;
}) {
  const rueda = useRef<HTMLDivElement>(null);
  useDespejado(rueda);
  const aparecio = useRef(0);
  useEffect(() => {
    aparecio.current = performance.now();
  }, []);
  const tras = (f: () => void) => () => {
    if (performance.now() - aparecio.current < 300) return;
    sonar("tropas", 1);
    f();
  };
  const detener = (e: React.PointerEvent) => e.stopPropagation();
  const hayMas = UNIDADES.some((u) => cabe(u, 1));
  return (
    <div ref={rueda} className="rn-rueda" style={conColor(color)} onPointerDown={detener}>
      {alTodos && (
        <button
          type="button"
          className="rn-todos"
          aria-label="Mandar a todos"
          title="Todos"
          disabled={!hayMas}
          onClick={tras(alTodos)}
        >
          <Glifo de="escudo" color={color} />
        </button>
      )}
      {UNIDADES.filter((u) => hay[u] > 0).map((u) => (
        <span key={u} className={`rn-medalla${tropas[u] > 0 ? " va" : ""}`}>
          <button
            type="button"
            className="rn-mas"
            disabled={!cabe(u, 1)}
            aria-label={`Más ${NOMBRE_UNIDAD[u][1]}`}
            onClick={tras(() => alCambiar(u, 1))}
          >
            <Glifo de={u} color={color} />
            <b key={tropas[u]}>{tropas[u]}</b>
          </button>
          <button
            type="button"
            className="rn-menos"
            disabled={!cabe(u, -1)}
            aria-label={`Menos ${NOMBRE_UNIDAD[u][1]}`}
            onClick={tras(() => alCambiar(u, -1))}
          >
            −
          </button>
        </span>
      ))}
      <Sello listo={listo} etiqueta="Dar la orden" alTocar={alConfirmar} />
    </div>
  );
}
