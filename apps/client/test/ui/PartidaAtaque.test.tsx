// Pantalla de partida II (Tarea 7): ataque, conquista, mover tropas y fin de turno, con una
// `SesionLocal` real sobre el mapa `prueba` y solo eventos de la interfaz (clics y teclas).
import { useImperativeHandle } from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Action, Card, GameConfig, GameState, PlayerColor } from "@territorios/shared";
import { useApp } from "../../src/estado/app";
import { cargarMapa } from "../../src/mapa/datos";
import { construirConfig } from "../../src/sesion/local/preparacion";
import type { SesionLocal } from "../../src/sesion/local/SesionLocal";
import { Partida } from "../../src/ui/partida/Partida";
import {
  boton,
  hayBoton,
  jugarHastaElFin,
  jugarUnPaso,
  nuevoEstadoJugador,
  pasoEnPantalla,
  resaltados,
  type Usuario,
} from "./jugador-interfaz";

// El mapa real no tiene dibujo para `prueba`: un maquetado con un botón por territorio.
vi.mock("../../src/mapa/MapView", () => ({
  MapView: ({
    estado,
    onToque,
    camaraRef,
  }: {
    estado: Record<
      string,
      { ejercitos: number; resaltado?: string; cambio?: number; color: string }
    >;
    onToque: (id: string | null) => void;
    camaraRef?: React.Ref<unknown>;
  }) => {
    useImperativeHandle(camaraRef, () => ({
      acercar: () => {},
      alejar: () => {},
      vistaGeneral: () => {},
      zoom: () => 1,
    }));
    return (
      <div role="group" aria-label="Mapa">
        <button type="button" data-testid="fondo" onClick={() => onToque(null)}>
          fondo
        </button>
        {Object.entries(estado).map(([id, e]) => (
          <button
            key={id}
            type="button"
            data-testid={`t-${id}`}
            data-res={e.resaltado ?? ""}
            onClick={() => onToque(id)}
          >
            {`${id}: ${e.ejercitos}${e.cambio ? ` (+${e.cambio})` : ""}`}
          </button>
        ))}
      </div>
    );
  },
}));

const COLORES: PlayerColor[] = ["red", "blue", "green"];
const NOMBRES = ["Ana", "Luis", "Marta"];

interface Opciones {
  humanos: number;
  total?: number;
  semilla?: number;
  modo?: GameConfig["mode"];
  config?: Partial<GameConfig>;
}

function crearPartida({ humanos, total = 3, semilla = 11, modo, config }: Opciones): SesionLocal {
  const jugadores = Array.from({ length: total }, (_, i) => ({
    id: `j${i + 1}`,
    nombre: NOMBRES[i] as string,
    color: COLORES[i] as PlayerColor,
    bot: i >= humanos,
  }));
  const base = construirConfig({
    mapa: "prueba",
    preset: "recommended",
    modo: modo ?? { type: "world-conquest" },
    jugadores: total,
  });
  useApp
    .getState()
    .empezar(
      {
        mapa: "prueba",
        jugadores,
        config: { ...base, initialPlacement: "simultaneous", ...config },
      },
      semilla,
    );
  return useApp.getState().sesion as SesionLocal;
}

const SIN_PAUSA = { sinPausa: true } as const;
const mostrar = () => render(<Partida opcionesBots={SIN_PAUSA} antiReboteMs={0} />);
const tick = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "partida", sesion: null, partida: null });
});

/** Juega la preparación hasta el panel de inicio de turno del humano. */
async function aInicioDeTurno(user: Usuario) {
  const est = nuevoEstadoJugador();
  for (let i = 0; i < 300; i++) {
    if (hayBoton("Empezar") || pasoEnPantalla() === "canje") return;
    await jugarUnPaso(user, est, { ataquesPorTurno: 0 });
  }
  throw new Error("no se llegó al inicio de turno");
}

// --- Preparación de escenarios (solo se toca el estado, nunca la interfaz) ---

const estado = (s: SesionLocal): GameState => s.estadoParaGuardar();

/** Primer par de territorios vecinos (no marítimos) con dueños distintos: [de `jugador`, de otro]. */
function parVecino(s: SesionLocal, jugador: string, rival?: string): [string, string] {
  const st = estado(s);
  const mapa = cargarMapa("prueba");
  for (const [a, b, extra] of mapa.adjacency) {
    if (extra?.sea) continue;
    for (const [x, y] of [
      [a, b],
      [b, a],
    ] as [string, string][]) {
      const dx = st.territories[x]?.owner;
      const dy = st.territories[y]?.owner;
      if (dx === jugador && dy !== jugador && dy !== "neutral" && (!rival || dy === rival)) {
        return [x, y];
      }
    }
  }
  throw new Error("sin vecinos enemigos para el escenario");
}

