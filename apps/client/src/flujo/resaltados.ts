// Resaltados del mapa para cada paso (SPEC-UX-001 §5): qué territorios se pueden tocar, cuáles
// son destino y cuáles se atenúan. En los pasos sin interacción con el mapa el resultado es
// vacío (nada resaltado ni atenuado).
import type { TerritoryId } from "@territorios/shared";
import type { Vista } from "../sesion/tipos";
import {
  accionesDe,
  destinosAtaque,
  destinosMover,
  objetivosColocar,
  objetivosNeutrales,
  origenesAtaque,
  origenesMover,
} from "./paso";
import type { Paso, Resaltado } from "./tipos";

/**
 * Estado de resaltado de cada territorio del mapa. El territorio de origen elegido cuenta como
 * «elegible» (el contorno blanco de la selección lo dibuja el mapa).
 */
export function resaltados(paso: Paso, vista: Vista): Record<TerritoryId, Resaltado> {
  const elegibles: TerritoryId[] = [];
  const destinos: TerritoryId[] = [];

  switch (paso.tipo) {
    case "reclamar":
      elegibles.push(...accionesDe(vista, "CLAIM").map((a) => a.territory));
      break;
    case "elegir-cuartel":
      elegibles.push(...accionesDe(vista, "CHOOSE_HQ").map((a) => a.territory));
      break;
    case "colocar-inicial":
      // Lo que toca ahora: primero los propios y, cuando ya no quedan, los neutrales (partidas de 2).
      if (paso.faltan > 0) elegibles.push(...objetivosColocar(vista));
      else if (objetivosNeutrales(vista).length > 0) elegibles.push(...objetivosNeutrales(vista));
      // Sin nada más que colocar los propios siguen encendidos (se puede retocar) hasta confirmar.
      else
        for (const [id, t] of Object.entries(vista.publico.territories))
          if (t.owner === vista.yo) elegibles.push(id);
      break;
    case "refuerzo":
      elegibles.push(...objetivosColocar(vista));
      break;
    case "ataque-menu":
    case "ataque-origen":
      elegibles.push(...origenesAtaque(vista));
      break;
    case "ataque-destino":
      elegibles.push(paso.origen);
      destinos.push(...destinosAtaque(vista, paso.origen));
      break;
    case "ataque-opciones":
      elegibles.push(paso.origen);
      destinos.push(paso.destino);
      break;
    case "conquista": {
      const c = vista.publico.pendingConquestMove;
      if (c) {
        elegibles.push(c.from);
        destinos.push(c.to);
      }
      break;
    }
    case "mover-origen":
      elegibles.push(...origenesMover(vista));
      break;
    case "mover-destino":
      elegibles.push(paso.origen);
      destinos.push(...destinosMover(vista, paso.origen));
      break;
    case "mover-cantidad":
      elegibles.push(paso.origen);
      destinos.push(paso.destino);
      break;
    default:
      return {};
  }

  const resultado: Record<TerritoryId, Resaltado> = {};
  for (const t of Object.keys(vista.publico.territories)) resultado[t] = "atenuado";
  for (const t of elegibles) resultado[t] = "elegible";
  for (const t of destinos) resultado[t] = "destino";
  return resultado;
}
