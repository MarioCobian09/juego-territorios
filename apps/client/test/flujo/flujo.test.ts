import { describe, expect, it } from "vitest";
import type { Action } from "@territorios/shared";
import {
  alinear,
  cantidadActual,
  dadosActuales,
  etapaDePaso,
  pasoActual,
} from "../../src/flujo/paso";
import { reducirUI } from "../../src/flujo/reductor";
import { resaltados } from "../../src/flujo/resaltados";
import { crearEstadoUI } from "../../src/flujo/tipos";
import type { EstadoUI, EventoUI, Paso } from "../../src/flujo/tipos";
import type { Vista } from "../../src/sesion/tipos";
import { ataques, congelar, crearVista } from "./vistas";

/** Aplica eventos en cadena sobre la misma Vista y devuelve el EstadoUI y todo lo enviado. */
function correr(vista: Vista, eventos: EventoUI[], inicial?: EstadoUI) {
  let ui = inicial ?? crearEstadoUI();
  const enviadas: Action[][] = [];
  for (const e of eventos) {
    const r = reducirUI(ui, e, vista);
    ui = r.ui;
    enviadas.push(r.enviar);
  }
  return { ui, enviadas, paso: pasoActual(vista, ui) };
}

const tocar = (id: string | null): EventoUI => ({ tipo: "tocarTerritorio", id });
const sumar = (id: string): EventoUI => ({ tipo: "sumar", id });

type Dueno = "p1" | "p2" | "neutral" | null;

// Mapa de ataque: A (propio, 5) toca B (enemigo, 2) y C (enemigo, 3); D (propio, 1); E enemigo lejano.
const TERR_ATAQUE: Record<string, [Dueno, number]> = {
  A: ["p1", 5],
  B: ["p2", 2],
  C: ["p2", 3],
  D: ["p1", 1],
  E: ["p2", 1],
};

function vistaAtaque(): Vista {
  return crearVista({
    phase: "ATTACK",
    territorios: TERR_ATAQUE,
    acciones: [
      ...ataques("A", "B", 5),
      ...ataques("A", "C", 5),
      { type: "FORTIFY", from: "A", to: "D", count: 1 },
      { type: "FORTIFY", from: "A", to: "D", count: 4 },
      { type: "END_PHASE" },
    ],
    ayudas: { dados: () => 3 },
  });
}