function darCartas(s: SesionLocal, jugador: string, cartas: Card[]) {
  (estado(s).hands as Record<string, Card[]>)[jugador] = cartas;
}

/** Deja el estado guardado para volver a él (el azar entra en el estado: la repetición es idéntica). */
const fotografiar = (s: SesionLocal): GameState => structuredClone(estado(s));
function restaurar(s: SesionLocal, foto: GameState) {
  const vivo = estado(s) as unknown as Record<string, unknown>;
  for (const k of Object.keys(vivo)) delete vivo[k];
  Object.assign(vivo, structuredClone(foto));
}

/** Desmonta y vuelve a montar la pantalla (la Vista se recalcula desde el estado). */
function remontar() {
  cleanup();
  mostrar();
}

/** Hasta el menú «¿Qué quieres hacer?» del primer turno de `j1`, con el escenario dado. */
async function aMenuDeAtaque(
  user: Usuario,
  op: Opciones & {
    preparar?: (s: SesionLocal, a: string, b: string) => void;
    victima?: string;
  },
) {
  const sesion = crearPartida(op);
  mostrar();
  await aInicioDeTurno(user);
  const [a, b] = parVecino(sesion, "j1", op.victima);
  op.preparar?.(sesion, a, b);
  remontar();
  await user.click(boton("Empezar"));
  if (pasoEnPantalla() === "canje") await user.click(boton("Ahora no"));
  await user.click(screen.getByTestId(`t-${a}`));
  await user.click(boton("Sugerir"));
  await user.click(boton(/^Confirmar/));
  expect(pasoEnPantalla()).toBe("ataque-menu");
  return { sesion, a, b };
}

/** Ejércitos de origen y destino del ataque; y, si se pide, otro vecino del origen pasa a ser del jugador (para poder mover tropas). */
const armar =
  (a: number, b: number, vecinoPropio = false) =>
  (s: SesionLocal, ta: string, tb: string) => {
    estado(s).territories[ta]!.armies = a;
    estado(s).territories[tb]!.armies = b;
    if (!vecinoPropio) return;
    const vecino = cargarMapa("prueba")
      .adjacency.filter(([x, y, extra]) => !extra?.sea && (x === ta || y === ta))
      .map(([x, y]) => (x === ta ? y : x))
      .find((t) => t !== tb);
    if (vecino) estado(s).territories[vecino]!.owner = "j1";
  };

/** Acciones que `jugador` (el humano de la interfaz) envía mientras `f` corre; los bots no cuentan. */
async function enviadas(s: SesionLocal, f: () => Promise<void>, jugador = "j1"): Promise<Action[]> {
  const espia = vi.spyOn(s, "enviar");
  try {
    await f();
    return espia.mock.calls.filter(([quien]) => quien === jugador).map(([, accion]) => accion);
  } finally {
    espia.mockRestore();
  }
}

/** Ataca de `a` a `b`: Atacar, origen, destino. */
async function elegirObjetivo(user: Usuario, a: string, b: string) {
  await user.click(boton("Atacar"));
  await user.click(screen.getByTestId(`t-${a}`));
  await user.click(screen.getByTestId(`t-${b}`));
  expect(pasoEnPantalla()).toBe("ataque-opciones");
}

