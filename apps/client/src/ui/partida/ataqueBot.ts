// Lo que hacen los demás (bots y, en línea, los otros jugadores), en el mapa (ADR-0029): sin cámara
// ni dados, la flecha con la mira del ataque en curso, una explosión en la insignia que pierde
// ejércitos (el número baja contando) y un «+n» donde colocan. Todo se deduce del registro de
// eventos: es puro y no guarda estado.
import type { GameEvent, PlayerId, TerritoryId } from "@territorios/shared";

export interface AtaqueBot {
  /** El ataque en curso de un bot (flecha y mira), o null. */
  flecha: { desde: TerritoryId; hasta: TerritoryId } | null;
  /** La última tirada de un bot: territorios que perdieron ejércitos y una clave única. */
  estallidos: { clave: number; ids: TerritoryId[] } | null;
  /** La última colocación de otro jugador (si es el último evento): dónde y cuántos. */
  colocacion: { clave: number; id: TerritoryId; n: number } | null;
}

const ids = new WeakMap<object, number>();
let siguiente = 1;
/** Identificador estable de un evento (el mismo objeto → el mismo número). */
export function idDe(e: object): number {
  let id = ids.get(e);
  if (id === undefined) {
    id = siguiente++;
    ids.set(e, id);
  }
  return id;
}

/**
 * Recorre el registro desde el final hasta el último cambio de fase o turno: el ataque de un bot
 * que sigue en curso (sin mover aún las tropas de una conquista) y su última tirada.
 */
export function ataqueBot(
  eventos: readonly GameEvent[],
  esBot: (p: PlayerId) => boolean,
): AtaqueBot {
  let flecha: AtaqueBot["flecha"] = null;
  let estallidos: AtaqueBot["estallidos"] = null;
  const ultimo = eventos[eventos.length - 1];
  const colocacion =
    ultimo?.type === "ARMIES_PLACED" && ultimo.player !== "neutral" && esBot(ultimo.player)
      ? { clave: idDe(ultimo), id: ultimo.territory, n: ultimo.count }
      : null;
  let cerrada = false; // tras una conquista ya movida no se muestra la flecha
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i] as GameEvent;
    if (e.type === "PHASE_CHANGED" || e.type === "TURN_STARTED" || e.type === "GAME_OVER") break;
    if (e.type === "ARMIES_MOVED") {
      cerrada = true;
      continue;
    }
    if (e.type === "BATTLE_RESOLVED") {
      if (!esBot(e.attacker)) break;
      if (estallidos === null) {
        const perdieron: TerritoryId[] = [];
        if (e.attackerLosses > 0) perdieron.push(e.from);
        if (e.defenderLosses > 0) perdieron.push(e.to);
        estallidos = { clave: idDe(e), ids: perdieron };
      }
      if (flecha === null && !cerrada) flecha = { desde: e.from, hasta: e.to };
      break;
    }
  }
  return { flecha, estallidos, colocacion };
}
