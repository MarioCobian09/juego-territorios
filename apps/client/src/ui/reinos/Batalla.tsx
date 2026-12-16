// Escena de batalla: las dos huestes frente a frente, por rangos (catapultas, arqueros, caballería y choque
// general), con sus dados de hueso. El resultado ya lo decidió el motor: aquí solo se ve.
import { useEffect, useState } from "react";
import type { Rango, SucesoReinos, TiradaReino, Tropa, Unidad } from "@territorios/shared";
import { BATALLA_ENTRA_MS, tiradaMs, UNIDADES } from "../../sesion/comun/reinos";
import { sonar } from "../../audio/efectos";
import { dur } from "../../estado/velocidad";
import { Dado } from "./Dado";
import { Glifo } from "./Glifo";

type SucesoBatalla = Extract<SucesoReinos, { tipo: "BATALLA" }>;

/** Con qué número acierta cada rango (el choque general se compara por parejas). */
const ACIERTA: Partial<Record<Rango, number>> = { asedio: 3, arquero: 5, caballeria: 3 };
/** Figuras que se dibujan como mucho de cada tipo; el número dice cuántas son. */
const MAX_FIGURAS: Record<Unidad, number> = { lacayo: 7, arquero: 4, caballeria: 4, asedio: 2 };

/** Qué dados valieron en la tirada: los de cada rango por su número; en el choque, quien gana su pareja. */
export function aciertosDe(t: TiradaReino): { atacante: boolean[]; defensor: boolean[] } {
  const minimo = ACIERTA[t.rango];
  if (minimo !== undefined) {
    return {
      atacante: t.atacante.map((d) => d >= minimo),
      defensor: t.defensor.map((d) => d >= minimo),
    };
  }
  const orden = (ds: readonly number[]) =>
    ds.map((d, i) => ({ d, i })).sort((x, y) => y.d - x.d || x.i - y.i);
  const a = orden(t.atacante);
  const d = orden(t.defensor);
  const r = { atacante: t.atacante.map(() => false), defensor: t.defensor.map(() => false) };
  for (let k = 0; k < Math.min(a.length, d.length); k++) {
    const x = a[k] as { d: number; i: number };
    const y = d[k] as { d: number; i: number };
    if (x.d > y.d) r.atacante[x.i] = true;
    else r.defensor[y.i] = true;
  }
  return r;
}

const SONIDO: Record<Rango, () => void> = {
  asedio: () => sonar("catapulta"),
  arquero: () => sonar("flechas", 5),
  caballeria: () => sonar("tropas", 12),
  general: () => sonar("espada", 3),
};

function Hueste({
  lado,
  color,
  queda,
  tuvo,
  ataca,
  gana,
}: {
  lado: "izq" | "der";
  color: string;
  queda: Tropa;
  tuvo: Tropa;
  /** Rango que da un paso al frente. */
  ataca: Rango | null;
  gana: boolean;
}) {
  return (
    <div className={`rn-hueste ${lado}${gana ? " gana" : ""}`}>
      {UNIDADES.filter((u) => tuvo[u] > 0).map((u) => {
        const figuras = Math.min(MAX_FIGURAS[u], tuvo[u]);
        // Con más unidades que figuras, caen en proporción (y siempre queda una si queda alguien).
        const vivas = Math.ceil((queda[u] / tuvo[u]) * figuras);
        const frente = ataca === u || ataca === "general";
        return (
          <div key={u} className={`rn-fila rn-fila-${u}${frente ? " frente" : ""}`}>
            {Array.from({ length: figuras }, (_, i) => (
              <span
                key={i}
                className={`rn-figura${i < vivas ? "" : " cae"}`}
                style={{ "--k": i } as React.CSSProperties}
              >
                <Glifo de={u} color={color} />
              </span>
            ))}
            <b key={queda[u]} className={queda[u] === 0 ? "nadie" : ""}>
              {queda[u]}
            </b>
          </div>
        );
      })}
    </div>
  );
}