describe("SPEC-UX-001 §4.5 ataque", () => {
  it("SPEC-UX-001 CA-1: al seleccionar un origen se resaltan solo los destinos válidos", () => {
    const v = vistaAtaque();
    const a = correr(v, [{ tipo: "elegirAtacar" }]);
    expect(a.paso).toEqual({ tipo: "ataque-origen" });
    const r0 = resaltados(a.paso, v);
    expect(Object.keys(r0).filter((t) => r0[t] === "elegible")).toEqual(["A"]);
    expect(Object.keys(r0).filter((t) => r0[t] === "destino")).toEqual([]);
    expect(r0["D"]).toBe("atenuado"); // propio pero sin ataque posible

    const b = correr(v, [tocar("A")], a.ui);
    expect(b.paso).toEqual({ tipo: "ataque-destino", origen: "A" });
    const r1 = resaltados(b.paso, v);
    expect(Object.keys(r1).filter((t) => r1[t] === "destino")).toEqual(["B", "C"]);
    expect(r1["E"]).toBe("atenuado"); // enemigo pero no vecino
    expect(r1["D"]).toBe("atenuado");

    // Tocar algo que no es destino no cambia nada.
    expect(correr(v, [tocar("E"), tocar("D")], b.ui).paso).toEqual(b.paso);
  });

  it("tocar el objetivo abre las opciones con los dados sugeridos y la probabilidad disponible", () => {
    const v = vistaAtaque();
    const { paso, ui } = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]);
    expect(paso).toEqual({ tipo: "ataque-opciones", origen: "A", destino: "B" });
    expect(dadosActuales(paso, ui, v)).toBe(3);
    expect(v.ayudas.probabilidad("A", "B")).toBe(0.5);
  });

  it("tirar una vez envía ATTACK con los dados elegidos; sin elegir, los sugeridos", () => {
    const v = vistaAtaque();
    const base = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]).ui;
    expect(correr(v, [{ tipo: "tirarUnaVez" }], base).enviadas[0]).toEqual([
      { type: "ATTACK", from: "A", to: "B", dice: 3 },
    ]);
    const dos = correr(v, [{ tipo: "elegirDados", dados: 2 }, { tipo: "tirarUnaVez" }], base);
    expect(dos.enviadas[1]).toEqual([{ type: "ATTACK", from: "A", to: "B", dice: 2 }]);
  });

  it("los dados se acotan a lo que permite el origen", () => {
    const v = crearVista({
      phase: "ATTACK",
      territorios: { ...TERR_ATAQUE, A: ["p1", 2] },
      acciones: [...ataques("A", "B", 2), { type: "END_PHASE" }],
      ayudas: { dados: () => 3 }, // sugerencia fuera de rango: se acota
    });
    const base = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]).ui;
    expect(correr(v, [{ tipo: "tirarUnaVez" }], base).enviadas[0]).toEqual([
      { type: "ATTACK", from: "A", to: "B", dice: 1 },
    ]);
    expect(
      correr(v, [{ tipo: "elegirDados", dados: 3 }, { tipo: "tirarUnaVez" }], base).enviadas,
    ).toEqual([[], [{ type: "ATTACK", from: "A", to: "B", dice: 1 }]]);
  });

  it("hasta ganar y hasta quedarme envían AUTO_ATTACK con stopAt acotado", () => {
    const v = vistaAtaque();
    const base = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]).ui;
    const auto = (n: number): EventoUI => ({ tipo: "hastaQuedarme", n });
    const accion = (stopAt: number): Action[] => [
      { type: "AUTO_ATTACK", from: "A", to: "B", stopAt },
    ];
    expect(correr(v, [{ tipo: "hastaGanar" }], base).enviadas[0]).toEqual(accion(1));
    expect(correr(v, [auto(3)], base).enviadas[0]).toEqual(accion(3));
    // Con n >= ejércitos del origen (5) no se envía nada: nunca se ataca por debajo de lo elegido.
    expect(correr(v, [auto(99)], base).enviadas[0]).toEqual([]);
    expect(correr(v, [auto(5)], base).enviadas[0]).toEqual([]);
    expect(correr(v, [auto(4)], base).enviadas[0]).toEqual(accion(4));
    expect(correr(v, [auto(0)], base).enviadas[0]).toEqual(accion(1));
  });

  it("sin auto-ataque en la configuración, hasta ganar no envía nada", () => {
    const v = crearVista({
      phase: "ATTACK",
      territorios: TERR_ATAQUE,
      acciones: [
        { type: "ATTACK", from: "A", to: "B", dice: 1 },
        { type: "ATTACK", from: "A", to: "B", dice: 2 },
        { type: "ATTACK", from: "A", to: "B", dice: 3 },
        { type: "END_PHASE" },
      ],
    });
    const base = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]).ui;
    expect(
      correr(v, [{ tipo: "hastaGanar" }, { tipo: "hastaQuedarme", n: 2 }], base).enviadas,
    ).toEqual([[], []]);
  });

  it("SPEC-UX-001 §4.5: sin ataques válidos el panel lo dice y solo ofrece mover o terminar", () => {
    const v = crearVista({
      phase: "ATTACK",
      territorios: TERR_ATAQUE,
      acciones: [{ type: "FORTIFY", from: "A", to: "D", count: 1 }, { type: "END_PHASE" }],
    });
    const r = correr(v, [{ tipo: "elegirAtacar" }]);
    expect(r.paso).toEqual({ tipo: "ataque-menu", puedeAtacar: false, puedeMover: true });
    expect(r.enviadas[0]).toEqual([]);
    expect(correr(v, [{ tipo: "elegirMoverTropas" }]).paso.tipo).toBe("mover-origen");
    expect(correr(v, [{ tipo: "terminarTurno" }]).enviadas[0]).toEqual([
      { type: "END_PHASE" },
      { type: "END_PHASE" },
    ]);
  });

  it("tras la tirada, si el origen ya no puede atacar, se vuelve al menú sin selección colgada", () => {
    const ui = correr(vistaAtaque(), [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]).ui;
    const despues = crearVista({
      phase: "ATTACK",
      territorios: { ...TERR_ATAQUE, A: ["p1", 1] },
      acciones: [{ type: "END_PHASE" }],
    });
    expect(pasoActual(despues, ui)).toEqual({
      tipo: "ataque-menu",
      puedeAtacar: false,
      puedeMover: false,
    });
  });

  it("cancelar limpia la selección del ataque y vuelve al menú", () => {
    const v = vistaAtaque();
    const r = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B"), { tipo: "cancelar" }]);
    expect(r.paso.tipo).toBe("ataque-menu");
    expect(r.ui.origen).toBeNull();
    expect(r.ui.destino).toBeNull();
    expect(r.ui.modo).toBeNull();
  });

  it("tocar el fondo quita primero el destino y después el origen", () => {
    const v = vistaAtaque();
    const base = correr(v, [{ tipo: "elegirAtacar" }, tocar("A"), tocar("B")]).ui;
    expect(correr(v, [tocar(null)], base).paso.tipo).toBe("ataque-destino");
    expect(correr(v, [tocar(null), tocar(null)], base).paso.tipo).toBe("ataque-origen");
  });
});

