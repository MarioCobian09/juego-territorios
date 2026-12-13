// Continentes del mapa con su bono y sus territorios, para la interfaz (que no importa el motor).
import { getMap } from "@territorios/shared";

export interface ContinenteMapa {
  id: string;
  nombre: string;
  bono: number;
  color: string | null;
  territorios: { id: string; nombre: string }[];
}

export function continentesDelMapa(mapaId: string): ContinenteMapa[] {
  const mapa = getMap(mapaId);
  if (!mapa) return [];
  return mapa.continents.map((c) => ({
    id: c.id,
    nombre: c.name,
    bono: c.bonus,
    color: c.color ?? null,
    territorios: mapa.territories
      .filter((t) => t.continent === c.id)
      .map((t) => ({ id: t.id, nombre: t.name })),
  }));
}
