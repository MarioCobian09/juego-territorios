// Validador de mapas: reglas 1–7 de SPEC-MAP-001 §4.
import type { MapDefinition } from "./definicion";

/**
 * Devuelve la lista de errores del mapa (vacía si es válido). La regla 1
 * (territorios ↔ `<path>` del SVG) solo se comprueba si se pasa `svgIds`.
 */
export function validateMap(def: MapDefinition, svgIds?: string[]): string[] {
  const errores: string[] = [];
  const ids = new Set<string>();

  // Regla 1: IDs de territorio únicos y presentes en el SVG (y viceversa).
  for (const t of def.territories) {
    if (ids.has(t.id)) errores.push(`El territorio "${t.id}" está repetido.`);
    ids.add(t.id);
  }
  if (svgIds) {
    const enSvg = new Set(svgIds);
    for (const id of ids) {
      if (!enSvg.has(id)) errores.push(`El territorio "${id}" no tiene <path> en el SVG.`);
    }
    for (const id of enSvg) {
      if (!ids.has(id)) errores.push(`El <path> "${id}" del SVG no es un territorio del mapa.`);
    }
  }

  // Regla 2: sin adyacencias a sí mismo ni pares duplicados (y sin territorios inexistentes).
  const vecinos = new Map<string, Set<string>>();
  for (const id of ids) vecinos.set(id, new Set());
  const pares = new Set<string>();
  for (const [a, b] of def.adjacency) {
    let valido = true;
    for (const extremo of [a, b]) {
      if (!ids.has(extremo)) {
        errores.push(`La adyacencia ${a}–${b} nombra el territorio inexistente "${extremo}".`);
        valido = false;
      }
    }
    if (a === b) {
      errores.push(`El territorio "${a}" es adyacente a sí mismo.`);
      continue;
    }
    const clave = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (pares.has(clave)) errores.push(`La adyacencia ${a}–${b} está duplicada.`);
    pares.add(clave);
    if (valido) {
      vecinos.get(a)?.add(b);
      vecinos.get(b)?.add(a);
    }
  }

  // Regla 3: grafo conexo.
  const primero = def.territories[0];
  if (primero) {
    const visitados = new Set<string>([primero.id]);
    const pendientes = [primero.id];
    for (let actual = pendientes.pop(); actual !== undefined; actual = pendientes.pop()) {
      for (const v of vecinos.get(actual) ?? []) {
        if (!visitados.has(v)) {
          visitados.add(v);
          pendientes.push(v);
        }
      }
    }
    const sueltos = [...ids].filter((id) => !visitados.has(id));
    if (sueltos.length > 0) {
      errores.push(
        `El mapa no es conexo: no se llega desde "${primero.id}" a ${sueltos.map((id) => `"${id}"`).join(", ")}.`,
      );
    }
  }

  // Regla 4: cada territorio en un continente existente; sin continentes vacíos.
  const continentes = new Set(def.continents.map((c) => c.id));
  for (const t of def.territories) {
    if (!continentes.has(t.continent)) {
      errores.push(`El territorio "${t.id}" pertenece al continente inexistente "${t.continent}".`);
    }
  }
  for (const c of def.continents) {
    if (!def.territories.some((t) => t.continent === c.id)) {
      errores.push(`El continente "${c.id}" no tiene territorios.`);
    }
  }

  // Regla 5: bono positivo.
  for (const c of def.continents) {
    if (!(c.bonus > 0))
      errores.push(`El continente "${c.id}" tiene bono ${c.bonus}; debe ser mayor que 0.`);
  }

  // Regla 6: suficientes territorios para el reparto inicial.
  const minimo = def.players.max * 3;
  if (def.territories.length < minimo) {
    errores.push(
      `El mapa "${def.id}" tiene ${def.territories.length} territorios; necesita al menos ${minimo} (players.max × 3).`,
    );
  }

  // Regla 7: misiones con continentes existentes y count alcanzable.
  const total = def.territories.length;
  for (const m of def.missions) {
    if (m.type === "conquer-continents") {
      for (const c of m.continents) {
        if (!continentes.has(c))
          errores.push(`La misión "${m.id}" nombra el continente inexistente "${c}".`);
      }
    } else if (m.count > total) {
      errores.push(`La misión "${m.id}" pide ${m.count} territorios; el mapa solo tiene ${total}.`);
    }
  }
  if (def.defaultOccupyMission.count > total) {
    errores.push(
      `La misión de reemplazo pide ${def.defaultOccupyMission.count} territorios; el mapa solo tiene ${total}.`,
    );
  }

  return errores;
}