describe("SPEC-UX-001 §4.4 refuerzo", () => {
  const territorios: Record<string, [Dueno, number]> = {
    A: ["p1", 3],
    B: ["p1", 2],
    X: ["p2", 4],
  };
  const reforzar = (n: number) =>
    crearVista({
      phase: "REINFORCE",
      porColocar: n,
      territorios,
      acciones: [
        ...["A", "B"].flatMap((t): Action[] =>
          n === 1
            ? [{ type: "PLACE", territory: t, count: 1 }]
            : [
                { type: "PLACE", territory: t, count: 1 },
                { type: "PLACE", territory: t, count: n },
              ],
        ),
        { type: "END_PHASE" },
      ],
      ayudas: {
        refuerzos: (): Record<string, number> => (n > 1 ? { A: n - 1, B: 1 } : { A: 1 }),
        desgloseRefuerzos: () => ({ territorios: 3, continentes: [], canje: 0, total: n }),
      },
    });
  const empezar: EventoUI = { tipo: "empezarTurno" };

  it("el turno empieza con el panel de inicio y «Empezar» pasa al refuerzo", () => {
    const v = reforzar(4);
    expect(pasoActual(v, crearEstadoUI())).toEqual({
      tipo: "inicio-turno",
      refuerzos: { territorios: 3, continentes: [], canje: 0, total: 4 },
    });
    expect(correr(v, [empezar]).paso).toEqual({ tipo: "refuerzo", faltan: 4 });
    // Solo vale en el paso de inicio.
    expect(correr(v, [empezar, empezar]).paso).toEqual({ tipo: "refuerzo", faltan: 4 });
  });

  it("sumar, restar, todos aquí y deshacer llevan la cuenta de lo que falta", () => {
    const v = reforzar(4);
    const r = correr(v, [empezar, tocar("A"), sumar("A"), sumar("A")]);
    expect(r.paso).toEqual({ tipo: "refuerzo", faltan: 2 });
    expect(r.ui.pendientes).toEqual({ A: 2 });
    expect(r.ui.seleccion).toBe("A");

    const t = correr(v, [{ tipo: "todosAqui", id: "B" }], r.ui);
    expect(t.paso).toEqual({ tipo: "refuerzo", faltan: 0 });
    expect(t.ui.pendientes).toEqual({ A: 2, B: 2 });
    // Con el contador en 0 no se puede sumar más.
    expect(correr(v, [sumar("A")], t.ui).ui.pendientes).toEqual({ A: 2, B: 2 });

    const u = correr(v, [{ tipo: "deshacer" }], t.ui);
    expect(u.ui.pendientes).toEqual({ A: 2 });
    const restar: EventoUI = { tipo: "restar", id: "A" };
    const rr = correr(v, [restar, restar, restar], u.ui);
    expect(rr.ui.pendientes).toEqual({});
    expect(rr.paso).toEqual({ tipo: "refuerzo", faltan: 4 });
    // Deshacer sin historial no hace nada.
    const limpio = { ...crearEstadoUI(rr.ui.contexto), inicioVisto: true };
    expect(correr(v, [{ tipo: "deshacer" }], limpio).ui).toEqual(limpio);
  });

  it("solo se coloca en territorios propios", () => {
    const v = reforzar(4);
    const r = correr(v, [empezar, sumar("X"), { tipo: "todosAqui", id: "X" }, tocar("X")]);
    expect(r.ui.pendientes).toEqual({});
    expect(r.ui.seleccion).toBeNull();
  });

  it("sugerir coloca la propuesta y se puede deshacer", () => {
    const v = reforzar(4);
    const r = correr(v, [empezar, { tipo: "sugerir" }]);
    expect(r.ui.pendientes).toEqual({ A: 3, B: 1 });
    expect(r.paso).toEqual({ tipo: "refuerzo", faltan: 0 });
    expect(correr(v, [{ tipo: "deshacer" }], r.ui).ui.pendientes).toEqual({});
  });

  it("confirmar solo con todo colocado: envía los PLACE agrupados y END_PHASE", () => {
    const v = reforzar(4);
    const antes = correr(v, [empezar, sumar("A"), { tipo: "confirmar" }]);
    expect(antes.enviadas[2]).toEqual([]); // falta colocar
    const r = correr(v, [
      empezar,
      sumar("A"),
      sumar("B"),
      sumar("A"),
      { tipo: "todosAqui", id: "B" },
      { tipo: "confirmar" },
    ]);
    expect(r.enviadas[5]).toEqual([
      { type: "PLACE", territory: "A", count: 2 },
      { type: "PLACE", territory: "B", count: 2 },
      { type: "END_PHASE" },
    ]);
    expect(r.ui.pendientes).toEqual({});
  });

  it("colocar con 1 ejército por poner", () => {
    const v = reforzar(1);
    const r = correr(v, [empezar, tocar("B"), sumar("B")]);
    expect(r.paso).toEqual({ tipo: "refuerzo", faltan: 0 });
    expect(correr(v, [sumar("B")], r.ui).ui.pendientes).toEqual({ B: 1 });
    expect(correr(v, [{ tipo: "confirmar" }], r.ui).enviadas[0]).toEqual([
      { type: "PLACE", territory: "B", count: 1 },
      { type: "END_PHASE" },
    ]);
    const t = correr(v, [empezar, { tipo: "todosAqui", id: "A" }, { tipo: "confirmar" }]);
    expect(t.enviadas[2]).toEqual([
      { type: "PLACE", territory: "A", count: 1 },
      { type: "END_PHASE" },
    ]);
  });

  it("toque doble en el mismo territorio no duplica nada ni pierde la selección", () => {
    const v = reforzar(4);
    const r = correr(v, [empezar, tocar("A"), tocar("A"), tocar("A")]);
    expect(r.ui.pendientes).toEqual({});
    expect(r.ui.historial).toEqual([]);
    expect(r.ui.seleccion).toBe("A");
    expect(r.enviadas.every((e) => e.length === 0)).toBe(true);
  });

  it("cancelar limpia la selección pero conserva lo colocado", () => {
    const v = reforzar(4);
    const r = correr(v, [empezar, tocar("A"), sumar("A"), { tipo: "cancelar" }]);
    expect(r.ui.seleccion).toBeNull();
    expect(r.ui.pendientes).toEqual({ A: 1 });
  });

  it("lo pendiente de otro turno o de otro jugador no se arrastra", () => {
    const v = reforzar(4);
    const r = correr(v, [empezar, sumar("A")]);
    const otroTurno = crearVista({
      phase: "REINFORCE",
      porColocar: 4,
      turn: 9,
      territorios,
      acciones: v.acciones,
      ayudas: v.ayudas,
    });
    expect(alinear(r.ui, otroTurno).pendientes).toEqual({});
    expect(pasoActual(otroTurno, r.ui).tipo).toBe("inicio-turno");
  });

  it("SPEC-UX-001 §4.3: canje opcional tras «Empezar»; «Ahora no» lo cierra y se puede reabrir", () => {
    const v = crearVista({
      phase: "REINFORCE",
      porColocar: 4,
      territorios,
      mano: [
        { id: "c-A", territory: "A", symbol: "infantry" },
        { id: "c-B", territory: "B", symbol: "cavalry" },
        { id: "c-X", territory: "X", symbol: "artillery" },
      ],
      acciones: [
        { type: "TRADE_CARDS", cardIds: ["c-A", "c-B", "c-X"] },
        { type: "PLACE", territory: "A", count: 4 },
        { type: "END_PHASE" },
      ],
      ayudas: {
        desgloseRefuerzos: () => ({ territorios: 3, continentes: [], canje: 0, total: 4 }),
        canje: () => ({ cartas: ["c-A", "c-B", "c-X"], territorioBono: "A" }),
      },
    });
    const a = correr(v, [empezar]);
    expect(a.paso).toEqual({ tipo: "canje", obligatorio: false });
    const b = correr(v, [{ tipo: "ahoraNo" }], a.ui);
    expect(b.paso).toEqual({ tipo: "refuerzo", faltan: 4 });
    expect(correr(v, [{ tipo: "abrirCanje" }], b.ui).paso).toEqual({
      tipo: "canje",
      obligatorio: false,
    });
    // Canjear envía el grupo (en cualquier orden) con un bono válido; uno ajeno se descarta.
    const canjear = (cartas: [string, string, string], territorioBono?: string): EventoUI =>
      territorioBono === undefined
        ? { tipo: "canjear", cartas }
        : { tipo: "canjear", cartas, territorioBono };
    expect(correr(v, [canjear(["c-X", "c-A", "c-B"], "B")], a.ui).enviadas[0]).toEqual([
      { type: "TRADE_CARDS", cardIds: ["c-X", "c-A", "c-B"], bonusTerritory: "B" },
    ]);
    // Un bono ajeno se descarta y se usa el sugerido; sin bono, también el sugerido.
    for (const e of [canjear(["c-A", "c-B", "c-X"], "X"), canjear(["c-A", "c-B", "c-X"])]) {
      expect(correr(v, [e], a.ui).enviadas[0]).toEqual([
        { type: "TRADE_CARDS", cardIds: ["c-A", "c-B", "c-X"], bonusTerritory: "A" },
      ]);
    }
    expect(correr(v, [canjear(["c-A", "c-B", "zzz"])], a.ui).enviadas[0]).toEqual([]);
  });
});