describe("Partida II: un turno completo de un humano", () => {
  it("SPEC-UX-001 CA-3: refuerzo, ataque con conquista, mover y terminar, solo con clics", async () => {
    const user = userEvent.setup();
    const teclas: string[] = [];
    document.addEventListener("keydown", (e) => teclas.push(e.key));
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 1) });
    const acciones = await enviadas(sesion, async () => {
      // El panel dice el objetivo, con la probabilidad de la Vista.
      await elegirObjetivo(user, a, b);
      const prob = Math.round(sesion.vista("j1").ayudas.probabilidad(a, b) * 100);
      expect(screen.getByText(/Probabilidad de conquista/).textContent).toContain(`${prob} %`);
      await user.click(boton("Hasta ganar"));
      // Conquista: «¿Cuántos ejércitos mueves?» con las tres ayudas y el ajuste.
      expect(pasoEnPantalla()).toBe("conquista");
      expect(
        screen.getByRole("heading", { name: "¿Cuántos ejércitos mueves?" }),
      ).toBeInTheDocument();
      for (const t of [/^Mínimo \d+$/, "La mitad", "Todos menos 1"])
        expect(boton(t)).toBeInTheDocument();
      await user.click(boton("Todos menos 1"));
      await user.click(boton("Mover"));
      expect(pasoEnPantalla()).toBe("ataque-menu");
      // Mover tropas: origen, destino, cantidad.
      await user.click(boton("Mover tropas"));
      expect(pasoEnPantalla()).toBe("mover-origen");
      await user.click(resaltados("elegible")[0] as HTMLElement);
      expect(pasoEnPantalla()).toBe("mover-destino");
      await user.click(resaltados("objetivo")[0] as HTMLElement);
      expect(pasoEnPantalla()).toBe("mover-cantidad");
      await user.click(boton("Mover"));
    });
    expect(teclas).toEqual([]); // ni una tecla
    const tipos = acciones.map((x) => x.type);
    expect(tipos).toContain("AUTO_ATTACK");
    expect(tipos).toContain("MOVE_AFTER_CONQUEST");
    expect(tipos.indexOf("AUTO_ATTACK")).toBeLessThan(tipos.indexOf("MOVE_AFTER_CONQUEST"));
    expect(tipos.indexOf("MOVE_AFTER_CONQUEST")).toBeLessThan(tipos.indexOf("FORTIFY"));
    // Conquistado por j1 (después los bots, que reparten por sus fronteras, pueden recuperarlo).
    expect(
      sesion
        .eventos()
        .some((e) => e.type === "TERRITORY_CONQUERED" && e.territory === b && e.by === "j1"),
    ).toBe(true);
    // El turno pasó a otro (los bots juegan); nadie queda esperando al humano sin motivo.
    await tick();
    expect(sesion.eventos().some((e) => e.type === "TURN_STARTED" && e.player !== "j1")).toBe(true);
  });

  it("Terminar turno desde el menú envía los dos END_PHASE; el aviso «Robaste una carta» no dice cuál", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 1) });
    await elegirObjetivo(user, a, b);
    await user.click(boton("Hasta ganar")); // conquistar da derecho a una carta
    await user.click(boton("Mover"));
    const manoAntes = sesion.vista("j1").mano.length;
    const acciones = await enviadas(sesion, async () => {
      await user.click(boton("Terminar turno"));
    });
    expect(acciones.map((x) => x.type)).toEqual(["END_PHASE", "END_PHASE"]);
    expect(sesion.vista("j1").mano.length).toBe(manoAntes + 1);
    // Con un solo humano, el aviso se ve en el panel de espera y no revela la carta.
    const aviso = screen.queryByText("Robaste una carta.");
    if (aviso) {
      expect(document.body.textContent).not.toMatch(/Infantería|Caballería|Artillería|Comodín/);
    }
    expect(sesion.eventos().some((e) => e.type === "CARD_AWARDED" && e.player === "j1")).toBe(true);
    expect(aviso).not.toBeNull();
  });
});

