import type { Vista } from "../../sesion/tipos";
import { continentesDelMapa } from "../../sesion/comun/continentes";

/** Ventana de bonos: cada región (o continente) con su bono, quién la tiene y qué territorios la forman. */
export function PanelBonos({ vista }: { vista: Vista }) {
  const { territories, players } = vista.publico;
  const continentes = continentesDelMapa(vista.publico.config.mapId);
  return (
    <section className="panel-lateral" aria-label="Bonos">
      <h2>Bonos</h2>
      <p className="detalle">
        Si al empezar tu turno controlas todos los territorios de una zona, recibes su bono en
        ejércitos. Las placas «+N» del mapa marcan cada zona.
      </p>
      <ul className="lista-plana bonos-lista">
        {continentes.map((c) => {
          const duenos = new Set(c.territorios.map((t) => territories[t.id]?.owner));
          const unico = duenos.size === 1 ? [...duenos][0] : undefined;
          const mios = c.territorios.filter((t) => territories[t.id]?.owner === vista.yo).length;
          return (
            <li key={c.id} className="bono-fila">
              <details>
                <summary>
                  <span
                    className="bono-punto"
                    aria-hidden="true"
                    style={c.color ? { background: c.color } : undefined}
                  />
                  <strong>{c.nombre}</strong> · +{c.bono}
                  <span className="detalle">
                    {" "}
                    {unico
                      ? `(la tiene ${players[unico]?.name ?? "alguien"})`
                      : `(${mios}/${c.territorios.length} tuyos)`}
                  </span>
                </summary>
                <p className="detalle">
                  {c.territorios
                    .map((t) =>
                      territories[t.id]?.owner === vista.yo ? `✓ ${t.nombre}` : t.nombre,
                    )
                    .join(" · ")}
                </p>
              </details>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
