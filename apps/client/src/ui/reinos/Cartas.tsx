import { useState } from "react";
import type { CartaReino } from "@territorios/shared";
import { sonar } from "../../audio/efectos";
import { DIBUJO_CARTA } from "./glifos";
import { Glifo } from "./Glifo";
import { Sello } from "./Sello";

/** El dibujo de una carta de pergamino. */
export function Naipe({ carta }: { carta: CartaReino }) {
  const d = DIBUJO_CARTA[carta];
  return (
    <span className={`rn-naipe rn-naipe-${carta}`}>
      <b>{d.nombre}</b>
      <span className="rn-ordenes">
        <span>
          <Glifo de={d.ordenes[0]} color="#8f3322" />
          {d.doble && <small>×2</small>}
        </span>
        <em>o</em>
        <span>
          <Glifo de={d.ordenes[1]} color="#8f3322" />
        </span>
      </span>
      <span className="rn-extra">
        {d.extra && (
          <>
            +<Glifo de={d.extra} color="#33507a" />
          </>
        )}
      </span>
    </span>
  );
}

export function NaipeChico({ carta }: { carta: CartaReino | null }) {
  const d = carta ? DIBUJO_CARTA[carta] : null;
  return (
    <span className={`rn-chica${d ? " vista" : ""}`}>
      {d && <Glifo de={d.signo} color="#8f3322" />}
    </span>
  );
}

const NUMERAL = ["I", "II"] as const;

/** La mano en abanico: se tocan dos cartas, en el orden en que se jugarán, y se sellan. */
export function Mano({
  mano,
  alElegir,
}: {
  mano: readonly CartaReino[];
  alElegir(cartas: [CartaReino, CartaReino]): void;
}) {
  const [elegidas, setElegidas] = useState<number[]>([]);
  /** La última que se tocó: se explica encima. */
  const [mirada, setMirada] = useState<CartaReino | null>(null);
  const tocar = (i: number) => {
    sonar("carta");
    setMirada(mano[i] ?? null);
    setElegidas((x) =>
      x.includes(i) ? x.filter((k) => k !== i) : x.length < 2 ? [...x, i] : [x[0] as number, i],
    );
  };
  const n = mano.length;
  const par = elegidas.map((i) => mano[i]);
  return (
    <div className="rn-mano" style={{ "--n": n } as React.CSSProperties}>
      <p className="rn-explica" role="status">
        {mirada ? (
          <>
            <strong>{DIBUJO_CARTA[mirada].nombre}.</strong> {DIBUJO_CARTA[mirada].texto}
          </>
        ) : (
          "Toca una carta para ver qué hace. De cada una harás una de sus dos órdenes."
        )}
      </p>
      <div className="rn-abanico" role="group" aria-label="Elige dos cartas">
        {mano.map((carta, i) => {
          const orden = elegidas.indexOf(i);
          return (
            <button
              key={i}
              type="button"
              className={`rn-carta${orden >= 0 ? " elegida" : ""}`}
              style={{ "--i": i - (n - 1) / 2, "--k": i } as React.CSSProperties}
              aria-pressed={orden >= 0}
              aria-label={`${DIBUJO_CARTA[carta].nombre}. ${DIBUJO_CARTA[carta].texto}`}
              onClick={() => tocar(i)}
            >
              <Naipe carta={carta} />
              {orden >= 0 && <span className="rn-lacre">{NUMERAL[orden]}</span>}
            </button>
          );
        })}
      </div>
      <Sello
        listo={par.length === 2}
        etiqueta="Sellar las dos cartas"
        alTocar={() => {
          if (par[0] && par[1]) alElegir([par[0], par[1]]);
        }}
      />
    </div>
  );
}
