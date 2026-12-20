// «Preparación»: Rápida, Clásica o A mi manera; solo se ofrecen las opciones que sirven.
import { useState } from "react";
import type { GameConfig } from "@territorios/shared";
import type { PresetId } from "../../sesion/local/preparacion";
import {
  opcionesQueAplican,
  preparacionDe,
  TEXTO_PREPARACION,
  type Preparacion,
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

function Botones<T extends string>({
  titulo,
  nombre,
  valor,
  opciones,
  alCambiar,
}: {
  titulo: string;
  nombre: string;
  valor: T;
  opciones: readonly (readonly [T, string])[];
  alCambiar(v: T): void;
}) {
  return (
    <fieldset className="botones-opcion">
      <legend>{titulo}</legend>
      <div>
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
    </fieldset>
  );
}

export function OpcionesInicio({ inicio, jugadores }: { inicio: InicioProps; jugadores: number }) {
  const { config, alElegir, alCambiar } = inicio;
  const [abierta, setAbierta] = useState(false);
  const aplica = opcionesQueAplican(config.mode.type, jugadores);
  if (!aplica.colocacion) {
    return <p className="detalle">Reinos tiene su propia preparación: no hay nada que elegir.</p>;
  }
  const elegida: Preparacion = abierta ? "propia" : preparacionDe(config);
  return (
    <>
      <div className="tarjetas preparaciones">
        {(Object.keys(TEXTO_PREPARACION) as Preparacion[]).map((p) => (
          <label key={p} className={`tarjeta${p === elegida ? " elegida" : ""}`}>
            <input
              type="radio"
              name="preset"
              value={p}
              checked={p === elegida}
              onChange={() => {
                setAbierta(p === "propia");
                if (p !== "propia") alElegir(p);
              }}
            />
            <span className="tarjeta-titulo">{TEXTO_PREPARACION[p].nombre}</span>
            <span className="tarjeta-detalle">{TEXTO_PREPARACION[p].detalle}</span>
          </label>
        ))}
      </div>
      <Botones
        titulo="Dinámicas de mapa (bomba, puerto y fortaleza)"
        nombre="dinamicas"
        valor={config.dynamics ? "si" : "no"}
        opciones={[
          ["no", "Sin ellas"],
          ["si", "Con dinámicas"],
        ]}
        alCambiar={(v) => alCambiar({ dinamicas: v === "si" })}
      />
      {elegida === "propia" && (
        <div className="a-mi-manera">
          {aplica.territorios && (
            <Botones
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
            <Botones
              titulo="Capital"
              nombre="capital"
              valor={config.hqChoice ?? "secret"}
              opciones={[
                ["secret", "La elijo"],
                ["automatic", "Se elige sola"],
              ]}
              alCambiar={(capital) => alCambiar({ capital })}
            />
          )}
          <Botones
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
          <Botones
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
      )}
    </>
  );
}
