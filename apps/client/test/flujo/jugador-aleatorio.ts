// «Jugador de interfaz» aleatorio para las pruebas de propiedades (SPEC-ARQ-005 CA-2): mira el
// paso actual y elige un evento de la interfaz con selecciones y cantidades al azar dentro de
// lo permitido. De vez en cuando emite basura (ids inventados, cantidades fuera de rango, eventos
// que no tocan al paso) para comprobar que el reductor nunca envía una jugada inválida.
import { createRng } from "@territorios/shared";
import type { Rng, TerritoryId } from "@territorios/shared";
import { accionesDe, limitesCantidad, pasoActual } from "../../src/flujo/paso";
import { resaltados } from "../../src/flujo/resaltados";
import type { EstadoUI, EventoUI, Paso } from "../../src/flujo/tipos";
import type { Vista } from "../../src/sesion/tipos";

export function crearAzar(semilla: number): Rng {
  return createRng(semilla);
}

function uno<T>(azar: Rng, xs: readonly T[]): T | undefined {
  return xs.length === 0 ? undefined : xs[azar.int(xs.length)];
}

function ponderado<T>(azar: Rng, opciones: [number, T][]): T {
  const total = opciones.reduce((s, [peso]) => s + peso, 0);
  let x = azar.int(total);
  for (const [peso, valor] of opciones) {
    if (x < peso) return valor;
    x -= peso;
  }
  return (opciones[0] as [number, T])[1];
}

/** Territorios que el mapa resalta para el paso, como los vería el jugador. */
function resaltadosDe(paso: Paso, vista: Vista, como: "elegible" | "destino"): TerritoryId[] {
  return Object.entries(resaltados(paso, vista))
    .filter(([, r]) => r === como)
    .map(([t]) => t);
}

/** Un evento cualquiera, con argumentos al azar (válidos o no). */
function basura(azar: Rng, vista: Vista): EventoUI {
  const ids = [...Object.keys(vista.publico.territories), "no-existe"];
  const id = uno(azar, ids) as TerritoryId;
  const n = azar.int(12) - 3;
  const todos: EventoUI[] = [
    { tipo: "tocarTerritorio", id },
    { tipo: "tocarTerritorio", id: null },
    { tipo: "sumar", id },
    { tipo: "restar", id },
    { tipo: "todosAqui", id },
    { tipo: "deshacer" },
    { tipo: "sugerir" },
    { tipo: "confirmar" },
    { tipo: "empezarTurno" },
    { tipo: "elegirAtacar" },
    { tipo: "elegirMoverTropas" },
    { tipo: "terminarTurno" },
    { tipo: "elegirDados", dados: (azar.int(4) + 1) as 1 | 2 | 3 },
    { tipo: "tirarUnaVez" },
    { tipo: "hastaGanar" },
    { tipo: "hastaQuedarme", n },
    { tipo: "cancelar" },
    { tipo: "elegirCantidad", n },
    { tipo: "moverMinimo" },
    { tipo: "moverMitad" },
    { tipo: "moverTodosMenosUno" },
    { tipo: "confirmarMover" },
    { tipo: "ahoraNo" },
    { tipo: "abrirCanje" },
    { tipo: "defender", dados: (azar.int(3) + 1) as 1 | 2 },
    { tipo: "canjear", cartas: ["x", "y", "z"] },
  ];
  return uno(azar, todos) as EventoUI;
}

