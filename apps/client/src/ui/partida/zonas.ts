// Vista de zonas: el mapa pintado por zona (continente o región) en vez de por dueño, para ver qué
// territorios hacen falta para cada bono. La insignia de cada territorio conserva el color de su dueño.
import type { EstadoMapa } from "../../mapa/tipos";
import type { ContinenteMapa } from "../../sesion/comun/continentes";
import type { Vista } from "../../sesion/tipos";

/** Por si un mapa no trae color de zona. */
const RESERVA = ["#c9674b", "#4f9a63", "#5b84c4", "#d8a63a", "#a06ab4", "#3fa7a3", "#b5563c"];

export const colorDeZona = (zonas: readonly ContinenteMapa[], i: number): string =>
  zonas[i]?.color ?? RESERVA[i % RESERVA.length]!;

export function estadoPorZonas(
  estado: EstadoMapa,
  zonas: readonly ContinenteMapa[],
  elegida: string | null,
): EstadoMapa {
  const r: EstadoMapa = {};
  zonas.forEach((z, i) => {
    for (const t of z.territorios) {
      const e = estado[t.id];
      if (!e) continue;
      const resaltado = elegida === null ? undefined : z.id === elegida ? "destino" : "atenuado";
      const nuevo = { ...e, relleno: colorDeZona(zonas, i) };
      delete nuevo.resaltado;
      r[t.id] = resaltado ? { ...nuevo, resaltado } : nuevo;
    }
  });
  return r;
}

/** Lo que le falta a quien mira para completar la zona, agrupado por quién lo tiene. */
export function loQueFalta(
  zona: ContinenteMapa,
  vista: Vista,
): { mios: number; faltan: { nombre: string; dueno: string }[] } {
  const faltan: { nombre: string; dueno: string }[] = [];
  let mios = 0;
  for (const t of zona.territorios) {
    const d = vista.publico.territories[t.id]?.owner;
    if (d === vista.yo) mios++;
    else
      faltan.push({
        nombre: t.nombre,
        dueno: d ? (vista.publico.players[d]?.name ?? "neutral") : "libre",
      });
  }
  return { mios, faltan };
}
