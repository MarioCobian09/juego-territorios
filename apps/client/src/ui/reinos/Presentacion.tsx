import { useState, type CSSProperties, type ReactNode } from "react";
import type { Unidad } from "@territorios/shared";
import { sonar } from "../../audio/efectos";
import { PRECIO } from "../../sesion/comun/reinos";
import { Naipe } from "./Cartas";
import { Dado } from "./Dado";
import { Glifo } from "./Glifo";
import { NOMBRE_COMPRA } from "./saber";

const turno = (k: number) => ({ "--k": k }) as CSSProperties;
const ROJO = "#8f3322";
const AZUL = "#33507a";

/** Lo que hace cada soldado, en una línea, y un dado con el que acierta. */
const HACE: Record<Unidad, { texto: string; dado: number }> = {
  asedio: { texto: "Tira primero, dos dados. Acierta con 3 o más. Abre castillos.", dado: 3 },
  arquero: { texto: "Dispara después. Acierta con 5 o 6.", dado: 5 },
  caballeria: { texto: "Carga antes del choque. Acierta con 3 o más.", dado: 4 },
  lacayo: { texto: "Barato: ocupa tierras y cae antes que los demás.", dado: 6 },
};

/** El orden en que actúan en la batalla. */
const ORDEN: readonly Unidad[] = ["asedio", "arquero", "caballeria", "lacayo"];

function Soldados() {
  return (
    <ul className="rn-pr-soldados">
      {ORDEN.map((u, k) => (
        <li key={u} className={u} style={turno(k)}>
          <strong>{NOMBRE_COMPRA[u]}</strong>
          <span className="rn-pr-duelo" aria-hidden="true">
            <Glifo de={u} color={ROJO} className="ataca" />
            <i className="tiro" />
            <Glifo de="lacayo" color={AZUL} className="cae" />
          </span>
          <small>{HACE[u].texto}</small>
          <b>
            <Glifo de="moneda" /> {PRECIO[u]}
          </b>
        </li>
      ))}
    </ul>
  );
}

function Coronas({ objetivo }: { objetivo: number }) {
  return (
    <div className="rn-pr-coronas" aria-hidden="true">
      <Glifo de="ciudad" className="origen" />
      <span>
        {Array.from({ length: objetivo }, (_, k) => (
          <i key={k} style={turno(k)}>
            <Glifo de="corona" />
          </i>
        ))}
      </span>
    </div>
  );
}

const PASOS = [
  { de: "libro", texto: "Todos eligen dos cartas en secreto" },
  { de: "bota", texto: "Por turnos, cada quien usa la primera" },
  { de: "bota", texto: "Otra vuelta, con la segunda" },
  { de: "espadas", texto: "Se pelean las tierras en disputa" },
  { de: "corona", texto: "Se cuentan las coronas" },
] as const;

function Ronda() {
  return (
    <ol className="rn-pr-ronda">
      {PASOS.map((p, k) => (
        <li key={p.texto} style={turno(k)}>
          <Glifo de={p.de} color={ROJO} />
          <span>{p.texto}</span>
        </li>
      ))}
    </ol>
  );
}

function Carta() {
  return (
    <div className="rn-pr-carta">
      <Naipe carta="fortificar" />
      <ol>
        <li style={turno(0)}>
          <Glifo de="espadas" color={ROJO} />
          <span>
            <b>O conquistas:</b> tu tropa entra en una tierra vecina.
          </span>
        </li>
        <li style={turno(1)}>
          <Glifo de="bota" color={ROJO} />
          <span>
            <b>O mueves:</b> tu tropa cambia de sitio entre tierras tuyas.
          </span>
        </li>
        <li style={turno(2)}>
          <Glifo de="escudo" color={AZUL} />
          <span>
            <b>Y además, gratis:</b> esta te regala lacayos para defender una ciudad.
          </span>
        </li>
      </ol>
    </div>
  );
}

function Choque() {
  return (
    <div className="rn-pr-choque" aria-hidden="true">
      <span>
        <Glifo de="lacayo" color={ROJO} />
        <Dado n={5} i={0} acierta />
      </span>
      <Glifo de="espadas" className="medio" />
      <span className="pierde">
        <Dado n={2} i={1} acierta={false} />
        <Glifo de="lacayo" color={AZUL} />
      </span>
    </div>
  );
}

/** Lo esencial en cinco escenas animadas, antes de la primera partida (ADR-0051). */
export function Presentacion({ objetivo, alAcabar }: { objetivo: number; alAcabar(): void }) {
  const [i, setI] = useState(0);
  const escenas: { titulo: string; texto: string; dibujo: ReactNode }[] = [
    {
      titulo: `Gana quien reúna ${objetivo} coronas`,
      texto: "Cada ciudad tuya te da una. También se pueden comprar con monedas.",
      dibujo: <Coronas objetivo={objetivo} />,
    },
    {
      titulo: "Tus cuatro soldados",
      texto: "En batalla actúan en este orden. Los compras con monedas.",
      dibujo: <Soldados />,
    },
    {
      titulo: "Cómo pelean",
      texto:
        "Al final chocan todos: gana el dado más alto y cae un soldado del otro bando. Si empatan, gana quien defiende.",
      dibujo: <Choque />,
    },
    { titulo: "Así va cada ronda", texto: "", dibujo: <Ronda /> },
    {
      titulo: "Cómo se lee una carta",
      texto: "Los dos dibujos de arriba son dos opciones: haces solo una.",
      dibujo: <Carta />,
    },
  ];
  const e = escenas[i] as (typeof escenas)[number];
  const ultima = i === escenas.length - 1;
  return (
    <div className="ajustes-velo rn-pr-velo">
      <section
        className="rn-presentacion"
        role="dialog"
        aria-modal="true"
        aria-label="Cómo se juega"
      >
        <h2>{e.titulo}</h2>
        <div className="rn-pr-escena" key={i}>
          {e.dibujo}
        </div>
        {e.texto && <p>{e.texto}</p>}
        <footer>
          <button type="button" onClick={alAcabar}>
            Saltar
          </button>
          <span className="rn-pr-puntos" aria-label={`${i + 1} de ${escenas.length}`}>
            {escenas.map((x, k) => (
              <i key={x.titulo} className={k === i ? "va" : ""} />
            ))}
          </span>
          <button
            type="button"
            className="sigue"
            autoFocus
            onClick={() => {
              sonar("toque");
              if (ultima) alAcabar();
              else setI(i + 1);
            }}
          >
            {ultima ? "A jugar" : "Siguiente"}
          </button>
        </footer>
      </section>
    </div>
  );
}