describe("SPEC-UX-001 §4.3 canje obligatorio", () => {
  const territorios: Record<string, [Dueno, number]> = {
    A: ["p1", 3],
    B: ["p1", 2],
    X: ["p2", 4],
  };
  const v = crearVista({
    phase: "REINFORCE",
    porColocar: 4,
    territorios,
    mano: ["A", "B", "X", "A", "B"].map((t, i) => ({
      id: `c${i}`,
      territory: t,
      symbol: (["infantry", "cavalry", "artillery"] as const)[i % 3] as "infantry",
    })),
    acciones: [{ type: "TRADE_CARDS", cardIds: ["c0", "c1", "c2"] }],
    ayudas: { desgloseRefuerzos: () => ({ territorios: 3, continentes: [], canje: 0, total: 4 }) },
  });

  it("el canje obligatorio se abre primero y bloquea todo lo demás", () => {
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "canje", obligatorio: true });
    const intentos: EventoUI[] = [
      { tipo: "empezarTurno" },
      { tipo: "ahoraNo" },
      sumar("A"),
      { tipo: "todosAqui", id: "A" },
      tocar("A"),
      { tipo: "confirmar" },
      { tipo: "elegirAtacar" },
      { tipo: "elegirMoverTropas" },
      { tipo: "terminarTurno" },
      { tipo: "sugerir" },
      { tipo: "tirarUnaVez" },
      { tipo: "confirmarMover" },
    ];
    const r = correr(v, intentos);
    expect(r.enviadas.every((e) => e.length === 0)).toBe(true);
    expect(r.paso).toEqual({ tipo: "canje", obligatorio: true });
    expect(r.ui.pendientes).toEqual({});
    expect(correr(v, [{ tipo: "canjear", cartas: ["c0", "c1", "c2"] }]).enviadas[0]).toEqual([
      { type: "TRADE_CARDS", cardIds: ["c0", "c1", "c2"] },
    ]);
    expect(resaltados({ tipo: "canje", obligatorio: true }, v)).toEqual({});
  });
});

