import type { CardSymbol } from "@territorios/shared";
import { Icono } from "./cartas/Carta";
import type { Fuerza } from "./FuerzasCombate";
import "./franja.css";

/** Cuántas figuras caben por bando; la de más atrás resume el tamaño del ejército. */
const MAXIMO = 6;

/** Figuras de un ejército, de la primera línea hacia atrás. */
export function filaDe(ejercitos: number): CardSymbol[] {
  const n = Math.max(1, Math.min(MAXIMO, ejercitos));
  const fila: CardSymbol[] = Array.from({ length: n }, () => "infantry");
  if (ejercitos >= 5) fila[n - 1] = "cavalry";
  if (ejercitos >= 10) fila[n - 1] = "artillery";
  return fila;
}

/** Franja de combate (SPEC-UX-004 §6): las tropas de los dos bandos, frente a frente; caen con cada baja. */
export function FranjaCombate({ atacante, defensor }: { atacante: Fuerza; defensor: Fuerza }) {
  return (
    <div className="franja-combate" aria-hidden="true">
      {(
        [
          ["atacante", atacante],
          ["defensor", defensor],
        ] as const
      ).map(([bando, f]) => (
        <div
          key={bando}
          className={`franja-bando franja-${bando}`}
          style={{ "--c": f.color } as React.CSSProperties}
        >
          {filaDe(f.ejercitos).map((s, i) => (
            <svg key={i} viewBox="0 0 24 24" className={i < f.bajas ? "caida" : undefined}>
              <Icono simbolo={s} />
            </svg>
          ))}
        </div>
      ))}
    </div>
  );
}
