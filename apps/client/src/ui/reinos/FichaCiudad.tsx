import type { EstadoReinos, TerritoryId } from "@territorios/shared";
import { ciudadDe } from "../../sesion/comun/reinos";
import { Glifo } from "./Glifo";
import { DIBUJO_VENTAJA } from "./marcas";

export const VENTAJA: Record<string, string> = {
  arqueros: "Cada vez que cobres con ella, te regala 2 arqueros.",
  caballeria: "Cada vez que cobres con ella, te regala 1 jinete y 1 lacayo.",
  lacayos: "Cada vez que cobres con ella, te regala 4 lacayos.",
  corona: "Es la única que cuenta como dos coronas.",
  maniobra:
    "Después de conquistar puedes mover tropa gratis, y los castillos te cuestan 9 en vez de 12.",
  botin: "Ganas 4 monedas por cada batalla que ganes atacando.",
  asedio: "Cada catapulta que compres trae 4 lacayos gratis.",
  reclutar: "Puedes poner tropa comprada en todas tus tierras unidas a ella, no solo en ciudades.",
};

/** Lo que da una ciudad, dicho para quien juega por primera vez: se abre al tocarla. */
export function FichaCiudad({
  territorio,
  tablero,
  dueno,
}: {
  territorio: TerritoryId;
  tablero: EstadoReinos;
  /** De quién es, o `null` si está libre. */
  dueno: string | null;
}) {
  const c = ciudadDe(territorio);
  if (!c) return null;
  return (
    <aside className="rn-ficha" key={territorio} role="status">
      <strong>
        {c.nombre} <small>{dueno ?? "Libre"}</small>
      </strong>
      <span className="rn-ficha-fila">
        <Glifo de={c.ventaja ? "corona" : "coronaNegra"} />
        <small>
          Suma {c.ventaja === "corona" ? "2 coronas" : "1 corona"} de las {tablero.objetivo} para
          ganar.
        </small>
      </span>
      <span className="rn-ficha-fila">
        <Glifo de="moneda" />
        <small>Paga {c.valor} monedas al cobrar.</small>
      </span>
      {tablero.casillas[territorio]?.castillo && (
        <span className="rn-ficha-fila">
          <Glifo de="castillo" />
          <small>Con castillo: solo se ataca llevando una catapulta.</small>
        </span>
      )}
      {c.ventaja && (
        <span className="rn-ficha-fila">
          <Glifo de={DIBUJO_VENTAJA[c.ventaja] ?? "moneda"} color="#33507a" />
          <small>{VENTAJA[c.ventaja]}</small>
        </span>
      )}
    </aside>
  );
}
