// Cuentas de la pantalla final a partir de la crónica pública. Funciones puras.
import type { GameEvent, PlayerId } from "@territorios/shared";
import { cuadrosDe, estadisticasDe } from "../../sesion/comun/cronica";

/** Territorios de cada jugador al empezar cada turno y al final. */
export interface Punto {
  turno: number;
  territorios: Record<PlayerId, number>;
}

export function evolucion(eventos: readonly GameEvent[], ids: readonly PlayerId[]): Punto[] {
  const cuadros = cuadrosDe(eventos);
  const puntos: Punto[] = [];
  cuadros.forEach((c, i) => {
    const ultimo = i === cuadros.length - 1;
    if (c.evento.type !== "TURN_STARTED" && !ultimo) return;
    const territorios = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const t of Object.values(c.tablero)) {
      if (t.owner in territorios) territorios[t.owner]!++;
    }
    puntos.push({ turno: c.turno, territorios });
  });
  return puntos;
}

export interface Destacado {
  titulo: string;
  jugador: PlayerId;
  detalle: string;
}

/** Con menos tiradas que esto, una buena media es casualidad y no se destaca. */
const DADOS_MINIMOS = 6;
/** Subida de territorios a partir de la cual se cuenta como remontada. */
const REMONTADA_MINIMA = 3;

export function destacados(
  eventos: readonly GameEvent[],
  ids: readonly PlayerId[],
  nombre: (id: PlayerId) => string,
): Destacado[] {
  const datos = estadisticasDe(eventos, ids);
  const r: Destacado[] = [];
  const mejor = (valor: (id: PlayerId) => number) =>
    ids.reduce<PlayerId | null>((m, id) => (m === null || valor(id) > valor(m) ? id : m), null);

  const conquistador = mejor((id) => datos[id]!.conquistas);
  if (conquistador !== null && datos[conquistador]!.conquistas > 0) {
    const n = datos[conquistador]!.conquistas;
    r.push({
      titulo: "Más conquistas",
      jugador: conquistador,
      detalle: `${n} ${n === 1 ? "territorio conquistado" : "territorios conquistados"}`,
    });
  }

  const media = (id: PlayerId) =>
    datos[id]!.dados >= DADOS_MINIMOS ? datos[id]!.sumaDados / datos[id]!.dados : 0;
  const suertudo = mejor(media);
  if (suertudo !== null && media(suertudo) > 0) {
    r.push({
      titulo: "Mejor suerte",
      jugador: suertudo,
      detalle: `Media de ${media(suertudo).toFixed(1).replace(".", ",")} en los dados`,
    });
  }

  // Remontada: la mayor subida desde un mínimo hasta un momento posterior.
  const puntos = evolucion(eventos, ids);
  let remontada: { id: PlayerId; de: number; a: number } | null = null;
  for (const id of ids) {
    let minimo = Infinity;
    for (const p of puntos) {
      const n = p.territorios[id]!;
      minimo = Math.min(minimo, n);
      if (n - minimo >= REMONTADA_MINIMA && (!remontada || n - minimo > remontada.a - remontada.de))
        remontada = { id, de: minimo, a: n };
    }
  }
  if (remontada) {
    r.push({
      titulo: "Mayor remontada",
      jugador: remontada.id,
      detalle: `De ${remontada.de} a ${remontada.a} territorios`,
    });
  }

  for (const e of eventos) {
    if (e.type !== "PLAYER_ELIMINATED") continue;
    r.push({
      titulo: "Eliminación",
      jugador: e.by,
      detalle: `Dejó fuera a ${nombre(e.player)}`,
    });
  }
  return r;
}