describe("Partida II: dados, tiradas y auto-ataque", () => {
  it("«Tirar una vez» envía ATTACK con los dados sugeridos y muestra dados y bajas; las opciones siguen", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 60) });
    await elegirObjetivo(user, a, b);
    const sugerido = sesion.vista("j1").ayudas.dados(a) as number;
    expect(sugerido).toBe(3);
    const marcado = within(
      screen.getByRole("group", { name: "Dados con los que atacas" }),
    ).getByRole("button", { pressed: true });
    expect(marcado.textContent).toContain("3");
    expect(marcado.textContent).toContain("sugerido");
    const acciones = await enviadas(sesion, () => user.click(boton("Tirar una vez")));
    expect(acciones).toEqual([{ type: "ATTACK", from: a, to: b, dice: 3 }]);
    // Resultado visible y mismas opciones contra el mismo objetivo.
    expect(screen.getByText("Resultado de la tirada")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Tus dados: \d(, \d){2}$/ })).toBeInTheDocument();
    expect(screen.getByText(/^Bajas: tú/)).toBeInTheDocument();
    expect(pasoEnPantalla()).toBe("ataque-opciones");
    for (const t of ["Tirar una vez", "Hasta ganar", /^Hasta quedarme con/, "Cancelar"]) {
      expect(boton(t)).toBeEnabled();
    }
    // Cambiar los dados cambia el envío.
    await user.click(boton(/^2 dados/));
    const otra = await enviadas(sesion, () => user.click(boton("Tirar una vez")));
    expect(otra).toEqual([{ type: "ATTACK", from: a, to: b, dice: 2 }]);
  });

  it("«Hasta ganar» envía AUTO_ATTACK con stopAt 1 y «Hasta quedarme con n» el suyo", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 3) });
    await elegirObjetivo(user, a, b);
    const foto = fotografiar(sesion);

    const ganar = await enviadas(sesion, () => user.click(boton("Hasta ganar")));
    expect(ganar).toEqual([{ type: "AUTO_ATTACK", from: a, to: b, stopAt: 1 }]);

    restaurar(sesion, foto);
    remontar();
    await elegirObjetivo(user, a, b);
    // Valor por defecto 3; se ajusta con el contador y se envía exactamente ese.
    expect(boton("Hasta quedarme con 3")).toBeInTheDocument();
    const ajuste = screen.getByRole("group", { name: "Ejércitos con los que parar" });
    await user.click(within(ajuste).getByRole("button", { name: "Más" }));
    await user.click(within(ajuste).getByRole("button", { name: "Más" }));
    await user.click(within(ajuste).getByRole("button", { name: "Menos" }));
    expect(boton("Hasta quedarme con 4")).toBeInTheDocument();
    const quedarme = await enviadas(sesion, () => user.click(boton("Hasta quedarme con 4")));
    expect(quedarme).toEqual([{ type: "AUTO_ATTACK", from: a, to: b, stopAt: 4 }]);
    // Muestra el resultado de las tiradas hechas.
    // Con 3 ejércitos defendiendo, 30 atacantes conquistan: el panel de conquista resume las bajas.
    expect(pasoEnPantalla()).toBe("conquista");
    expect(screen.getByText(/¡Conquistaste /)).toBeInTheDocument();
  });

  it("sin auto-ataque en la configuración no se ofrecen «Hasta ganar» ni «Hasta quedarme con»", async () => {
    const user = userEvent.setup();
    const { a, b } = await aMenuDeAtaque(user, {
      humanos: 1,
      config: { allowAutoAttack: false },
      preparar: armar(30, 5),
    });
    await elegirObjetivo(user, a, b);
    expect(hayBoton("Hasta ganar")).toBeNull();
    expect(hayBoton(/^Hasta quedarme/)).toBeNull();
    expect(boton("Tirar una vez")).toBeEnabled();
  });
});

describe("Partida II: doble toque en la tirada", () => {
  it("dos toques seguidos en «Tirar una vez» o «Hasta quedarme con n» envían una sola acción", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 60) });
    await elegirObjetivo(user, a, b);
    // Con la ventana real (300 ms) el segundo toque se ignora.
    cleanup();
    render(<Partida opcionesBots={SIN_PAUSA} antiReboteMs={300} />);
    await elegirObjetivo(user, a, b);
    const tirar = await enviadas(sesion, () => user.dblClick(boton("Tirar una vez")));
    expect(tirar.map((x) => x.type)).toEqual(["ATTACK"]);
    // Tras la ventana, otro toque vuelve a funcionar.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 320));
    });
    const quedarme = await enviadas(sesion, () => user.dblClick(boton(/^Hasta quedarme con/)));
    expect(quedarme.map((x) => x.type)).toEqual(["AUTO_ATTACK"]);
  });
});

describe("Partida II: resaltados (SPEC-UX-001 CA-1)", () => {
  it("SPEC-UX-001 CA-1: al elegir un origen solo se resaltan los destinos válidos", async () => {
    const user = userEvent.setup();
    const { sesion, a } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 4) });
    await user.click(boton("Atacar"));
    // Primero, solo los orígenes con algún ataque posible.
    const validosOrigen = new Set(
      sesion.vista("j1").acciones.flatMap((x) => (x.type === "ATTACK" ? [x.from] : [])),
    );
    const elegibles = resaltados("elegible").map((e) => e.dataset.testid?.slice(2));
    expect(new Set(elegibles)).toEqual(validosOrigen);
    await user.click(screen.getByTestId(`t-${a}`));
    expect(pasoEnPantalla()).toBe("ataque-destino");
    const validos = new Set(
      sesion
        .vista("j1")
        .acciones.flatMap((x) => (x.type === "ATTACK" && x.from === a ? [x.to] : [])),
    );
    expect(validos.size).toBeGreaterThan(0);
    // Eligiendo a quién atacar los objetivos se marcan como «objetivo» (más claros, con mira).
    const destinos = resaltados("objetivo").map((e) => e.dataset.testid?.slice(2));
    expect(new Set(destinos)).toEqual(validos);
    // Tocar un territorio no válido no cambia nada.
    const otro = Object.keys(estado(sesion).territories).find((t) => t !== a && !validos.has(t));
    await user.click(screen.getByTestId(`t-${otro}`));
    expect(pasoEnPantalla()).toBe("ataque-destino");
  });
});

