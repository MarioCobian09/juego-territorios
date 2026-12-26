// «Preparación»: cada opción en su fila, siempre a la vista; solo salen las que sirven. «Rápida» y
// «Clásica» no son otra opción: rellenan las filas (ADR-0048).
import { useId } from "react";
import type { GameConfig } from "@territorios/shared";
import type { PresetId } from "../../sesion/local/preparacion";
import {
  opcionesQueAplican,
  preparacionDe,
  TEXTO_PREPARACION,
} from "../../sesion/comun/opcionesPartida";

export interface CambioInicio {
  reparto?: GameConfig["territoryDistribution"];
  colocacion?: GameConfig["initialPlacement"];
  capital?: NonNullable<GameConfig["hqChoice"]>;
  dadosDefensor?: GameConfig["defenderDice"];
  dinamicas?: boolean;
}

export interface InicioProps {
  /** La configuración tal como quedará. */
  config: GameConfig;
  alElegir(preset: PresetId): void;
  alCambiar(cambio: CambioInicio): void;
}

function Fila<T extends string>({
  titulo,
  detalle,
  nombre,
  valor,
  opciones,
  alCambiar,
}: {
  titulo: string;
  detalle?: string;
  nombre: string;
  valor: T;
  opciones: readonly (readonly [T, string])[];
  alCambiar(v: T): void;
}) {
  const id = useId();
  return (
    <div className="fila-opcion" role="radiogroup" aria-labelledby={id}>
      <div className="fila-titulo">
        <span id={id}>{titulo}</span>
        {detalle && <small>{detalle}</small>}
      </div>
      <div className="fila-botones">
        {opciones.map(([v, texto]) => (
          <label key={v} className={v === valor ? "elegida" : ""}>
            <input
              type="radio"
              name={nombre}
              value={v}
              checked={v === valor}
              onChange={() => alCambiar(v)}
            />
            {texto}
          </label>
        ))}
      </div>
    </div>
  );
}

const ATAJOS = ["recommended", "official-2016"] as const;

export function OpcionesInicio({ inicio, jugadores }: { inicio: InicioProps; jugadores: number }) {
  const { config, alElegir, alCambiar } = inicio;
  const aplica = opcionesQueAplican(config.mode.type, jugadores);
  if (!aplica.colocacion) {
    return <p className="detalle">Reinos tiene su propia preparación: no hay nada que elegir.</p>;
  }
  const puesta = preparacionDe(config);
  return (
    <div className="opciones-inicio">
      <div className="rellenar" role="radiogroup" aria-label="Rellenar como">
        <span aria-hidden="true">Rellenar como</span>
        {ATAJOS.map((p) => (
          <label
            key={p}
            className={p === puesta ? "elegida" : ""}
            title={TEXTO_PREPARACION[p].detalle}
          >
            <input
              type="radio"
              name="preset"
              value={p}
              checked={p === puesta}
              onChange={() => alElegir(p)}
            />
            {TEXTO_PREPARACION[p].nombre}
          </label>
        ))}
      </div>
      <h3>Cómo empieza</h3>
      {aplica.territorios && (
        <Fila
          titulo="Territorios"
          nombre="reparto"
          valor={config.territoryDistribution}
          opciones={[
            ["random", "Al azar"],
            ["draft", "Cada quien elige"],
          ]}
          alCambiar={(reparto) => alCambiar({ reparto })}
        />
      )}
      {aplica.capital && (
        <Fila
          titulo="Capital"
          nombre="capital"
          valor={config.hqChoice ?? "secret"}
          opciones={[
            ["secret", "Cada quien elige"],
            ["automatic", "Se elige sola"],
          ]}
          alCambiar={(capital) => alCambiar({ capital })}
        />
      )}
      <Fila
        titulo="Ejércitos iniciales"
        nombre="colocacion"
        valor={config.initialPlacement}
        opciones={[
          ["automatic", "Se ponen solos"],
          ["one-by-one", "Por turnos"],
          ["simultaneous", "A la vez, en secreto"],
        ]}
        alCambiar={(colocacion) => alCambiar({ colocacion })}
      />
      <h3>Durante la partida</h3>
      <Fila
        titulo="Lugares especiales"
        detalle="Misiles, escudos, puertos, fábricas… al azar"
        nombre="dinamicas"
        valor={config.dynamics ? "si" : "no"}
        opciones={[
          ["no", "Ninguno"],
          ["si", "Al azar"],
        ]}
        alCambiar={(v) => alCambiar({ dinamicas: v === "si" })}
      />
      <Fila
        titulo="Dados del defensor"
        nombre="dados"
        valor={config.defenderDice}
        opciones={[
          ["auto-max", "Siempre el máximo"],
          ["defender-chooses", "El defensor elige"],
        ]}
        alCambiar={(dadosDefensor) => alCambiar({ dadosDefensor })}
      />
    </div>
  );
}