describe("SPEC-UX-001 §4.5 defensa y conquista", () => {
  it("la defensa solo envía los dados que el motor permite", () => {
    const v = crearVista({
      yo: "p2",
      phase: "ATTACK",
      territorios: TERR_ATAQUE,
      acciones: [{ type: "DEFEND", dice: 1 }],
    });
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "defensa" });
    expect(correr(v, [{ tipo: "defender", dados: 1 }]).enviadas[0]).toEqual([
      { type: "DEFEND", dice: 1 },
    ]);
    expect(correr(v, [{ tipo: "defender", dados: 2 }]).enviadas[0]).toEqual([]);
    expect(correr(v, [{ tipo: "tirarUnaVez" }, { tipo: "terminarTurno" }]).enviadas).toEqual([
      [],
      [],
    ]);
  });

  const conquista = (min: number, max: number, sugerido: number | null = null) =>
    crearVista({
      phase: "ATTACK",
      territorios: { A: ["p1", max + 1], B: ["p1", min] },
      conquista: { from: "A", to: "B", min, max },
      acciones: [
        { type: "MOVE_AFTER_CONQUEST", count: min },
        { type: "MOVE_AFTER_CONQUEST", count: max },
      ],
      ayudas: { minimoConquista: () => ({ minimo: min, maximo: max, sugerido }) },
    });

  it("los botones de la conquista respetan el mínimo y el máximo del motor", () => {
    const v = conquista(2, 5);
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "conquista", minimo: 2, maximo: 5 });
    const cant = (e: EventoUI[]) => {
      const { ui, paso } = correr(v, e);
      return cantidadActual(paso, ui, v);
    };
    expect(cant([])).toBe(5); // por defecto, todos menos 1 (ADR-0029)
    expect(cant([{ tipo: "moverMinimo" }])).toBe(2);
    expect(cant([{ tipo: "moverMitad" }])).toBe(3);
    expect(cant([{ tipo: "moverTodosMenosUno" }])).toBe(5);
    expect(cant([{ tipo: "elegirCantidad", n: 99 }])).toBe(5);
    expect(cant([{ tipo: "elegirCantidad", n: -4 }])).toBe(2);
    expect(cant([{ tipo: "elegirCantidad", n: 3.7 }])).toBe(3);
    const r = correr(v, [{ tipo: "elegirCantidad", n: 4 }, { tipo: "confirmarMover" }]);
    expect(r.enviadas[1]).toEqual([{ type: "MOVE_AFTER_CONQUEST", count: 4 }]);
  });

  it("la cantidad por defecto de la conquista es el máximo: pasan todos menos 1 (ADR-0029)", () => {
    const v = conquista(2, 7, 4);
    const { ui, paso } = correr(v, []);
    expect(cantidadActual(paso, ui, v)).toBe(7);
    expect(correr(v, [{ tipo: "confirmarMover" }]).enviadas[0]).toEqual([
      { type: "MOVE_AFTER_CONQUEST", count: 7 },
    ]);
    expect(correr(v, [{ tipo: "moverMinimo" }, { tipo: "confirmarMover" }]).enviadas[1]).toEqual([
      { type: "MOVE_AFTER_CONQUEST", count: 2 },
    ]);
  });

  it("conquista con el mínimo igual al máximo: todos los botones dan lo mismo", () => {
    const v = conquista(3, 3);
    const botones: EventoUI[] = [
      { tipo: "moverMinimo" },
      { tipo: "moverMitad" },
      { tipo: "moverTodosMenosUno" },
      { tipo: "elegirCantidad", n: 1 },
      { tipo: "elegirCantidad", n: 9 },
    ];
    for (const e of botones) {
      const r = correr(v, [e, { tipo: "confirmarMover" }]);
      expect(r.enviadas[1]).toEqual([{ type: "MOVE_AFTER_CONQUEST", count: 3 }]);
    }
    expect(correr(v, [{ tipo: "confirmarMover" }]).enviadas[0]).toEqual([
      { type: "MOVE_AFTER_CONQUEST", count: 3 },
    ]);
  });

  it("la conquista tiene prioridad sobre el menú y se resalta origen y destino", () => {
    const v = conquista(1, 4);
    expect(resaltados(pasoActual(v, crearEstadoUI()), v)).toEqual({ A: "elegible", B: "destino" });
  });
});

