// Textos de la pantalla de partida: línea de estado, cartas y misión, siempre en español.
import type { Card, Mission } from "@territorios/shared";
import type { Paso } from "../../flujo/tipos";
import { cargarMapa } from "../../mapa/datos";
import type { Vista } from "../../sesion/tipos";

/** Nombres de territorios y continentes del mapa en juego (para no mostrar nunca un id). */
export interface Nombres {
  territorio(id: string): string;
  continente(id: string): string;
}

export function crearNombres(mapaId: string): Nombres & { continenteDe(id: string): string } {
  const mapa = cargarMapa(mapaId);
  const territorios = new Map(mapa.territories.map((t) => [t.id, t]));
  const continentes = new Map(mapa.continents.map((c) => [c.id, c.name]));
  return {
    territorio: (id) => territorios.get(id)?.name ?? id,
    continente: (id) => continentes.get(id) ?? id,
    continenteDe: (id) => territorios.get(id)?.continent ?? "",
  };
}

export const plural = (n: number, uno: string, varios: string): string =>
  `${n} ${n === 1 ? uno : varios}`;

/** «te quedan 4 ejércitos por colocar» (SPEC-UX-001 §3). */
export const quedanPorColocar = (n: number): string =>
  n === 1 ? "te queda 1 ejército por colocar" : `te quedan ${n} ejércitos por colocar`;

/** Línea de estado dinámica de la barra de fase. */
export function lineaEstado(paso: Paso, vista: Vista, esperaA: string | null): string {
  switch (paso.tipo) {
    case "reclamar":
      return "elige un territorio libre para reclamarlo";
    case "elegir-cuartel":
      return "elige en secreto tu cuartel general";
    case "colocar-inicial": {
      if (paso.faltan > 0) return quedanPorColocar(paso.faltan);
      if (paso.neutrales > 0)
        return `quedan ${plural(paso.neutrales, "ejército neutral", "ejércitos neutrales")} por colocar`;
      return "todo colocado: confirma tu reparto";
    }
    case "inicio-turno":
      return `recibes ${plural(paso.refuerzos.total, "ejército", "ejércitos")} de refuerzo`;
    case "canje":
      return paso.obligatorio
        ? "debes canjear cartas antes de seguir"
        : "puedes canjear cartas por ejércitos";
    case "refuerzo":
      return paso.faltan > 0
        ? quedanPorColocar(paso.faltan)
        : "todo colocado: confirma tu refuerzo";
    case "ataque-menu":
      return paso.puedeAtacar ? "elige qué quieres hacer" : "no hay ataques posibles";
    case "ataque-origen":
      return "toca un territorio desde el que atacar";
    case "ataque-destino":
      return "toca el territorio que quieres atacar";
    case "ataque-opciones":
      return "elige cómo atacar";
    case "defensa":
      return "te atacan: elige tus dados";
    case "conquista":
      return "has conquistado: decide cuántos ejércitos mueves";
    case "mover-pregunta":
      return paso.puedeMover ? "¿quieres mover tropas?" : "no hay movimientos posibles";
    case "mover-origen":
      return "toca el territorio del que salen las tropas";
    case "mover-destino":
      return "toca el territorio al que van";
    case "mover-cantidad":
      return "elige cuántas tropas mover";
    case "espera":
      return esperaA ? `esperando a ${esperaA}` : "esperando a los demás jugadores";
    case "fin":
      return vista.publico.status === "GAME_OVER" ? "la partida ha terminado" : "";
  }
}

const SIMBOLO: Record<Card["symbol"], string> = {
  infantry: "Infantería",
  cavalry: "Caballería",
  artillery: "Artillería",
  wild: "Comodín",
};

/** «Infantería · Norte 1» (los comodines no tienen territorio). */
export function nombreCarta(c: Card, nombres: Nombres): string {
  const s = SIMBOLO[c.symbol];
  return c.territory === null ? s : `${s} · ${nombres.territorio(c.territory)}`;
}

/** Texto de la misión secreta del jugador. */
export function describirMision(m: Mission, vista: Vista, nombres: Nombres): string {
  switch (m.type) {
    case "conquer-continents": {
      const lista = m.continents.map((c) => nombres.continente(c));
      const unidos =
        lista.length > 1
          ? `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`
          : (lista[0] ?? "");
      const extra =
        m.plusAny && m.plusAny > 0
          ? ` y ${m.plusAny === 1 ? "un continente más" : `${m.plusAny} continentes más`} a tu elección`
          : "";
      return `Conquista ${unidos}${extra}.`;
    }
    case "occupy-territories":
      return `Ocupa ${m.count} territorios.`;
    case "occupy-fortified":
      return `Ocupa ${m.count} territorios con al menos ${m.minArmies} ejércitos en cada uno.`;
    case "eliminate-player":
      return `Elimina a ${vista.publico.players[m.target]?.name ?? "tu objetivo"}.`;
  }
}
