import type { GameConfig } from "@territorios/shared";
import { pasosDeInicio } from "../../sesion/comun/opcionesPartida";

export function ResumenInicio({ config, jugadores }: { config: GameConfig; jugadores: number }) {
  return (
    <section className="resumen-inicio" aria-label="Así empezará">
      <h2>Así empezará</h2>
      <ol>
        {pasosDeInicio(config, jugadores).map((paso) => (
          <li key={paso}>{paso}</li>
        ))}
      </ol>
    </section>
  );
}