describe("SPEC-UX-001 §4.6 mover tropas y fin de turno", () => {
  const terr: Record<string, [Dueno, number]> = {
    A: ["p1", 6],
    D: ["p1", 1],
    F: ["p1", 2],
    X: ["p2", 3],
  };
  const mover = (phase: "ATTACK" | "FORTIFY") =>
    crearVista({
      phase,
      territorios: terr,
      acciones: [
        { type: "FORTIFY", from: "A", to: "D", count: 1 },
        { type: "FORTIFY", from: "A", to: "D", count: 5 },
        { type: "FORTIFY", from: "A", to: "F", count: 1 },
        { type: "FORTIFY", from: "A", to: "F", count: 5 },
        { type: "FORTIFY", from: "F", to: "A", count: 1 },
        { type: "END_PHASE" },
      ],
      ayudas: { moverTropas: (o) => (o === "A" ? 3 : 1) },
    });

  it("origen, destino, cantidad y mover envían FORTIFY", () => {
    const v = mover("ATTACK");
    const a = correr(v, [{ tipo: "elegirMoverTropas" }]);
    expect(a.paso).toEqual({ tipo: "mover-origen" });
    const r0 = resaltados(a.paso, v);
    expect(
      Object.keys(r0)
        .filter((t) => r0[t] === "elegible")
        .sort(),
    ).toEqual(["A", "F"]);
    const b = correr(v, [tocar("A")], a.ui);
    expect(b.paso).toEqual({ tipo: "mover-destino", origen: "A" });
    const r1 = resaltados(b.paso, v);
    expect(
      Object.keys(r1)
        .filter((t) => r1[t] === "destino")
        .sort(),
    ).toEqual(["D", "F"]);
    const c = correr(v, [tocar("F")], b.ui);
    expect(c.paso).toEqual({ tipo: "mover-cantidad", origen: "A", destino: "F" });
    expect(cantidadActual(c.paso, c.ui, v)).toBe(3); // la sugerida
    expect(correr(v, [{ tipo: "moverMinimo" }], c.ui).ui.cantidad).toBe(1);
    expect(correr(v, [{ tipo: "moverMitad" }], c.ui).ui.cantidad).toBe(3);
    expect(correr(v, [{ tipo: "moverTodosMenosUno" }], c.ui).ui.cantidad).toBe(5);
    expect(correr(v, [{ tipo: "elegirCantidad", n: 50 }], c.ui).ui.cantidad).toBe(5);
    const fin = correr(v, [{ tipo: "elegirCantidad", n: 4 }, { tipo: "confirmarMover" }], c.ui);
    expect(fin.enviadas[1]).toEqual([{ type: "FORTIFY", from: "A", to: "F", count: 4 }]);
  });

  it("se reparte en los dos sentidos: 0 no gasta el movimiento y en negativo vuelven (ADR-0048)", () => {
    const v = mover("FORTIFY");
    const c = correr(v, [{ tipo: "elegirMoverTropas" }, tocar("A"), tocar("F")]);
    const con = (n: number) =>
      correr(v, [{ tipo: "elegirCantidad", n }, { tipo: "confirmarMover" }], c.ui);
    expect(con(0).enviadas.flat()).toEqual([]);
    expect(con(0).paso.tipo).toBe("mover-origen");
    expect(con(-1).enviadas[1]).toEqual([{ type: "FORTIFY", from: "F", to: "A", count: 1 }]);
    // Siempre queda al menos 1 en cada territorio.
    const tope = correr(v, [{ tipo: "elegirCantidad", n: -99 }], c.ui).ui.cantidad;
    expect(tope).toBe(1 - (v.publico.territories["F"]?.armies ?? 0));
  });

  it("tocar otra vez el destino o el origen deshace la elección (ADR-0029)", () => {
    const v = mover("FORTIFY");
    const c = correr(v, [{ tipo: "elegirMoverTropas" }, tocar("A"), tocar("F")]);
    expect(c.paso.tipo).toBe("mover-cantidad");
    expect(correr(v, [tocar("F")], c.ui).paso).toEqual({ tipo: "mover-destino", origen: "A" });
    expect(correr(v, [tocar("A")], c.ui).paso).toEqual({ tipo: "mover-origen" });
  });

  it("cancelar y tocar el fondo retroceden; en ataque se vuelve al menú", () => {
    const v = mover("ATTACK");
    const c = correr(v, [{ tipo: "elegirMoverTropas" }, tocar("A"), tocar("F")]);
    expect(correr(v, [tocar(null)], c.ui).paso.tipo).toBe("mover-destino");
    expect(correr(v, [{ tipo: "cancelar" }], c.ui).paso.tipo).toBe("ataque-menu");
  });

  it("en la fase de mover se pregunta «¿Quieres mover tropas?» y terminar envía un solo END_PHASE", () => {
    const v = mover("FORTIFY");
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "mover-pregunta", puedeMover: true });
    expect(correr(v, [{ tipo: "elegirMoverTropas" }]).paso.tipo).toBe("mover-origen");
    expect(correr(v, [{ tipo: "terminarTurno" }]).enviadas[0]).toEqual([{ type: "END_PHASE" }]);
    expect(correr(v, [{ tipo: "elegirMoverTropas" }, { tipo: "cancelar" }]).paso.tipo).toBe(
      "mover-pregunta",
    );
  });

  it("a mitad de mover tropas se puede terminar el turno sin mover", () => {
    const v = mover("FORTIFY");
    expect(
      correr(v, [{ tipo: "elegirMoverTropas" }, { tipo: "terminarTurno" }]).enviadas[1],
    ).toEqual([{ type: "END_PHASE" }]);
    // Desde el menú de ataque (fase ATTACK): las dos fases.
    expect(
      correr(vistaAtaque(), [{ tipo: "elegirMoverTropas" }, { tipo: "terminarTurno" }]).enviadas[1],
    ).toEqual([{ type: "END_PHASE" }, { type: "END_PHASE" }]);
  });

  it("desde el menú de ataque, terminar el turno envía las dos fases", () => {
    expect(correr(vistaAtaque(), [{ tipo: "terminarTurno" }]).enviadas[0]).toEqual([
      { type: "END_PHASE" },
      { type: "END_PHASE" },
    ]);
  });
});

