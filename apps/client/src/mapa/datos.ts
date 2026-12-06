// Acceso a los datos de mapa del paquete compartido. Es una de las dos zonas (junto con
// sesion/local) donde se permite importar valores de @territorios/shared, y solo getMap y
// neighbors: son datos, no motor de reglas.
import { getMap } from "@territorios/shared";
import type { MapDefinition } from "@territorios/shared";

/** Devuelve la definición del mapa o lanza un error si el id no existe. */
export function cargarMapa(id: string): MapDefinition {
  const mapa = getMap(id);
  if (!mapa) throw new Error(`Mapa desconocido: ${id}`);
  return mapa;
}
