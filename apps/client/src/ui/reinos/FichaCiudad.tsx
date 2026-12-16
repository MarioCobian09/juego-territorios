import type { EstadoReinos, TerritoryId } from "@territorios/shared";
import { ciudadDe } from "../../sesion/comun/reinos";
import { Glifo } from "./Glifo";
import { DIBUJO_VENTAJA } from "./marcas";

const VENTAJA: Record<string, string> = {
  arqueros: "+2 arqueros con cada tributo",
  caballeria: "+1 jinete y +1 lacayo con cada tributo",
  lacayos: "+4 lacayos con cada tributo",
  corona: "Vale dos coronas",
  maniobra: "Una marcha gratis tras conquistar; castillos a 9",
  botin: "+4 monedas por batalla ganada al atacar",
  asedio: "+4 lacayos con cada catapulta",
  reclutar: "Recluta en toda su tierra unida",
};

/** Lo que da una ciudad: se abre al tocarla. */
export function FichaCiudad({
  territorio,
  tablero,
}: {
  territorio: TerritoryId;
  tablero: EstadoReinos;
}) {
  const c = ciudadDe(territorio);
  if (!c) return null;
  return (
    <aside className="rn-ficha" key={territorio} role="status">
      <strong>{c.nombre}</strong>
      <span className="rn-ficha-fila">
        <Glifo de={c.ventaja ? "corona" : "coronaNegra"} />
        {c.ventaja === "corona" ? 2 : 1}
        <Glifo de="moneda" />
        {c.valor}
        {tablero.casillas[territorio]?.castillo && <Glifo de="castillo" etiqueta="Castillo" />}
      </span>
      {c.ventaja ? (
        <span className="rn-ficha-fila">
          <Glifo de={DIBUJO_VENTAJA[c.ventaja] ?? "moneda"} color="#33507a" />
          <small>{VENTAJA[c.ventaja]}</small>
        </span>
      ) : (
        <small>Corona negra: no da ventaja</small>
      )}
    </aside>
  );
}