describe("Partida II: conquista y eliminación", () => {
  /** Repite «Hasta ganar» variando el azar hasta que se conquista (el motor es determinista). */
  async function conquistarVariando(user: Usuario, s: SesionLocal, a: string, b: string) {
    const foto = fotografiar(s);
    for (let k = 0; k < 60; k++) {
      restaurar(s, foto);
      const rng = estado(s).rngState;
      for (let i = 0; i < 4; i++) rng[i] = ((rng[i] ?? 0) + (k + 1) * 2654435761 * (i + 1)) >>> 0;
      remontar();
      await elegirObjetivo(user, a, b);
      await user.click(boton("Hasta ganar"));
      if (pasoEnPantalla() === "conquista") return;
    }
    throw new Error("no se consiguió conquistar con ninguna semilla");
  }

  it("conquista con mínimo = máximo: un solo valor posible, sin ajustes, y «Mover» envía ese valor", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(2, 1) });
    await conquistarVariando(user, sesion, a, b);
    const p = estado(sesion).pendingConquestMove;
    expect(p).not.toBeNull();
    expect(p!.min).toBe(p!.max);
    expect(p!.max).toBe(1);
    expect(boton("Más")).toBeDisabled();
    expect(boton("Menos")).toBeDisabled();
    for (const t of ["La mitad", "Todos menos 1"]) expect(boton(t)).toBeDisabled();
    const acciones = await enviadas(sesion, () => user.click(boton("Mover")));
    expect(acciones).toEqual([{ type: "MOVE_AFTER_CONQUEST", count: 1 }]);
  });

  it("[Mínimo n] [La mitad] [Todos menos 1] y el contador acotan la cantidad enviada", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(40, 1) });
    await elegirObjetivo(user, a, b);
    await user.click(boton("Hasta ganar"));
    const { min, max } = estado(sesion).pendingConquestMove!;
    expect(max).toBeGreaterThan(min);
    const valor = () => document.querySelector(".stepper-valor")?.textContent;
    await user.click(boton("Todos menos 1"));
    expect(valor()).toBe(String(max));
    await user.click(boton(/^Mínimo/));
    expect(valor()).toBe(String(min));
    await user.click(boton("La mitad"));
    expect(valor()).toBe(String(Math.ceil(max / 2)));
    // Los toques de más sobre el límite no pasan de `max`.
    await user.click(boton("Todos menos 1"));
    await user.click(boton("Más"));
    expect(valor()).toBe(String(max));
    const acciones = await enviadas(sesion, () => user.click(boton("Mover")));
    expect(acciones).toEqual([{ type: "MOVE_AFTER_CONQUEST", count: max }]);
  });

  it("eliminar a un jugador avisa de las cartas heredadas y obliga a canjear después", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, {
      humanos: 1,
      victima: "j2",
      preparar: (s, ta, tb) => {
        // j2 se queda con un solo territorio (`tb`, 1 ejército) y 4 cartas; j1 tiene 2.
        const st = estado(s);
        for (const [t, v] of Object.entries(st.territories)) {
          if (v.owner === "j2" && t !== tb) v.owner = "j1";
        }
        st.territories[ta]!.armies = 2;
        st.territories[tb]!.armies = 1;
        darCartas(s, "j2", [
          { id: "v1", symbol: "infantry", territory: null },
          { id: "v2", symbol: "infantry", territory: null },
          { id: "v3", symbol: "infantry", territory: null },
          { id: "v4", symbol: "cavalry", territory: null },
        ]);
        darCartas(s, "j1", [
          { id: "m1", symbol: "artillery", territory: null },
          { id: "m2", symbol: "cavalry", territory: null },
        ]);
      },
    });
    await conquistarVariando(user, sesion, a, b);
    expect(estado(sesion).players["j2"]!.eliminated).toBe(true);
    // Aviso en el panel de conquista: quién cae y cuántas cartas se heredan (solo el número).
    const aviso = screen.getByText(/Eliminaste a/);
    expect(aviso.textContent).toContain("Luis");
    expect(aviso.textContent).toContain("Heredas 4 cartas");
    await user.click(boton("Mover"));
    // Canje obligatorio derivado: nada más se puede hacer hasta canjear.
    expect(pasoEnPantalla()).toBe("canje");
    expect(screen.getByRole("heading", { name: "Canje de cartas" })).toBeInTheDocument();
    expect(screen.getAllByText(/debes canjear/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Heredas 4 cartas/)).toBeInTheDocument();
    for (const n of [/Atacar/, /Terminar turno/, /Ahora no/, /Mover tropas/]) {
      expect(hayBoton(n)).toBeNull();
    }
    expect(resaltados("elegible")).toHaveLength(0);
    const acciones = await enviadas(sesion, () => user.click(boton("Canjear")));
    expect(acciones.map((x) => x.type)).toEqual(["TRADE_CARDS"]);
    // Tras canjear hay ejércitos por colocar y luego se sigue atacando.
    expect(["refuerzo", "ataque-menu"]).toContain(pasoEnPantalla());
    if (pasoEnPantalla() === "refuerzo") {
      await user.click(resaltados("elegible")[0] as HTMLElement);
      await user.click(boton("Todos aquí"));
      await user.click(boton("Confirmar"));
    }
    expect(pasoEnPantalla()).toBe("ataque-menu");
  });
});

