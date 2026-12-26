// Escena de batalla: las dos huestes frente a frente, por rangos (catapultas, arqueros, caballería y choque
// general), con sus dados de hueso. El resultado ya lo decidió el motor: aquí solo se ve.
import { useEffect, useRef, useState } from "react";
import type { Rango, SucesoReinos, TiradaReino, Tropa } from "@territorios/shared";
import { BATALLA_ENTRA_MS, tiradaMs, UNIDADES } from "../../sesion/comun/reinos";
import { sonar } from "../../audio/efectos";
import { dur } from "../../estado/velocidad";
import { hayWebGL } from "../../mapa/base3d";
import { puedeAnimar } from "../../mapa/efectos";
import type { Campo, Cuenta } from "./campo3d";
import { Dado } from "./Dado";
import { finDeBatalla, leerTirada } from "./cronica";
import { figurasDe, vivasDe } from "./formacion";
import { Glifo } from "./Glifo";
import { monumentoDe } from "./marcas";

type SucesoBatalla = Extract<SucesoReinos, { tipo: "BATALLA" }>;

/** Con qué número acierta cada rango (el choque general se compara por parejas). */
const ACIERTA: Partial<Record<Rango, number>> = { asedio: 3, arquero: 5, caballeria: 3 };
/** Parte de cada tirada en la que ruedan los dados; lo demás es el golpe. */
const RUEDAN = 0.52;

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
        const figuras = figurasDe(u, tuvo[u]);
        const vivas = vivasDe(u, queda[u], tuvo[u]);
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
  mio = null,
  quieta = false,
  conCalma = false,
  alAcabar,
  alSaltar,
}: {
  suceso: SucesoBatalla;
  colorAtacante: string;
  colorDefensor: string;
  nombreAtacante: string;
  nombreDefensor: string;
  lugar: string | null;
  /** En qué bando pelea quien mira. */
  mio?: "atacante" | "defensor" | null;
  /** Los dados esperan: se está explicando la batalla. */
  quieta?: boolean;
  /** El resultado se queda hasta tocar «Seguir». */
  conCalma?: boolean;
  alAcabar?(): void;
  alSaltar(): void;
}) {
  /** Tirada que se ve (−1: aún llegan) y si ya cayeron los dados. */
  const [paso, setPaso] = useState<{ i: number; golpe: boolean }>({ i: -1, golpe: true });
  const { tiradas } = suceso;
  useEffect(() => {
    if (quieta) return;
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
          dur(t + ms * RUEDAN),
        ),
      );
      t += ms;
    });
    relojes.push(window.setTimeout(() => setPaso({ i: tiradas.length, golpe: true }), dur(t)));
    return () => relojes.forEach((r) => window.clearTimeout(r));
  }, [tiradas, quieta]);

  // El campo en 3D; si aquí no se puede, los dibujos planos de siempre.
  const [plano, setPlano] = useState(() => !hayWebGL() || !puedeAnimar());
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [inicio] = useState(() => performance.now());
  const lienzo = useRef<HTMLDivElement>(null);
  const campo = useRef<Campo | null>(null);
  const pasoVisto = useRef(paso);
  useEffect(() => {
    pasoVisto.current = paso;
    campo.current?.paso(paso);
  }, [paso]);
  useEffect(() => {
    if (plano) return;
    let vigente = true;
    import("./campo3d")
      .then((m) => {
        const padre = lienzo.current;
        if (!vigente || !padre) return;
        campo.current = m.campoListo()
          ? m.crearCampo(
              padre,
              {
                tropas: { atacante: suceso.tropasAtacante, defensor: suceso.tropasDefensor },
                colores: { atacante: colorAtacante, defensor: colorDefensor },
                castillo: suceso.castillo,
                monumento: monumentoDe(suceso.territorio),
                tiradas: suceso.tiradas,
                inicio,
                entraMs: dur(BATALLA_ENTRA_MS * 0.86),
                golpeMs: (i) => dur(tiradaMs(i) * (1 - RUEDAN)),
              },
              setCuentas,
            )
          : null;
        if (campo.current) campo.current.paso(pasoVisto.current);
        else setPlano(true);
      })
      .catch(() => vigente && setPlano(true));
    return () => {
      vigente = false;
      campo.current?.destruir();
      campo.current = null;
    };
  }, [suceso, colorAtacante, colorDefensor, plano, inicio]);

  const acabo = paso.i >= tiradas.length;
  const tirada = tiradas[paso.i] ?? null;
  const contada = tiradas[paso.golpe ? Math.min(paso.i, tiradas.length - 1) : paso.i - 1];
  const a = contada?.quedaAtacante ?? suceso.tropasAtacante;
  const d = contada?.quedaDefensor ?? suceso.tropasDefensor;
  const ok = tirada ? aciertosDe(tirada) : null;
  const gana = acabo ? suceso.ganador : undefined;
  useEffect(() => {
    if (acabo && conCalma) alAcabar?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acabo, conCalma]);
  const bandos = {
    atacante: { nombre: nombreAtacante, yo: mio === "atacante" },
    defensor: { nombre: nombreDefensor, yo: mio === "defensor" },
  };
  const texto = tirada ? leerTirada(tirada, bandos) : null;
  return (
    <div
      className={`rn-batalla${acabo ? " acabo" : ""}${suceso.castillo ? " con-castillo" : ""}`}
      role="dialog"
      aria-label={`${nombreAtacante} ataca a ${nombreDefensor}${lugar ? ` en ${lugar}` : ""}`}
      style={{ "--a": colorAtacante, "--d": colorDefensor } as React.CSSProperties}
    >
      <div className="rn-campo">
        <div className="rn-cielo" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        {!plano && <div className="rn-tres" ref={lienzo} />}
        <div className="rn-bandos">
          <span className="atacante">
            <small>Ataca</small> {bandos.atacante.yo ? "Tú" : nombreAtacante}
          </span>
          <span className="defensor">
            <small>Defiende</small> {bandos.defensor.yo ? "Tú" : nombreDefensor}
          </span>
        </div>
        <div className="rn-cronica" role="status">
          {acabo ? (
            <strong>{finDeBatalla(suceso, bandos, lugar)}</strong>
          ) : texto ? (
            <>
              <strong>{texto.titulo}</strong>
              <span>{texto.regla}</span>
              <b className={paso.golpe ? "" : "falta"}>{texto.resultado}</b>
            </>
          ) : (
            <>
              <strong>Batalla{lugar ? ` por ${lugar}` : ""}</strong>
              <span>Pelean hasta que solo quede un bando.</span>
            </>
          )}
        </div>
        <button type="button" className="rn-saltar" onClick={alSaltar}>
          {acabo ? "Seguir" : "Saltar"}
        </button>
        {!plano && (
          <div className="rn-cuentas">
            {cuentas.map(({ bando, unidad, x, y }) => {
              const n = (bando === "atacante" ? a : d)[unidad];
              return (
                <b
                  key={`${bando}${unidad}${n}`}
                  className={`${bando}${n === 0 ? " nadie" : ""}`}
                  style={{ left: `${x}%`, top: `max(${y}%, var(--bajo-cronica))` }}
                >
                  {n}
                </b>
              );
            })}
          </div>
        )}
        {plano && (
          <>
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
              <div
                className={`rn-proyectiles ${tirada.rango}`}
                key={`p${paso.i}`}
                aria-hidden="true"
              >
                {tirada.atacante.slice(0, 6).map((_, i) => (
                  <i key={`a${i}`} className="ida" style={{ "--k": i } as React.CSSProperties} />
                ))}
                {tirada.defensor.slice(0, 6).map((_, i) => (
                  <i key={`d${i}`} className="vuelta" style={{ "--k": i } as React.CSSProperties} />
                ))}
              </div>
            )}
          </>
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
          <div className="rn-gana">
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
