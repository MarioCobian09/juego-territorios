import { useMemo } from "react";
import type { CartaReino } from "@territorios/shared";
import { CIUDADES } from "../../sesion/comun/reinos";
import { VENTAJA } from "./FichaCiudad";
import { Glifo } from "./Glifo";
import { DIBUJO_CARTA } from "./glifos";
import { CONSEJOS, PARA_QUE, PRECIOS, RANGOS_BATALLA, SIGNOS, SOLDADOS, type Fila } from "./saber";

function Lista({ filas }: { filas: readonly Fila[] }) {
  return (
    <ul>
      {filas.map((f) => (
        <li key={f.texto}>
          <Glifo de={f.de} color="#8f3322" />
          <span>{f.texto}</span>
        </li>
      ))}
    </ul>
  );
}

/** Las reglas enteras, en palabras corrientes: se abren cuando se quiera, con o sin tutorial. */
export function Libro({
  objetivo,
  ahora,
  alCerrar,
}: {
  objetivo: number;
  /** Lo que dice el letrero en este momento. */
  ahora: { titulo: string; texto: string };
  alCerrar(): void;
}) {
  const cartas = useMemo(
    () =>
      (Object.keys(DIBUJO_CARTA) as CartaReino[]).map((c): Fila => ({
        de: DIBUJO_CARTA[c].signo,
        texto: `${DIBUJO_CARTA[c].nombre}. ${DIBUJO_CARTA[c].texto}`,
      })),
    [],
  );
  const ciudades = CIUDADES.flatMap((c): Fila[] =>
    c.ventaja
      ? [{ de: "corona", texto: `${c.nombre}, paga ${c.valor}. ${VENTAJA[c.ventaja]}` }]
      : [],
  );
  const negras = CIUDADES.filter((c) => c.ventaja === null)
    .map((c) => `${c.nombre} (${c.valor})`)
    .join(", ");
  return (
    <div
      className="ajustes-velo"
      onClick={(e) => {
        if (e.target === e.currentTarget) alCerrar();
      }}
    >
      <section className="rn-libro" role="dialog" aria-modal="true" aria-label="Cómo se juega">
        <header>
          <h2>Cómo se juega</h2>
          <button type="button" onClick={alCerrar} autoFocus>
            Cerrar
          </button>
        </header>
        <h3>Qué pasa ahora</h3>
        <p>
          <strong>{ahora.titulo}.</strong> {ahora.texto}
        </p>
        <h3>Consejos</h3>
        <Lista filas={CONSEJOS} />
        <h3>Para ganar</h3>
        <p>
          Ten {objetivo} coronas al terminar una ronda. Cada ciudad da una (Roma, dos) y también se
          compran. Si te quedas sin ciudades, caes; con una corona comprada tienes una ronda más
          para recuperarte.
        </p>
        <h3>Una ronda</h3>
        <p>
          Todos eligen dos cartas en secreto. Por turnos, cada quien usa la primera; luego, otra
          vuelta con la segunda. Al final se pelean las batallas y se cuentan las coronas. Las
          cartas usadas vuelven cuando gastas las ocho.
        </p>
        <h3>Los dibujos de las cartas</h3>
        <Lista filas={SIGNOS} />
        <h3>Las cinco cartas</h3>
        <Lista filas={cartas} />
        <h3>Los soldados</h3>
        <Lista filas={SOLDADOS} />
        <h3>Las monedas</h3>
        <p>
          Al cobrar eliges una ciudad: paga su número, más el de cada ciudad unida a ella por
          tierras tuyas, más 1 por cada tierra sin ciudad. Lo que está en disputa no paga ni une.
          Ocupar una ciudad libre también te da su número, una vez.
        </p>
        <Lista filas={PRECIOS} />
        <h3>Conquistar y mover</h3>
        <p>
          Al conquistar dejas al menos un soldado en casa. La tierra libre es tuya al momento; la
          ajena queda en disputa hasta el final de la ronda. Al mover puedes vaciar una tierra sin
          ciudad ni castillo, pero deja de ser tuya. De una tierra atacada no se puede huir.
        </p>
        <h3>Las batallas</h3>
        <p>
          Los dos bandos tiran a la vez, en este orden, y se repite hasta que quede uno. Caen
          primero los soldados más baratos.
        </p>
        <Lista
          filas={[...RANGOS_BATALLA, { de: "castillo", texto: `Castillo: ${PARA_QUE.castillo}` }]}
        />
        <h3>Ciudades con corona dorada</h3>
        <p>Dan una ventaja a su dueño. Si la ganas en batalla, cuenta desde la ronda siguiente.</p>
        <Lista filas={ciudades} />
        <h3>Ciudades con corona negra</h3>
        <p>Dan corona y monedas, sin ventaja: {negras}.</p>
      </section>
    </div>
  );
}