describe("Partida II: defensa con relevo", () => {
  it("con `defender-chooses` el defensor elige sus dados tras la pantalla de relevo", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({
      humanos: 2,
      config: { defenderDice: "defender-chooses" },
    });
    mostrar();
    // Ambos humanos preparan; llega el primer turno de j1.
    const est = nuevoEstadoJugador();
    for (let i = 0; i < 400 && !hayBoton("Empezar"); i++)
      await jugarUnPaso(user, est, { ataquesPorTurno: 0 });
    expect(hayBoton("Empezar")).not.toBeNull();
    // El orden de turno es al azar: ataca quien tenga el turno y defiende el otro humano.
    const atq = estado(sesion).currentPlayer as string;
    const def = atq === "j1" ? "j2" : "j1";
    const nombreDe = (j: string) => NOMBRES[Number(j.slice(1)) - 1] as string;
    const [a, b] = parVecino(sesion, atq, def);
    estado(sesion).territories[a]!.armies = 30;
    estado(sesion).territories[b]!.armies = 40;
    remontar(); // el relevo vuelve a pedirse al montar la pantalla
    for (let i = 0; i < 40 && pasoEnPantalla() !== "ataque-menu"; i++) {
      await jugarUnPaso(user, est, { ataquesPorTurno: 0 });
    }
    expect(pasoEnPantalla()).toBe("ataque-menu");
    await elegirObjetivo(user, a, b);
    await user.click(boton("Tirar una vez"));
    // La tirada espera al defensor: pantalla de relevo (sin mapa ni controles de nadie).
    expect(estado(sesion).pendingDefense).not.toBeNull();
    const soy = boton(`Soy ${nombreDe(def)}`);
    expect(screen.queryByRole("group", { name: "Mapa" })).toBeNull();
    expect(hayBoton(/dado/)).toBeNull();
    await user.click(soy);
    expect(pasoEnPantalla()).toBe("defensa");
    expect(screen.getByRole("heading", { name: "Te atacan: elige tus dados" })).toBeInTheDocument();
    expect(screen.getByText(/con 3 dados/)).toBeInTheDocument();
    expect(boton("1 dado")).toBeEnabled();
    const acciones = await enviadas(sesion, () => user.click(boton("2 dados")), def);
    expect(acciones).toEqual([{ type: "DEFEND", dice: 2 }]);
    expect(estado(sesion).pendingDefense).toBeNull();
    // Vuelve el atacante (otra pantalla de relevo) y ve el resultado con las mismas opciones.
    await user.click(boton(`Soy ${nombreDe(atq)}`));
    expect(pasoEnPantalla()).toBe("ataque-opciones");
    expect(screen.getByText("Resultado de la tirada")).toBeInTheDocument();
    expect(boton("Tirar una vez")).toBeEnabled();
  });
});

describe("Partida II: carta robada con varios humanos", () => {
  it("«Robaste una carta» aparece antes del relevo, sin decir cuál, y el relevo no la muestra", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 2 });
    mostrar();
    const est = nuevoEstadoJugador();
    for (let i = 0; i < 400 && !hayBoton("Empezar"); i++) {
      await jugarUnPaso(user, est, { ataquesPorTurno: 0 });
    }
    const atq = estado(sesion).currentPlayer as string;
    const [a, b] = parVecino(sesion, atq);
    estado(sesion).territories[a]!.armies = 30;
    estado(sesion).territories[b]!.armies = 1;
    remontar();
    for (let i = 0; i < 40 && pasoEnPantalla() !== "ataque-menu"; i++) {
      await jugarUnPaso(user, est, { ataquesPorTurno: 0 });
    }
    await elegirObjetivo(user, a, b);
    await user.click(boton("Hasta ganar"));
    await user.click(boton("Mover"));
    await user.click(boton("Terminar turno"));
    // Primero el aviso del que acaba de jugar; sin mapa, sin cartas y sin el relevo todavía.
    expect(screen.getByRole("heading", { name: "Robaste una carta" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Mapa" })).toBeNull();
    expect(hayBoton(/^Soy /)).toBeNull();
    expect(document.body.textContent).not.toMatch(/Infantería|Caballería|Artillería|Comodín/);
    await user.click(boton("Entendido"));
    // Luego la pantalla de relevo del siguiente, que no menciona la carta.
    expect(hayBoton(/^Soy /) ?? hayBoton("Empezar")).not.toBeNull();
    expect(screen.queryByText(/Robaste/)).toBeNull();
  });
});

