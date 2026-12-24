// Las dinámicas de mapa, vistas en el mapa (ADR-0046): qué acaba de pasar (bomba recibida, misil,
// blindaje) y si un ataque sale del puerto por mar. Se deduce del registro y del estado: es puro.
import type { GameEvent, TerritoryId } from "@territorios/shared";
import type { DinamicaMapa } from "../../mapa/tipos";
import { vecinosDe } from "../../sesion/comun/vecinos";
import type { Vista } from "../../sesion/tipos";

/** Lo último que pasó en este turno con las dinámicas, para verlo en el mapa (null: nada). */
export function ultimaDinamica(eventos: readonly GameEvent[], vista: Vista): DinamicaMapa | null {
  const { dynamics, territories, config, turn } = vista.publico;
  if (!dynamics) return null;
  for (let i = eventos.length - 1; i >= 0; i--) {
    const e = eventos[i] as GameEvent;
    if (e.type === "TURN_STARTED") return null;
    // Por lo que dice y no por el objeto: al reconectar llegan otra vez y no debe repetirse.
    const clave = `${turn}|${JSON.stringify(e)}`;
    if (e.type === "BOMB_GRANTED")
      return { clave, tipo: "bomba-lista", territorio: dynamics.arsenal };
    if (e.type === "SHIELD_RAISED") return { clave, tipo: "escudo", territorio: e.territory };
    if (e.type === "BOMB_DROPPED") {
      // Sale del arsenal; si quien la tira ya no lo tiene, de una tierra suya junto al objetivo.
      const suyo = (t: TerritoryId) => territories[t]?.owner === e.player;
      const desde = suyo(dynamics.arsenal)
        ? dynamics.arsenal
        : vecinosDe(config.mapId, e.territory).find(suyo);
      return {
        clave,
        tipo: "bomba",
        territorio: e.territory,
        desde,
        quitados: e.removed,
      };
    }
  }
  return null;
}

/** ¿Un ataque de `desde` a `hasta` solo es posible por el puerto? Entonces va en barco. */
export function vaPorMar(vista: Vista, desde: TerritoryId, hasta: TerritoryId): boolean {
  const { dynamics, config } = vista.publico;
  return dynamics?.port === desde && !vecinosDe(config.mapId, desde).includes(hasta);
}
