import type { ReactNode } from "react";
import type { EstadoReinos, PlayerId, SucesoReinos, TerritoryId } from "@territorios/shared";
import { dur } from "../../estado/velocidad";
import { lacayosIniciales, tropaVacia } from "../../sesion/comun/reinos";
import { Dado } from "./Dado";
import { ajustarEnvio, cabeMas, cabeMenos, sitioDelSello, todosAlEnvio, type Plan } from "./flujo";
import { RuedaTropas } from "./RuedaTropas";
import { Sello } from "./Sello";

/** Lo que va pegado a un territorio: los dados del asalto, los medallones de la tropa o solo el sello. */
export function sobreElMapa(d: {
  suceso: SucesoReinos | null;
  clave: number;
  e: EstadoReinos;
  yo: PlayerId;
  plan: Plan;
  activo: boolean;
  color: string;
  listo: boolean;
  planear(p: Plan): void;
  confirmar(): void;
}): { territorio: TerritoryId; contenido: ReactNode } | null {
  const { suceso, e, yo, plan } = d;
  if (suceso?.tipo === "ASALTO") {
    return {
      territorio: suceso.a,
      contenido: (
        <div
          className="rn-piedras"
          key={d.clave}
          style={{ "--ms": `${dur(900)}ms` } as React.CSSProperties}
        >
          {suceso.dados.map((n, i) => (
            <Dado key={i} n={n} i={i} acierta={n >= 3} />
          ))}
        </div>
      ),
    };
  }
  const territorio = d.activo ? sitioDelSello(plan) : null;
  if (territorio === null) return null;
  const envio = plan.envios[plan.enfoque];
  const comun = { color: d.color, listo: d.listo, alConfirmar: d.confirmar };
  if (envio) {
    return {
      territorio,
      contenido: (
        <RuedaTropas
          key={`${plan.desde}-${envio.a}`}
          {...comun}
          tropas={envio.tropas}
          hay={e.casillas[plan.desde ?? ""]?.tropas ?? tropaVacia()}
          cabe={(u, n) => (n > 0 ? cabeMas(e, yo, plan, u) : cabeMenos(e, yo, plan, u))}
          alCambiar={(u, n) => d.planear(ajustarEnvio(e, yo, plan, u, n))}
          alTodos={() => d.planear(todosAlEnvio(e, yo, plan))}
        />
      ),
    };
  }
  if (plan.vecino !== null) {
    const tope = lacayosIniciales(e) - 1;
    return {
      territorio,
      contenido: (
        <RuedaTropas
          key={territorio}
          {...comun}
          tropas={{ ...tropaVacia(), lacayo: plan.cuantos }}
          hay={{ ...tropaVacia(), lacayo: tope }}
          cabe={(u, n) => u === "lacayo" && plan.cuantos + n >= 1 && plan.cuantos + n <= tope}
          alCambiar={(_, n) => d.planear({ ...plan, cuantos: plan.cuantos + n })}
        />
      ),
    };
  }
  return {
    territorio,
    contenido: (
      <div className="rn-rueda solo" key={territorio}>
        <Sello listo={d.listo} etiqueta="Confirmar" alTocar={d.confirmar} />
      </div>
    ),
  };
}