describe("Partida II: atajos de teclado = botones (SPEC-UX-001 §5.1)", () => {
  /** Quita el foco para que `Intro` y `Esc` los resuelva el atajo, no el botón enfocado. */
  const sinFoco = () => (document.activeElement as HTMLElement | null)?.blur();

  it("Intro hace el mismo envío que el botón principal en el ataque, la conquista y el mover", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 2) });
    const foto = fotografiar(sesion);

    // Tirar una vez: botón frente a Intro (mismo estado y mismo azar).
    await elegirObjetivo(user, a, b);
    const porBoton = await enviadas(sesion, () => user.click(boton("Tirar una vez")));
    const pasoBoton = pasoEnPantalla();
    restaurar(sesion, foto);
    remontar();
    await elegirObjetivo(user, a, b);
    sinFoco();
    const porTecla = await enviadas(sesion, () => user.keyboard("{Enter}"));
    expect(porTecla).toEqual(porBoton);
    expect(porTecla[0]?.type).toBe("ATTACK");
    expect(pasoEnPantalla()).toBe(pasoBoton);

    // Mover tras conquistar: botón frente a Intro.
    restaurar(sesion, foto);
    remontar();
    await elegirObjetivo(user, a, b);
    await user.click(boton("Hasta ganar"));
    expect(pasoEnPantalla()).toBe("conquista");
    const foto2 = fotografiar(sesion);
    const mover1 = await enviadas(sesion, () => user.click(boton("Mover")));
    restaurar(sesion, foto2);
    remontar();
    sinFoco();
    const mover2 = await enviadas(sesion, () => user.keyboard("{Enter}"));
    expect(mover2).toEqual(mover1);
    expect(mover2[0]?.type).toBe("MOVE_AFTER_CONQUEST");
    expect(pasoEnPantalla()).toBe("ataque-menu");

    // Mover tropas: Intro con «Mover tropas» (menú), luego «Mover» (cantidad).
    const foto3 = fotografiar(sesion);
    await user.click(boton("Mover tropas"));
    await user.click(resaltados("elegible")[0] as HTMLElement);
    await user.click(resaltados("objetivo")[0] as HTMLElement);
    const fort1 = await enviadas(sesion, () => user.click(boton("Mover")));
    restaurar(sesion, foto3);
    remontar();
    await user.click(boton("Mover tropas"));
    await user.click(resaltados("elegible")[0] as HTMLElement);
    await user.click(resaltados("objetivo")[0] as HTMLElement);
    sinFoco();
    const fort2 = await enviadas(sesion, () => user.keyboard("{Enter}"));
    expect(fort2).toEqual(fort1);
    expect(fort2[0]?.type).toBe("FORTIFY");
  });

  it("Esc = «Cancelar» en las opciones de ataque y en mover tropas; + y − ajustan el contador enfocado", async () => {
    const user = userEvent.setup();
    const { sesion, a, b } = await aMenuDeAtaque(user, {
      humanos: 1,
      preparar: armar(30, 5, true),
    });
    await elegirObjetivo(user, a, b);
    sinFoco();
    const espia = vi.spyOn(sesion, "enviar");
    await user.keyboard("{Escape}");
    expect(pasoEnPantalla()).toBe("ataque-menu");
    expect(espia).not.toHaveBeenCalled();
    espia.mockRestore();

    // Con el contador de «hasta quedarme» enfocado, + y − suman y restan 1.
    await elegirObjetivo(user, a, b);
    const ajuste = screen.getByRole("group", { name: "Ejércitos con los que parar" });
    within(ajuste).getByRole("button", { name: "Más" }).focus();
    await user.keyboard("+");
    expect(boton("Hasta quedarme con 4")).toBeInTheDocument();
    await user.keyboard("-");
    await user.keyboard("-");
    expect(boton("Hasta quedarme con 2")).toBeInTheDocument();
    sinFoco();
    await user.keyboard("{Escape}");
    expect(pasoEnPantalla()).toBe("ataque-menu");

    // Esc en mover tropas vuelve al menú.
    await user.click(boton("Mover tropas"));
    expect(pasoEnPantalla()).toBe("mover-origen");
    sinFoco();
    await user.keyboard("{Escape}");
    expect(pasoEnPantalla()).toBe("ataque-menu");
  });
});

