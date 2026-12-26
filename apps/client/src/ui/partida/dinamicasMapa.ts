// Los lugares especiales, vistos en el mapa (ADR-0046, ADR-0049): qué acaba de pasar (misiles, fábricas,
// escudos, tropas que se mueven) y si un ataque sale del puerto por mar. Se deduce del registro: es puro.
import type { GameEvent, PlaceType, PlayerId, TerritoryId } from "@territorios/shared";
import type { Lugar } from "../../mapa/base3d";
import type { DinamicaMapa } from "../../mapa/tipos";
import { ESPERA_TRASLADO_MS } from "../../sesion/comun/presentacion";
import { vecinosDe } from "../../sesion/comun/vecinos";
import type { Vista } from "../../sesion/tipos";

/** Cómo se llama aquí cada lugar del motor. */
export const LUGAR: Record<PlaceType, Lugar> = {
  arsenal: "arsenal",
  port: "puerto",
  fortress: "fortaleza",
  factory: "fabrica",
  airport: "aeropuerto",
  radar: "radar",
};

/** El lugar especial que hay en un territorio, si hay alguno. */
export function lugarEn(vista: Vista, id: TerritoryId): Lugar | null {
  const tipo = vista.publico.dynamics?.places[id];
  return tipo ? LUGAR[tipo] : null;
}

/** Lo que traen los arsenales y las fábricas de quien acaba de empezar turno, contando desde `ultimo`. */
function alEmpezar(eventos: readonly GameEvent[], ultimo: number, turno: number): DinamicaMapa {
  let misiles: readonly TerritoryId[] = [];
  let fabricas: readonly TerritoryId[] = [];
  let cuantos = 0;
  for (let i = ultimo; i >= 0; i--) {
    const e = eventos[i] as GameEvent;
    if (e.type === "TURN_STARTED") break;
    if (e.type === "BOMB_GRANTED") misiles = e.territories;
    if (e.type === "TROOPS_PRODUCED") {
      fabricas = e.territories;
      cuantos = e.count;
    }
  }
  const clave = `${turno}|${JSON.stringify([misiles, fabricas])}`;
  return { clave, tipo: "turno", misiles, fabricas, cuantos };
}

/** Lo último que pasó en este turno con los lugares, para verlo en el mapa (null: nada). */
export function ultimaDinamica(eventos: readonly GameEvent[], vista: Vista): DinamicaMapa | null {
  const { dynamics, turn } = vista.publico;
  if (!dynamics) return null;
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i] as GameEvent;
    if (e.type === "TURN_STARTED") return null;
    if (e.type === "BOMB_GRANTED" || e.type === "TROOPS_PRODUCED")
      return alEmpezar(eventos, i, turn);
    // Por lo que dice y no por el objeto: al reconectar llegan otra vez y no debe repetirse.
    const clave = `${turn}|${JSON.stringify(e)}`;
    if (e.type === "SHIELD_RAISED") return { clave, tipo: "escudo", territorio: e.territory };
    if (e.type === "BOMB_DROPPED")
      return { clave, tipo: "bomba", territorio: e.territory, desde: e.from, quitados: e.removed };
  }
  return null;
}

/** El camino más corto de `desde` a `hasta` por territorios de `dueno`, o null si no lo hay. */
function caminoPropio(
  vista: Vista,
  dueno: PlayerId,
  desde: TerritoryId,
  hasta: TerritoryId,
): TerritoryId[] | null {
  const { config, territories } = vista.publico;
  const vino = new Map<TerritoryId, TerritoryId | null>([[desde, null]]);
  const cola = [desde];
  for (let id = cola.shift(); id !== undefined; id = cola.shift()) {
    if (id === hasta) {
      const camino = [id];
      for (let a = vino.get(id); a; a = vino.get(a)) camino.unshift(a);
      return camino;
    }
    for (const v of vecinosDe(config.mapId, id)) {
      if (vino.has(v) || territories[v]?.owner !== dueno) continue;
      vino.set(v, id);
      cola.push(v);
    }
  }
  return null;
}

/**
 * Las tropas que movió quien acaba de terminar su turno (mover lo termina): se ven antes de anunciar al
 * siguiente. Las de quien mira, solo si van en avión: por tierra ya vio el reparto al elegirlo.
 */
export function ultimoTraslado(eventos: readonly GameEvent[], vista: Vista): DinamicaMapa | null {
  let turno: number | null = null;
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i] as GameEvent;
    if (e.type === "TURN_STARTED") {
      if (turno !== null) return null;
      turno = e.turn;
    }
    if (e.type !== "ARMIES_MOVED" || e.reason !== "fortify" || turno === null) continue;
    const dueno = vista.publico.territories[e.from]?.owner;
    if (!dueno || (dueno === vista.yo && !e.air)) return null;
    return {
      clave: `${turno}|${JSON.stringify(e)}`,
      tipo: "traslado",
      desde: e.from,
      hasta: e.to,
      cuantos: e.count,
      ms: ESPERA_TRASLADO_MS,
      por: e.air ? null : caminoPropio(vista, dueno, e.from, e.to),
    };
  }
  return null;
}

/** ¿Un ataque de `desde` a `hasta` solo es posible por el puerto? Entonces va en barco. */
export function vaPorMar(vista: Vista, desde: TerritoryId, hasta: TerritoryId): boolean {
  return (
    lugarEn(vista, desde) === "puerto" &&
    !vecinosDe(vista.publico.config.mapId, desde).includes(hasta)
  );
}
