import type { Vista } from "../../sesion/tipos";
import { continentesDelMapa } from "../../sesion/comun/continentes";
import { LUGAR } from "./dinamicasMapa";
import { EXPLICACION, NOMBRE_LUGAR, poderDelLugar } from "./poderes";

/** Ventana de bonos: cada región (o continente) con su bono, quién la tiene y qué territorios la forman. */
export function PanelBonos({ vista }: { vista: Vista }) {
  const { territories, players } = vista.publico;
  const continentes = continentesDelMapa(vista.publico.config.mapId);
  // Qué hace cada lugar especial de esta partida; dónde están se ve en el mapa.
  const lugares = new Map(
    Object.entries(vista.publico.dynamics?.places ?? {}).map(([id, tipo]) => [LUGAR[tipo], id]),
  );
  const hechos = vista.publico.tradesCount;
  const valores = Array.from({ length: Math.max(6, hechos + 1) }, (_, i) =>
    vista.ayudas.valorCanje(i),
  );
  return (
    <section className="panel-lateral" aria-label="Bonos">
      <h2>Bonos</h2>
      <h3>Ejércitos por turno</h3>
      <p className="detalle">
        Al empezar tu turno recibes uno por cada 3 territorios que tengas (mínimo 3), más el bono de
        cada zona completa y lo que canjees con cartas.
      </p>
      {lugares.size > 0 && (
        <>
          <h3>Lugares especiales</h3>
          {[...lugares].map(([lugar, id]) => {
            const poder = poderDelLugar(vista, id);
            return (
              poder && (
                <p key={lugar} className="detalle">
                  <strong>{NOMBRE_LUGAR[lugar]}</strong> · {EXPLICACION[poder]}
                </p>
              )
            );
          })}
        </>
      )}
      <h3>Zonas</h3>
      <p className="detalle">
        Si al empezar tu turno controlas todos los territorios de una zona, recibes su bono en
        ejércitos. Las placas «+N» del mapa marcan cada zona.
      </p>
      <ul className="lista-plana bonos-lista">
        {continentes.map((c) => {
          const duenos = new Set(c.territorios.map((t) => territories[t.id]?.owner));
          const unico = duenos.size === 1 ? [...duenos][0] : undefined;
          // Quien está a un territorio de completar la zona: es a quien hay que vigilar (SPEC-UX-003 §3).
          const casi = Object.keys(players).find(
            (id) =>
              c.territorios.length > 1 &&
              c.territorios.filter((t) => territories[t.id]?.owner === id).length ===
                c.territorios.length - 1,
          );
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
                  {!unico && casi !== undefined && (
                    <span className="bono-casi">
                      {" "}
                      {casi === vista.yo
                        ? "Te falta 1"
                        : `⚠ A ${players[casi]?.name ?? "alguien"} le falta 1`}
                    </span>
                  )}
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
      <h3>Canje de cartas</h3>
      <p className="detalle">
        Cada canje vale más que el anterior (tres iguales o una de cada tipo; las de territorios
        tuyos dan +2 en ese territorio).
      </p>
      <ol className="lista-plana tabla-canje">
        {valores.map((v, i) => (
          <li key={i} className={i === hechos ? "actual" : undefined}>
            {i + 1}.º canje: <strong>{v}</strong>
            {i === hechos ? " ← el siguiente" : ""}
          </li>
        ))}
        <li className="detalle">Después, +5 en cada canje.</li>
      </ol>
    </section>
  );
}