describe("Partida II: sin teclado ni clic derecho (ADR-0025)", () => {
  function archivos(dir: string): string[] {
    return readdirSync(dir).flatMap((f) => {
      const ruta = join(dir, f);
      return statSync(ruta).isDirectory() ? archivos(ruta) : /\.(ts|tsx)$/.test(f) ? [ruta] : [];
    });
  }

  it("SPEC-UX-001 CA-3: ningún componente usa contextmenu, shiftKey ni teclado fuera de src/ui/atajos.ts", () => {
    const raiz = join(__dirname, "..", "..", "src");
    const prohibido =
      /contextmenu|onContextMenu|shiftKey|onKey(Down|Up|Press)|keydown|keyup|keypress/i;
    const culpables = archivos(raiz)
      .filter((f) => relative(raiz, f).split(sep).join("/") !== "ui/atajos.ts")
      .filter((f) => prohibido.test(readFileSync(f, "utf8")))
      .map((f) => relative(raiz, f));
    expect(culpables).toEqual([]);
  });
});

describe("Partida II: partidas completas con la interfaz", () => {
  it("un humano contra bots juega hasta GAME_OVER y se pasa a Resultados", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({
      humanos: 1,
      semilla: 5,
      modo: { type: "turn-limit", rounds: 3 },
    });
    mostrar();
    const traza: string[] = [];
    const pasos = await jugarHastaElFin(user, { ataquesPorTurno: 3, traza });
    expect(pasos).toBeGreaterThan(20);
    expect(useApp.getState().pantalla).toBe("resultados");
    expect(estado(sesion).status).toBe("GAME_OVER");
    expect(sesion.eventos().some((e) => e.type === "GAME_OVER")).toBe(true);
    // Atacó y terminó turnos solo con la interfaz.
    expect(traza.some((t) => t === "hasta-ganar" || t === "tirar")).toBe(true);
    expect(traza).toContain("terminar");
  });

  it("dos humanos y un bot, con relevo entre turnos, también llegan a Resultados", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({
      humanos: 2,
      semilla: 9,
      modo: { type: "turn-limit", rounds: 2 },
      config: { defenderDice: "defender-chooses" },
    });
    mostrar();
    const traza: string[] = [];
    await jugarHastaElFin(user, { ataquesPorTurno: 2, mover: true, traza });
    expect(useApp.getState().pantalla).toBe("resultados");
    expect(estado(sesion).status).toBe("GAME_OVER");
  }, 60_000); // con bots que reparten por fronteras hay más jugadas: más margen bajo carga
});

describe("Partida II: registro y avisos", () => {
  it("el Registro está plegado en celular, se despliega y cuenta lo que pasó (sin chat ni datos privados)", async () => {
    const user = userEvent.setup();
    const { a, b } = await aMenuDeAtaque(user, { humanos: 1, preparar: armar(30, 40) });
    await elegirObjetivo(user, a, b);
    await user.click(boton("Tirar una vez"));
    const plegable = screen.getByRole("button", { name: /^Registro/ });
    expect(plegable).toHaveAttribute("aria-expanded", "false");
    await user.click(plegable);
    expect(plegable).toHaveAttribute("aria-expanded", "true");
    const lista = within(screen.getByRole("region", { name: "Registro" })).getByRole("list");
    expect(within(lista).getAllByRole("listitem").length).toBeLessThanOrEqual(8);
    expect(lista.textContent).toMatch(/atacó a .*: \d(, \d)* – \d(, \d)*/);
    await user.click(plegable);
    expect(plegable).toHaveAttribute("aria-expanded", "false");
    expect(within(screen.getByRole("region", { name: "Registro" })).queryByRole("list")).toBeNull();
  });

  it("al continuar una partida en el inicio del turno no sale el aviso de colocaciones descartadas", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    await aInicioDeTurno(user);
    cleanup();
    useApp.setState({ restaurada: true });
    mostrar();
    expect(pasoEnPantalla()).toBe("inicio-turno");
    await user.click(boton("Empezar"));
    expect(screen.queryByText(/colocaciones sin confirmar/)).toBeNull();
  });
});