export function Batalla({
  suceso,
  colorAtacante,
  colorDefensor,
  nombreAtacante,
  nombreDefensor,
  lugar,
  alSaltar,
}: {
  suceso: SucesoBatalla;
  colorAtacante: string;
  colorDefensor: string;
  nombreAtacante: string;
  nombreDefensor: string;
  lugar: string | null;
  alSaltar(): void;
}) {
  /** Tirada que se ve (−1: aún llegan) y si ya cayeron los dados. */
  const [paso, setPaso] = useState<{ i: number; golpe: boolean }>({ i: -1, golpe: true });
  const { tiradas } = suceso;
  useEffect(() => {
    sonar("tambor", 4);
    const relojes: number[] = [];
    let t = BATALLA_ENTRA_MS;
    tiradas.forEach((x, i) => {
      const ms = tiradaMs(i);
      relojes.push(
        window.setTimeout(() => {
          setPaso({ i, golpe: false });
          sonar("dado", 1);
        }, dur(t)),
        window.setTimeout(
          () => {
            setPaso({ i, golpe: true });
            SONIDO[x.rango]();
          },
          dur(t + ms * 0.52),
        ),
      );
      t += ms;
    });
    relojes.push(window.setTimeout(() => setPaso({ i: tiradas.length, golpe: true }), dur(t)));
    return () => relojes.forEach((r) => window.clearTimeout(r));
  }, [tiradas]);

  const acabo = paso.i >= tiradas.length;
  const tirada = tiradas[paso.i] ?? null;
  const contada = tiradas[paso.golpe ? Math.min(paso.i, tiradas.length - 1) : paso.i - 1];
  const a = contada?.quedaAtacante ?? suceso.tropasAtacante;
  const d = contada?.quedaDefensor ?? suceso.tropasDefensor;
  const ok = tirada ? aciertosDe(tirada) : null;
  const gana = acabo ? suceso.ganador : undefined;
  return (
    <div
      className={`rn-batalla${acabo ? " acabo" : ""}${suceso.castillo ? " con-castillo" : ""}`}
      role="dialog"
      aria-label={`${nombreAtacante} ataca a ${nombreDefensor}${lugar ? ` en ${lugar}` : ""}`}
      style={{ "--a": colorAtacante, "--d": colorDefensor } as React.CSSProperties}
      onClick={alSaltar}
    >
      <div className="rn-campo">
        <div className="rn-cielo" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        {lugar && <h2 className="rn-lugar">{lugar}</h2>}
        {suceso.castillo && (
          <span className="rn-fortaleza" aria-hidden="true">
            <Glifo de="castillo" color={colorDefensor} />
          </span>
        )}
        <Hueste
          lado="izq"
          color={colorAtacante}
          queda={a}
          tuvo={suceso.tropasAtacante}
          ataca={paso.golpe && tirada && tirada.atacante.length > 0 ? tirada.rango : null}
          gana={gana === suceso.atacante}
        />
        <Hueste
          lado="der"
          color={colorDefensor}
          queda={d}
          tuvo={suceso.tropasDefensor}
          ataca={paso.golpe && tirada && tirada.defensor.length > 0 ? tirada.rango : null}
          gana={gana === suceso.defensor}
        />
        {tirada && paso.golpe && (tirada.rango === "arquero" || tirada.rango === "asedio") && (
          <div className={`rn-proyectiles ${tirada.rango}`} key={`p${paso.i}`} aria-hidden="true">
            {tirada.atacante.slice(0, 6).map((_, i) => (
              <i key={`a${i}`} className="ida" style={{ "--k": i } as React.CSSProperties} />
            ))}
            {tirada.defensor.slice(0, 6).map((_, i) => (
              <i key={`d${i}`} className="vuelta" style={{ "--k": i } as React.CSSProperties} />
            ))}
          </div>
        )}
        {tirada && (
          <div
            className="rn-tirada"
            key={paso.i}
            style={{ "--ms": `${dur(tiradaMs(paso.i) * 0.48)}ms` } as React.CSSProperties}
          >
            {(["atacante", "defensor"] as const).map((lado) => (
              <div key={lado} className={`rn-dados ${lado}${paso.golpe ? " caidos" : ""}`}>
                {tirada[lado].map((n, i) => (
                  <Dado key={i} n={n} i={i} acierta={paso.golpe && ok?.[lado][i] === true} />
                ))}
                {lado === "defensor" && tirada.repite && (
                  <span
                    className="rn-repite"
                    title="El castillo repite los dados"
                    aria-hidden="true"
                  >
                    <Glifo de="castillo" color={colorDefensor} />↻
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {tirada && paso.golpe && (
          <div className="rn-bajas" key={`b${paso.i}`} aria-hidden="true">
            <b>{tirada.bajasAtacante > 0 ? `−${tirada.bajasAtacante}` : ""}</b>
            <b>{tirada.bajasDefensor > 0 ? `−${tirada.bajasDefensor}` : ""}</b>
          </div>
        )}
        {acabo && (
          <div
            className={`rn-gana ${suceso.ganador === suceso.atacante ? "izq" : suceso.ganador === null ? "nadie" : "der"}`}
          >
            <Glifo
              de={suceso.ganador === null ? "espadas" : "escudo"}
              color={suceso.ganador === suceso.atacante ? colorAtacante : colorDefensor}
            />
            {suceso.oro > 0 && (
              <span className="rn-botin">
                <Glifo de="moneda" />+{suceso.oro}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