/** Elige el próximo evento de un jugador de interfaz aleatorio. Devuelve null si no hay nada que hacer. */
export function elegirEvento(vista: Vista, ui: EstadoUI, azar: Rng): EventoUI | null {
  const paso = pasoActual(vista, ui);
  if (paso.tipo === "espera" || paso.tipo === "fin") return null;
  if (azar.int(100) < 8) return basura(azar, vista);

  const tocarUno = (como: "elegible" | "destino"): EventoUI => {
    const t = uno(azar, resaltadosDe(paso, vista, como));
    return t === undefined ? { tipo: "cancelar" } : { tipo: "tocarTerritorio", id: t };
  };

  switch (paso.tipo) {
    case "reclamar":
    case "elegir-cuartel":
      return ui.seleccion !== null && azar.int(10) < 7
        ? { tipo: "confirmar" }
        : tocarUno("elegible");

    case "colocar-inicial": {
      if (paso.neutrales > 0) {
        const t = uno(azar, accionesDe(vista, "PLACE_NEUTRAL"))?.territory;
        if (t !== undefined && (paso.faltan <= 0 || azar.int(10) < 5)) {
          return ponderado<EventoUI>(azar, [
            [5, { tipo: "sumar", id: t }],
            [3, { tipo: "todosAqui", id: t }],
            [2, { tipo: "tocarTerritorio", id: t }],
            [1, { tipo: "restar", id: t }],
            [1, { tipo: "deshacer" }],
          ]);
        }
      }
      if (paso.faltan <= 0) {
        return azar.int(10) < 8 ? { tipo: "confirmar" } : { tipo: "deshacer" };
      }
      const id = uno(azar, accionesDe(vista, "PLACE"))?.territory;
      if (id === undefined) return { tipo: "cancelar" };
      return ponderado<EventoUI>(azar, [
        [5, { tipo: "sumar", id }],
        [3, { tipo: "todosAqui", id }],
        [2, { tipo: "tocarTerritorio", id }],
        [1, { tipo: "restar", id }],
        [1, { tipo: "deshacer" }],
        [1, { tipo: "cancelar" }],
      ]);
    }

    case "inicio-turno":
      return { tipo: "empezarTurno" };

    case "canje": {
      const grupos = accionesDe(vista, "TRADE_CARDS");
      if (!paso.obligatorio && azar.int(10) < 4) return { tipo: "ahoraNo" };
      const g = uno(azar, grupos);
      if (!g) return { tipo: "ahoraNo" };
      const candidatos = vista.mano
        .filter((c) => g.cardIds.includes(c.id) && c.territory !== null)
        .map((c) => c.territory as TerritoryId);
      // A veces un bono inválido (territorio ajeno o fuera de las cartas).
      const bono = ponderado<TerritoryId | undefined>(azar, [
        [3, uno(azar, candidatos)],
        [1, undefined],
        [1, uno(azar, Object.keys(vista.publico.territories))],
      ]);
      return bono === undefined
        ? { tipo: "canjear", cartas: g.cardIds }
        : { tipo: "canjear", cartas: g.cardIds, territorioBono: bono };
    }

    case "refuerzo": {
      const id = uno(azar, accionesDe(vista, "PLACE"))?.territory;
      if (paso.faltan <= 0 || id === undefined) {
        return ponderado<EventoUI>(azar, [
          [8, { tipo: "confirmar" }],
          [1, id === undefined ? { tipo: "cancelar" } : { tipo: "restar", id }],
          [1, { tipo: "deshacer" }],
        ]);
      }
      return ponderado<EventoUI>(azar, [
        [5, { tipo: "sumar", id }],
        [3, { tipo: "todosAqui", id }],
        [1, { tipo: "sugerir" }],
        [2, { tipo: "tocarTerritorio", id }],
        [1, { tipo: "restar", id }],
        [1, { tipo: "deshacer" }],
        [1, { tipo: "cancelar" }],
        [1, { tipo: "tocarTerritorio", id: null }],
      ]);
    }

    case "ataque-menu":
      return ponderado<EventoUI>(azar, [
        [paso.puedeAtacar ? 12 : 0, { tipo: "elegirAtacar" }],
        [paso.puedeMover ? 3 : 0, { tipo: "elegirMoverTropas" }],
        [3, { tipo: "terminarTurno" }],
      ]);
    case "ataque-origen":
    case "mover-origen":
      return azar.int(10) < 9 ? tocarUno("elegible") : { tipo: "cancelar" };
    case "ataque-destino":
    case "mover-destino":
      return ponderado<EventoUI>(azar, [
        [8, tocarUno("destino")],
        [1, { tipo: "cancelar" }],
        [1, { tipo: "tocarTerritorio", id: null }],
      ]);

    case "ataque-opciones": {
      const origen = vista.publico.territories[paso.origen]?.armies ?? 2;
      return ponderado<EventoUI>(azar, [
        [2, { tipo: "elegirDados", dados: (azar.int(3) + 1) as 1 | 2 | 3 }],
        [6, { tipo: "tirarUnaVez" }],
        [4, { tipo: "hastaGanar" }],
        [3, { tipo: "hastaQuedarme", n: azar.int(origen + 2) }],
        [1, { tipo: "elegirCantidad", n: azar.int(origen + 2) }],
        [1, { tipo: "cancelar" }],
        [1, tocarUno("destino")],
      ]);
    }

    case "defensa":
      return {
        tipo: "defender",
        dados: (uno(azar, accionesDe(vista, "DEFEND")) ?? { dice: 1 }).dice,
      };

    case "conquista":
    case "mover-cantidad": {
      const lim = limitesCantidad(paso, vista) as { min: number; max: number };
      return ponderado<EventoUI>(azar, [
        [2, { tipo: "moverMinimo" }],
        [2, { tipo: "moverMitad" }],
        [2, { tipo: "moverTodosMenosUno" }],
        [2, { tipo: "elegirCantidad", n: lim.min + azar.int(lim.max - lim.min + 1) }],
        [paso.tipo === "mover-cantidad" ? 1 : 0, { tipo: "cancelar" }],
        [6, { tipo: "confirmarMover" }],
      ]);
    }

    case "mover-pregunta":
      return ponderado<EventoUI>(azar, [
        [paso.puedeMover ? 3 : 0, { tipo: "elegirMoverTropas" }],
        [2, { tipo: "terminarTurno" }],
      ]);
  }
}
