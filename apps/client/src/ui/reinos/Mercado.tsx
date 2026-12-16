import type { Compra, EstadoReinos, PlayerId } from "@territorios/shared";
import { PRECIO_CORONA, precioDe, UNIDADES } from "../../sesion/comun/reinos";
import { sonar } from "../../audio/efectos";
import { alcanza, gastado, puedeCorona, type Plan } from "./flujo";
import { NOMBRE_UNIDAD } from "./glifos";
import { Glifo } from "./Glifo";
import { Sello } from "./Sello";

/** El mercado: se toma una ficha y se toca el mapa para ponerla; cada toque paga una más. */
export function Mercado({
  tablero,
  yo,
  plan,
  color,
  alCambiar,
  alConfirmar,
}: {
  tablero: EstadoReinos;
  yo: PlayerId;
  plan: Plan;
  color: string;
  alCambiar(plan: Plan): void;
  alConfirmar(): void;
}) {
  const oro = (tablero.jugadores[yo]?.oro ?? 0) - gastado(tablero, yo, plan);
  const hayCompra = plan.compras.length > 0 || plan.corona;
  const tomar = (que: Compra["que"]) => {
    sonar("toque");
    alCambiar({ ...plan, sitio: null, ficha: plan.ficha === que ? null : que });
  };
  const ficha = (que: Compra["que"], nombre: string) => (
    <button
      key={que}
      type="button"
      className={`rn-puesto${plan.ficha === que ? " tomada" : ""}`}
      disabled={plan.ficha !== que && !alcanza(tablero, yo, plan, que)}
      aria-pressed={plan.ficha === que}
      aria-label={`${nombre}, ${precioDe(tablero, yo, que)} monedas`}
      onClick={() => tomar(que)}
    >
      <Glifo de={que} color={color} />
      <span className="rn-precio">{precioDe(tablero, yo, que)}</span>
    </button>
  );
  return (
    <div className="rn-mercado" role="group" aria-label="Mercado">
      <span className="rn-tesoro" aria-label={`Te quedan ${oro} monedas`}>
        <Glifo de="moneda" />
        <b key={oro}>{oro}</b>
      </span>
      {UNIDADES.map((u) => ficha(u, NOMBRE_UNIDAD[u][0]))}
      {ficha("castillo", "castillo")}
      <button
        type="button"
        className={`rn-puesto${plan.corona ? " tomada" : ""}`}
        disabled={!puedeCorona(tablero, yo, plan)}
        aria-pressed={plan.corona}
        aria-label={`Corona, ${PRECIO_CORONA} monedas`}
        onClick={() => {
          sonar("premio");
          alCambiar({ ...plan, sitio: null, corona: !plan.corona });
        }}
      >
        <Glifo de="corona" />
        <span className="rn-precio">{PRECIO_CORONA}</span>
      </button>
      {hayCompra && (
        <>
          <button
            type="button"
            className="rn-devolver"
            aria-label="Devolver todo"
            title="Devolver todo"
            onClick={() => alCambiar({ ...plan, compras: [], corona: false, ficha: null })}
          >
            ↺
          </button>
          <Sello listo etiqueta="Pagar" alTocar={alConfirmar} />
        </>
      )}
    </div>
  );
}
