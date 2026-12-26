// Vuelve a contar lo que pasó, suceso a suceso: la pantalla enseña cada jugada (una marcha, una batalla)
// sobre el tablero tal y como estaba justo antes, aunque el estado ya haya llegado al final.
import { quitarBajas } from "./batalla";
import { cuantas, tropaVacia, UNIDADES } from "./datos";
import type { Casilla, EstadoReinos, SucesoReinos, Tropa } from "./tipos";

const juntar = (a: Tropa, b: Tropa, signo = 1): Tropa => {
  const t = { ...a };
  for (const u of UNIDADES) t[u] = Math.max(0, t[u] + signo * b[u]);
  return t;
};
/** Sin dueño ni tropa; el castillo, si lo había, sigue en pie. */
const vacia = (castillo = false): Casilla => ({
  dueno: null,
  tropas: tropaVacia(),
  castillo,
  disputa: null,
});

/** El tablero `e` después de `s`. `final` es el estado al que se llega cuando ya se contó todo. */
export function avanzarReinos(e: EstadoReinos, s: SucesoReinos, final: EstadoReinos): EstadoReinos {
  const casillas = { ...e.casillas };
  const jugadores = { ...e.jugadores };
  const poner = (t: string, cambio: Partial<Casilla>) => {
    casillas[t] = { ...(casillas[t] ?? vacia()), ...cambio };
  };
  const oro = (p: string, n: number) => {
    const j = jugadores[p];
    if (j) jugadores[p] = { ...j, oro: Math.max(0, j.oro + n) };
  };
  const de = (t: string): Casilla => casillas[t] ?? vacia();
  const base = { ...e, casillas, jugadores };
  switch (s.tipo) {
    case "PUJAS":
      oro(s.primero, -(s.pujas[s.primero] ?? 0));
      return { ...base, fase: "ciudades", primero: s.primero, orden: final.orden };
    case "MANDO": {
      const n = s.pujas[s.gana] ?? 0;
      oro(s.gana, -n);
      oro(s.ejercito, n);
      return { ...base, fase: "mando", mando: { ...e.mando, [s.ejercito]: s.gana } };
    }
    case "CIUDAD":
      oro(s.jugador, s.oro);
      return { ...base, casillas: final.casillas };
    case "LISTO": {
      const j = jugadores[s.jugador];
      if (j) jugadores[s.jugador] = { ...j, listo: true };
      return base;
    }
    case "RONDA":
      for (const [p, j] of Object.entries(jugadores)) {
        jugadores[p] = { ...j, elegidas: [], listo: false };
      }
      return {
        ...base,
        fase: "cartas",
        ronda: s.ronda,
        primero: s.primero,
        siguientePrimero: s.primero,
        mando: {},
        mercenarios: final.mercenarios,
      };
    case "CARTA": {
      const j = jugadores[s.jugador];
      if (j) jugadores[s.jugador] = { ...j, elegidas: [...j.elegidas.slice(0, s.paso), s.carta] };
      return { ...base, fase: "ordenes" };
    }
    case "REY":
      return { ...base, siguientePrimero: s.jugador };
    case "EXPANSION": {
      poner(s.desde, { tropas: juntar(de(s.desde).tropas, s.tropas, -1) });
      if (s.disputa) {
        poner(s.a, { disputa: { jugador: s.jugador, desde: s.desde, tropas: { ...s.tropas } } });
      } else poner(s.a, { dueno: s.jugador, tropas: { ...s.tropas } });
      oro(s.jugador, s.oro);
      return base;
    }
    case "MANIOBRA": {
      const quedan = juntar(de(s.desde).tropas, s.tropas, -1);
      if (cuantas(quedan) === 0) casillas[s.desde] = vacia(de(s.desde).castillo);
      else poner(s.desde, { tropas: quedan });
      const d = de(s.a);
      if (d.dueno === s.jugador || !d.disputa) poner(s.a, { tropas: juntar(d.tropas, s.tropas) });
      else poner(s.a, { disputa: { ...d.disputa, tropas: juntar(d.disputa.tropas, s.tropas) } });
      return base;
    }
    case "TRIBUTO":
      for (const r of s.regalos)
        poner(r.territorio, { tropas: juntar(de(r.territorio).tropas, r.tropas) });
      oro(s.jugador, s.oro);
      return base;
    case "COMPRA": {
      for (const x of s.compras) {
        if (x.que === "castillo") poner(x.territorio, { castillo: true });
        else {
          const tropas = { ...de(x.territorio).tropas };
          tropas[x.que] += x.cantidad;
          poner(x.territorio, { tropas });
        }
      }
      oro(s.jugador, -s.gasto);
      const j = jugadores[s.jugador];
      if (s.corona && j) jugadores[s.jugador] = { ...j, cartasCorona: j.cartasCorona + 1 };
      return base;
    }
    case "FORTIFICA": {
      const tropas = { ...de(s.territorio).tropas };
      tropas.lacayo += s.cuantos;
      poner(s.territorio, { tropas });
      return base;
    }
    case "ASALTO":
      if (s.vacio) casillas[s.a] = vacia(de(s.a).castillo);
      else poner(s.a, { tropas: quitarBajas(de(s.a).tropas, s.bajas) });
      return base;
    case "BATALLA": {
      const ultima = s.tiradas.at(-1);
      if (s.ganador === null) casillas[s.territorio] = vacia(de(s.territorio).castillo);
      else if (s.ganador === s.atacante) {
        poner(s.territorio, {
          dueno: s.atacante,
          tropas: { ...(ultima?.quedaAtacante ?? s.tropasAtacante) },
          disputa: null,
        });
      } else {
        poner(s.territorio, {
          tropas: { ...(ultima?.quedaDefensor ?? s.tropasDefensor) },
          disputa: null,
        });
      }
      oro(s.atacante, s.oro);
      return base;
    }
    case "ELIMINADO":
      for (const [t, x] of Object.entries(casillas))
        if (x.dueno === s.jugador) casillas[t] = vacia(x.castillo);
      return base;
    default:
      return e;
  }
}

/** Unidades de una casilla que pelean a la vista: las del dueño y las de quien la disputa. */
export const tropasEn = (x: Casilla): number =>
  cuantas(x.tropas) + (x.disputa ? cuantas(x.disputa.tropas) : 0);