describe("SPEC-UX-001 §4.1 preparación", () => {
  const terr: Record<string, [Dueno, number]> = {
    A: ["p1", 1],
    B: ["p1", 1],
    N: ["neutral", 1],
    L: [null, 0],
    M: [null, 0],
  };

  it("reclamar: tocar elige, confirmar envía CLAIM; solo los libres se resaltan", () => {
    const v = crearVista({
      status: "SETUP_CLAIM",
      phase: null,
      territorios: terr,
      acciones: [
        { type: "CLAIM", territory: "L" },
        { type: "CLAIM", territory: "M" },
      ],
    });
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "reclamar" });
    const r = resaltados({ tipo: "reclamar" }, v);
    expect(Object.keys(r).filter((t) => r[t] === "elegible")).toEqual(["L", "M"]);
    expect(correr(v, [{ tipo: "confirmar" }]).enviadas[0]).toEqual([]); // sin elegir
    expect(correr(v, [tocar("A"), { tipo: "confirmar" }]).enviadas[1]).toEqual([]); // no libre
    const ok = correr(v, [tocar("M"), tocar("M"), { tipo: "confirmar" }]);
    expect(ok.enviadas[2]).toEqual([{ type: "CLAIM", territory: "M" }]);
    expect(ok.ui.seleccion).toBeNull();
  });

  it("elegir cuartel: tocar uno propio y confirmar envía CHOOSE_HQ", () => {
    const v = crearVista({
      status: "SETUP_HQ",
      phase: null,
      territorios: terr,
      acciones: [
        { type: "CHOOSE_HQ", territory: "A" },
        { type: "CHOOSE_HQ", territory: "B" },
      ],
    });
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "elegir-cuartel" });
    expect(correr(v, [tocar("B"), { tipo: "confirmar" }]).enviadas[1]).toEqual([
      { type: "CHOOSE_HQ", territory: "B" },
    ]);
    expect(correr(v, [tocar("N"), { tipo: "confirmar" }]).enviadas[1]).toEqual([]);
  });

  const colocacion = (
    simultanea: boolean,
    propios: number,
    neutrales: number,
    confirmable = false,
  ) =>
    crearVista({
      status: "SETUP_PLACE",
      phase: null,
      config: { initialPlacement: simultanea ? "simultaneous" : "one-by-one" },
      territorios: terr,
      colocacion: { propios, neutrales },
      acciones: [
        ...(propios > 0
          ? ["A", "B"].flatMap((t): Action[] =>
              propios === 1
                ? [{ type: "PLACE", territory: t, count: 1 }]
                : [
                    { type: "PLACE", territory: t, count: 1 },
                    { type: "PLACE", territory: t, count: propios },
                  ],
            )
          : []),
        ...(neutrales > 0 ? [{ type: "PLACE_NEUTRAL", territory: "N" } as Action] : []),
        ...(confirmable ? [{ type: "CONFIRM_PLACEMENT" } as Action] : []),
      ],
    });

  it("colocación simultánea: se acumula y al confirmar se envían los PLACE y CONFIRM_PLACEMENT", () => {
    const v = colocacion(true, 3, 0);
    expect(pasoActual(v, crearEstadoUI())).toEqual({
      tipo: "colocar-inicial",
      faltan: 3,
      neutrales: 0,
    });
    const r = correr(v, [
      sumar("A"),
      { tipo: "confirmar" },
      { tipo: "todosAqui", id: "B" },
      { tipo: "confirmar" },
    ]);
    expect(r.enviadas[1]).toEqual([]);
    expect(r.enviadas[3]).toEqual([
      { type: "PLACE", territory: "A", count: 1 },
      { type: "PLACE", territory: "B", count: 2 },
      { type: "CONFIRM_PLACEMENT" },
    ]);
  });

  it("si ya solo falta confirmar, se envía únicamente CONFIRM_PLACEMENT", () => {
    const v = colocacion(true, 0, 0, true);
    expect(pasoActual(v, crearEstadoUI())).toEqual({
      tipo: "colocar-inicial",
      faltan: 0,
      neutrales: 0,
    });
    expect(correr(v, [{ tipo: "confirmar" }]).enviadas[0]).toEqual([{ type: "CONFIRM_PLACEMENT" }]);
  });

  it("uno por uno: se envían los PLACE sin CONFIRM_PLACEMENT", () => {
    const v = colocacion(false, 1, 0);
    const r = correr(v, [sumar("B"), { tipo: "confirmar" }]);
    expect(r.enviadas[1]).toEqual([{ type: "PLACE", territory: "B", count: 1 }]);
  });

  it("autoNeutrales reparte todos los neutrales que faltan, se puede deshacer y no hace nada sin neutrales", () => {
    const v = colocacion(true, 2, 3);
    const r = correr(v, [{ tipo: "todosAqui", id: "A" }, { tipo: "autoNeutrales" }]);
    expect(r.paso).toEqual({ tipo: "colocar-inicial", faltan: 0, neutrales: 0 });
    expect(Object.values(r.ui.neutrales).reduce((a, b) => a + b, 0)).toBe(3);
    const deshecho = correr(v, [{ tipo: "deshacer" }], r.ui);
    expect(deshecho.ui.neutrales).toEqual({});
    const sinNeutrales = correr(colocacion(true, 2, 0), [{ tipo: "autoNeutrales" }]);
    expect(sinNeutrales.ui.neutrales).toEqual({});
  });

  it("2 jugadores: los neutrales se acumulan con contador, deshacer y confirmar; un doble toque no coloca de más", () => {
    const v = colocacion(true, 2, 3);
    expect(pasoActual(v, crearEstadoUI())).toEqual({
      tipo: "colocar-inicial",
      faltan: 2,
      neutrales: 3,
    });
    const neutral = (e: EventoUI[]) => correr(v, [{ tipo: "todosAqui", id: "A" }, ...e]);
    // Tocar (aunque sea dos veces) solo selecciona: no envía ni coloca.
    const doble = neutral([tocar("N"), tocar("N")]);
    expect(doble.enviadas.every((e) => e.length === 0)).toBe(true);
    expect(doble.ui.neutrales).toEqual({});
    // Con neutrales por colocar no se puede confirmar.
    expect(neutral([{ tipo: "confirmar" }]).enviadas[1]).toEqual([]);
    const sumados = neutral([sumar("N"), sumar("N")]);
    expect(sumados.paso).toEqual({ tipo: "colocar-inicial", faltan: 0, neutrales: 1 });
    const restados = correr(v, [{ tipo: "restar", id: "N" }], sumados.ui);
    expect(restados.paso).toEqual({ tipo: "colocar-inicial", faltan: 0, neutrales: 2 });
    const deshecho = correr(v, [{ tipo: "deshacer" }], sumados.ui);
    expect(deshecho.ui.neutrales).toEqual({ N: 1 });
    // «Todos aquí» completa los neutrales que faltan; no se pasa del tope.
    const todos = correr(
      v,
      [{ tipo: "todosAqui", id: "N" }, sumar("N"), { tipo: "confirmar" }],
      sumados.ui,
    );
    expect(todos.ui.neutrales).toEqual({});
    expect(todos.enviadas[2]).toEqual([
      { type: "PLACE", territory: "A", count: 2 },
      { type: "PLACE_NEUTRAL", territory: "N" },
      { type: "PLACE_NEUTRAL", territory: "N" },
      { type: "PLACE_NEUTRAL", territory: "N" },
      { type: "CONFIRM_PLACEMENT" },
    ]);
    expect(correr(colocacion(true, 2, 0), [tocar("N"), sumar("N")]).ui.neutrales).toEqual({});
  });

  it("sin nada que hacer el paso es de espera, y en GAME_OVER es fin", () => {
    const v = crearVista({ status: "SETUP_PLACE", phase: null, territorios: terr, acciones: [] });
    expect(pasoActual(v, crearEstadoUI())).toEqual({ tipo: "espera" });
    const f = crearVista({ status: "GAME_OVER", phase: null, territorios: terr, acciones: [] });
    expect(pasoActual(f, crearEstadoUI())).toEqual({ tipo: "fin" });
    expect(correr(v, [{ tipo: "confirmar" }, tocar("A")]).enviadas).toEqual([[], []]);
  });
});

describe("SPEC-UX-001 CA-5 y pureza del reductor", () => {
  it("SPEC-UX-001 CA-5: cada paso tiene una etapa «actual» y una «siguiente» distintas", () => {
    const pasos: Record<Paso["tipo"], Paso> = {
      reclamar: { tipo: "reclamar" },
      "colocar-inicial": { tipo: "colocar-inicial", faltan: 2, neutrales: 0 },
      "elegir-cuartel": { tipo: "elegir-cuartel" },
      "inicio-turno": {
        tipo: "inicio-turno",
        refuerzos: { territorios: 3, continentes: [], canje: 0, total: 3 },
      },
      canje: { tipo: "canje", obligatorio: false },
      refuerzo: { tipo: "refuerzo", faltan: 1 },
      "ataque-menu": { tipo: "ataque-menu", puedeAtacar: true, puedeMover: true },
      "ataque-origen": { tipo: "ataque-origen" },
      "ataque-destino": { tipo: "ataque-destino", origen: "A" },
      "ataque-opciones": { tipo: "ataque-opciones", origen: "A", destino: "B" },
      defensa: { tipo: "defensa" },
      conquista: { tipo: "conquista", minimo: 1, maximo: 2 },
      "mover-pregunta": { tipo: "mover-pregunta", puedeMover: true },
      "mover-origen": { tipo: "mover-origen" },
      "mover-destino": { tipo: "mover-destino", origen: "A" },
      "mover-cantidad": { tipo: "mover-cantidad", origen: "A", destino: "B" },
      espera: { tipo: "espera" },
      fin: { tipo: "fin" },
    };
    for (const paso of Object.values(pasos)) {
      const e = etapaDePaso(paso);
      expect(e.actual.length, paso.tipo).toBeGreaterThan(0);
      expect(e.siguiente.length, paso.tipo).toBeGreaterThan(0);
      expect(e.actual, paso.tipo).not.toBe(e.siguiente);
    }
    // Los pasos de la barra de SPEC-UX-001 §3, en orden.
    expect(etapaDePaso(pasos.refuerzo)).toEqual({ actual: "Refuerzo", siguiente: "Ataque" });
    expect(etapaDePaso(pasos["ataque-menu"])).toEqual({
      actual: "Ataque",
      siguiente: "Mover tropas",
    });
    expect(etapaDePaso(pasos["mover-origen"])).toEqual({
      actual: "Mover tropas",
      siguiente: "Fin del turno",
    });
    // Mientras juega otro, la barra muestra su fase real (no «Turno de otro jugador»).
    const espera = { tipo: "espera" } as const;
    expect(etapaDePaso(espera, null).actual).toBe("Preparación");
    expect(etapaDePaso(espera, "REINFORCE").actual).toBe("Refuerzo");
    expect(etapaDePaso(espera, "ATTACK").actual).toBe("Ataque");
    expect(etapaDePaso(espera, "FORTIFY").actual).toBe("Mover tropas");
  });

  it("el reductor no modifica sus argumentos y el EstadoUI es JSON puro", () => {
    const reforzar = crearVista({
      phase: "REINFORCE",
      porColocar: 3,
      territorios: { A: ["p1", 3], B: ["p1", 2] },
      acciones: [
        { type: "PLACE", territory: "A", count: 1 },
        { type: "PLACE", territory: "A", count: 3 },
        { type: "PLACE", territory: "B", count: 1 },
        { type: "PLACE", territory: "B", count: 3 },
        { type: "END_PHASE" },
      ],
      ayudas: {
        refuerzos: () => ({ A: 2, B: 1 }),
        desgloseRefuerzos: () => ({ territorios: 3, continentes: [], canje: 0, total: 3 }),
      },
    });
    const eventos: EventoUI[] = [
      { tipo: "empezarTurno" },
      tocar("A"),
      sumar("A"),
      sumar("B"),
      { tipo: "sugerir" },
      { tipo: "deshacer" },
      { tipo: "todosAqui", id: "B" },
      { tipo: "elegirAtacar" },
      tocar("B"),
      { tipo: "elegirDados", dados: 2 },
      { tipo: "tirarUnaVez" },
      { tipo: "cancelar" },
      { tipo: "confirmar" },
      { tipo: "terminarTurno" },
      { tipo: "elegirMoverTropas" },
    ];
    for (const v of [vistaAtaque(), reforzar]) {
      congelar(v);
      let ui = congelar(crearEstadoUI());
      for (const e of eventos) {
        const r = reducirUI(ui, congelar(structuredClone(e)), v);
        ui = congelar(r.ui);
        expect(JSON.parse(JSON.stringify(r.ui))).toEqual(r.ui);
      }
    }
  });

  it("es determinista: mismos argumentos, mismo resultado", () => {
    const v = vistaAtaque();
    const ui = correr(v, [{ tipo: "elegirAtacar" }, tocar("A")]).ui;
    expect(reducirUI(ui, tocar("B"), v)).toEqual(reducirUI(ui, tocar("B"), v));
  });
});
