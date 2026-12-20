import { useImperativeHandle } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Card, GameConfig, PlayerColor } from "@territorios/shared";
import { useApp } from "../../src/estado/app";
import type { SesionLocal } from "../../src/sesion/local/SesionLocal";
import { construirConfig } from "../../src/sesion/local/preparacion";
import { Partida } from "../../src/ui/partida/Partida";
import { BarraFase } from "../../src/ui/partida/BarraFase";
import { etapaDePaso } from "../../src/flujo/paso";
import type { Paso } from "../../src/flujo/tipos";

// El mapa real no tiene dibujo para `prueba`: se sustituye por un maquetado que ofrece un botón
// por territorio (con su resaltado, ejércitos y cambio pendiente) y registra las llamadas de la cámara.
const camara = vi.hoisted(() => ({
  acercar: vi.fn(),
  alejar: vi.fn(),
  vistaGeneral: vi.fn(),
}));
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
    useImperativeHandle(camaraRef, () => ({ ...camara, zoom: () => 1 }));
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
            data-color={e.color}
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

/** Crea la partida real sobre `prueba` y la deja en el almacén (como lo hace «Empezar»). */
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
  useApp.getState().empezar(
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
const boton = (nombre: string | RegExp) => screen.getByRole("button", { name: nombre });
const hayBoton = (nombre: string | RegExp) => screen.queryByRole("button", { name: nombre });
const elegibles = () => Array.from(document.querySelectorAll<HTMLElement>('[data-res="elegible"]'));

/** Pulsa «Soy …» si el relevo está activo; true si lo había. */
async function pasarRelevo(user: ReturnType<typeof userEvent.setup>): Promise<boolean> {
  const soy = hayBoton(/^Soy /);
  if (!soy) return false;
  await user.click(soy);
  return true;
}

/** Cuántos ejércitos faltan según el contador del panel. */
function faltan(): number {
  const c = document.querySelector(".contador strong");
  return Number(c?.textContent);
}

function carta(id: string, symbol: Card["symbol"], territory: string | null): Card {
  return { id, symbol, territory };
}

beforeEach(() => {
  localStorage.clear();
  useApp.setState({ pantalla: "partida", sesion: null, partida: null });
  camara.acercar.mockClear();
  camara.alejar.mockClear();
  camara.vistaGeneral.mockClear();
});

describe("Partida: preparación", () => {
  it("SPEC-UX-001 CA-3: se completa la preparación de 3 jugadores solo con toques", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 3, config: { territoryDistribution: "draft" } });
    mostrar();
    for (let i = 0; i < 300 && !hayBoton("Empezar"); i++) {
      if (await pasarRelevo(user)) continue;
      const reclamar = hayBoton(/^Reclamar/);
      if (reclamar !== null) {
        const libres = elegibles();
        expect(libres.length).toBeGreaterThan(0);
        await user.click(libres[0] as HTMLElement);
        await user.click(boton(/^Reclamar /));
        continue;
      }
      // Colocación inicial: un territorio propio, todos los ejércitos ahí y confirmar.
      await user.click(elegibles()[0] as HTMLElement);
      await user.click(boton("Todos aquí"));
      expect(faltan()).toBe(0);
      await user.click(boton("Confirmar"));
    }
    expect(hayBoton("Empezar")).not.toBeNull();
    const sesion = useApp.getState().sesion as SesionLocal;
    expect(sesion.estadoParaGuardar().status).toBe("IN_TURN");
  });
});

type Usuario = ReturnType<typeof userEvent.setup>;

/** Un turno de colocación inicial del humano que tiene el mando: un territorio, todos los ejércitos y confirmar. */
async function colocarInicial(user: Usuario) {
  await user.click(elegibles()[0] as HTMLElement);
  await user.click(boton("Todos aquí"));
  await user.click(boton("Confirmar"));
}

/**
 * Juega la preparación de quien tenga el mando hasta que aparezca el panel de inicio de turno
 * (o el canje obligatorio). Con bots, se espera a que terminen su parte.
 */
async function aInicioDeTurno(user: Usuario) {
  for (let i = 0; i < 300; i++) {
    if (hayBoton("Empezar") || hayBoton("Canjear")) return;
    if (await pasarRelevo(user)) continue;
    if (screen.queryByRole("heading", { name: "Coloca tus ejércitos iniciales" })) {
      await colocarInicial(user);
    } else {
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
    }
  }
  throw new Error("no se llegó al inicio de turno");
}

/** Hasta el panel de refuerzo del primer turno del humano (1 humano + 2 bots). */
async function aRefuerzo(user: Usuario) {
  await aInicioDeTurno(user);
  await user.click(boton("Empezar"));
  expect(screen.getByRole("heading", { name: "Refuerza tus territorios" })).toBeInTheDocument();
  (document.activeElement as HTMLElement | null)?.blur();
}

describe("Partida: refuerzo", () => {
  it("el refuerzo no permite pasar de los ejércitos disponibles y Confirmar solo aparece con 0 pendientes", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    mostrar();
    await aRefuerzo(user);
    const enviar = vi.spyOn(sesion, "enviar");
    const total = faltan();
    expect(total).toBeGreaterThan(0);
    expect(hayBoton(/^Confirmar/)).toBeNull();

    const objetivo = elegibles()[0] as HTMLElement;
    await user.click(objetivo);
    const mas = boton("Más");
    for (let i = 0; i < total + 3; i++) {
      await user.click(mas); // los toques de más sobre el botón deshabilitado no hacen nada
    }
    expect(faltan()).toBe(0);
    expect(mas).toBeDisabled();
    expect(boton("Todos aquí")).toBeDisabled();
    expect(objetivo.textContent).toMatch(new RegExp(`\\(\\+${total}\\)`));
    expect(hayBoton("Confirmar y atacar")).not.toBeNull();

    await user.click(boton("Menos"));
    expect(faltan()).toBe(1);
    expect(hayBoton(/^Confirmar/)).toBeNull();
    await user.click(boton("Más"));
    expect(enviar).not.toHaveBeenCalled(); // nada se envía hasta confirmar

    await user.click(boton("Confirmar y atacar"));
    const colocadas = enviar.mock.calls
      .map(([, a]) => a)
      .filter((a) => a.type === "PLACE")
      .reduce((s, a) => s + (a.type === "PLACE" ? a.count : 0), 0);
    expect(colocadas).toBe(total);
    expect(enviar.mock.calls.map(([, a]) => a.type).at(-1)).toBe("END_PHASE");
    expect(screen.getByText(/Ahora:/).textContent).toContain("Ataque");
  });

  it("Sugerir coloca la propuesta y Deshacer la quita", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    await aRefuerzo(user);
    await user.click(boton("Sugerir"));
    expect(faltan()).toBe(0);
    expect(hayBoton("Confirmar y atacar")).not.toBeNull();
    await user.click(boton("Deshacer"));
    expect(faltan()).toBeGreaterThan(0);
    expect(boton("Deshacer")).toBeDisabled();
  });

  it("en la colocación inicial, Confirmar solo aparece con 0 pendientes y no se puede pasar del total", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    expect(
      screen.getByRole("heading", { name: "Coloca tus ejércitos iniciales" }),
    ).toBeInTheDocument();
    const total = faltan();
    expect(hayBoton("Confirmar")).toBeNull();
    await user.click(elegibles()[0] as HTMLElement);
    for (let i = 0; i < total + 2; i++) await user.click(boton("Más"));
    expect(faltan()).toBe(0);
    expect(boton("Más")).toBeDisabled();
    expect(hayBoton("Confirmar")).not.toBeNull();
  });
});

describe("Partida: barra de fase (CA-5)", () => {
  const refuerzos = { territorios: 3, continentes: [], canje: 0, total: 3 };
  const pasos: [Paso, string, string][] = [
    [{ tipo: "reclamar" }, "Preparación", "Primer turno"],
    [{ tipo: "colocar-inicial", faltan: 2, neutrales: 0 }, "Preparación", "Primer turno"],
    [{ tipo: "elegir-cuartel" }, "Preparación", "Primer turno"],
    [{ tipo: "inicio-turno", refuerzos }, "Refuerzo", "Ataque"],
    [{ tipo: "canje", obligatorio: true }, "Refuerzo", "Ataque"],
    [{ tipo: "refuerzo", faltan: 2 }, "Refuerzo", "Ataque"],
    [{ tipo: "ataque-menu", puedeAtacar: true, puedeMover: true }, "Ataque", "Mover tropas"],
    [{ tipo: "ataque-origen" }, "Ataque", "Mover tropas"],
    [{ tipo: "defensa" }, "Ataque", "Mover tropas"],
    [{ tipo: "conquista", minimo: 1, maximo: 3 }, "Ataque", "Mover tropas"],
    [{ tipo: "mover-pregunta", puedeMover: true }, "Mover tropas", "Fin del turno"],
    [{ tipo: "mover-cantidad", origen: "a", destino: "b" }, "Mover tropas", "Fin del turno"],
    [{ tipo: "espera" }, "Turno de otro jugador", "Tu turno"],
    [{ tipo: "fin" }, "Fin de la partida", "Resultados"],
  ];

  it.each(pasos)(
    "SPEC-UX-001 CA-5: el paso %j muestra «%s» y después «%s»",
    (paso, actual, siguiente) => {
      render(<BarraFase etapa={etapaDePaso(paso)} estado="x" />);
      expect(screen.getByText(/Ahora:/).textContent).toBe(`Ahora: ${actual}`);
      expect(screen.getByText(/Después:/).textContent).toContain(siguiente);
      expect(screen.getByRole("list", { name: "Pasos del turno" }).children).toHaveLength(3);
    },
  );

  it("SPEC-UX-001 CA-5: la pantalla real marca el paso actual en la lista de pasos", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    expect(screen.getByText(/Ahora:/).textContent).toBe("Ahora: Preparación");
    expect(screen.getByText(/Después:/).textContent).toContain("Primer turno");
    expect(document.querySelector('[aria-current="step"]')).toBeNull();
    await aRefuerzo(user);
    expect(screen.getByText(/Ahora:/).textContent).toBe("Ahora: Refuerzo");
    expect(document.querySelector('[aria-current="step"]')?.textContent).toContain("Refuerzo");
    expect(screen.getByRole("status").textContent).toMatch(/te quedan \d+ ejércitos? por colocar/);
    await user.click(boton("Sugerir"));
    await user.click(boton("Confirmar y atacar"));
    expect(screen.getByText(/Ahora:/).textContent).toBe("Ahora: Ataque");
    expect(document.querySelector('[aria-current="step"]')?.textContent).toContain("Ataque");
    expect(screen.getByText(/Después:/).textContent).toContain("Mover tropas");
  });

  it("SPEC-UX-001 CA-5: tras confirmar la colocación, la barra dice que se espera a los demás", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    render(<Partida opcionesBots={{ sinPausa: true, pasos: 0 }} />);
    await colocarInicial(user);
    // Mientras los demás colocan, la barra muestra su fase (la preparación), no un texto aparte.
    expect(screen.getByText(/Ahora:/).textContent).toBe("Ahora: Preparación");
    expect(screen.queryByRole("button", { name: /Confirmar|Empezar/ })).toBeNull();
  });
});

/** Cambia a mano la mano de un jugador en la sesión real (solo para preparar escenarios). */
function darCartas(sesion: SesionLocal, jugador: string, cartas: Card[]) {
  (sesion.estadoParaGuardar().hands as Record<string, Card[]>)[jugador] = cartas;
}
const propios = (sesion: SesionLocal, j: string) =>
  Object.entries(sesion.estadoParaGuardar().territories)
    .filter(([, t]) => t.owner === j)
    .map(([id]) => id);

describe("Partida: canje de cartas", () => {
  it("SPEC-UX-001 §4.3: el canje obligatorio bloquea lo demás, viene preseleccionado y suma ejércitos", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    const [t1, t2, t3] = propios(sesion, "j1");
    darCartas(sesion, "j1", [
      carta("k1", "infantry", t1 as string),
      carta("k2", "infantry", t2 as string),
      carta("k3", "infantry", t3 as string),
      carta("k4", "cavalry", null),
      carta("k5", "wild", null),
    ]);
    mostrar();
    await aInicioDeTurno(user);
    // Obligatorio: nada de «Empezar», «Ahora no», refuerzo ni terminar turno.
    expect(screen.getByRole("heading", { name: "Canje de cartas" })).toBeInTheDocument();
    expect(screen.getAllByText(/debes canjear/).length).toBeGreaterThan(0);
    for (const n of [/Empezar/, /Ahora no/, /Confirmar/, /Continuar/, /Sugerir/]) {
      expect(hayBoton(n)).toBeNull();
    }
    // El mapa no ofrece nada que tocar mientras tanto.
    expect(elegibles()).toHaveLength(0);
    const canjear = boton("Canjear");
    expect(canjear).toBeEnabled();
    expect(document.querySelectorAll('.carta-juego[aria-pressed="true"]')).toHaveLength(3);
    // El bono +2 viene sugerido en uno de los territorios de las cartas.
    expect(screen.getByRole("group", { name: /Territorio con \+2/ })).toBeInTheDocument();
    expect(document.querySelectorAll('input[name="bono"]:checked')).toHaveLength(1);

    const enviar = vi.spyOn(sesion, "enviar");
    await user.click(canjear);
    const [, accion] = enviar.mock.calls[0] ?? [];
    expect(accion?.type).toBe("TRADE_CARDS");
    expect(accion?.type === "TRADE_CARDS" && accion.bonusTerritory).toBeTruthy();
    // Ya no es obligatorio (quedan 2 cartas): pasa al inicio del turno con el canje en el desglose.
    expect(await screen.findByRole("button", { name: "Empezar" })).toBeInTheDocument();
    expect(screen.getByText(/por canje/)).toBeInTheDocument();
  });

  it("un canje opcional ofrece «Ahora no», que lo cierra; «Canjear cartas» lo reabre", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    darCartas(sesion, "j1", [
      carta("k1", "infantry", null),
      carta("k2", "infantry", null),
      carta("k3", "infantry", null),
    ]);
    mostrar();
    await aInicioDeTurno(user);
    await user.click(boton("Empezar"));
    expect(screen.getByRole("heading", { name: "Canje de cartas" })).toBeInTheDocument();
    await user.click(boton("Ahora no"));
    expect(screen.getByRole("heading", { name: "Refuerza tus territorios" })).toBeInTheDocument();
    await user.click(boton("Canjear cartas"));
    expect(screen.getByRole("heading", { name: "Canje de cartas" })).toBeInTheDocument();
  });

  it("solo se puede canjear un grupo válido", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    darCartas(sesion, "j1", [
      carta("k1", "infantry", null),
      carta("k2", "infantry", null),
      carta("k3", "infantry", null),
      carta("k4", "cavalry", null),
    ]);
    mostrar();
    await aInicioDeTurno(user);
    await user.click(boton("Empezar"));
    const canjear = boton("Canjear");
    expect(canjear).toBeEnabled();
    await user.click(boton(/Caballería/)); // 3 infantería + 1: el cuarto no entra
    expect(document.querySelectorAll('.carta-juego[aria-pressed="true"]')).toHaveLength(3);
    await user.click(screen.getAllByRole("button", { name: /^Infantería/ })[0] as HTMLElement); // quita una → ahora 2 infantería, sin grupo válido
    expect(document.querySelectorAll('.carta-juego[aria-pressed="true"]')).toHaveLength(2);
    expect(canjear).toBeDisabled();
  });
});

describe("Partida: la carta de tu misión", () => {
  const carta = () => screen.queryByRole("dialog", { name: "Tu misión secreta" });

  it("sale una vez por persona, nunca con el relevo delante, y se guarda en la tira de avance", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 2, modo: { type: "secret-missions" } });
    (sesion.estadoParaGuardar() as unknown as { missions: Record<string, unknown> }).missions = {
      j1: { id: "m1", type: "occupy-territories", count: 13 },
      j2: { id: "m2", type: "occupy-territories", count: 17 },
    };
    const vistaRender = mostrar();
    expect(carta()).not.toBeInTheDocument(); // con el relevo delante no
    await pasarRelevo(user);
    expect(within(carta()!).getByText(/^Ocupa (13|17) territorios\.$/)).toBeInTheDocument();
    await user.click(boton("Entendido"));
    expect(carta()).not.toBeInTheDocument();
    expect(boton(/^Avance de tu objetivo/)).toBeInTheDocument();
    vistaRender.unmount();
    mostrar(); // al volver a entrar no se repite
    await pasarRelevo(user);
    expect(carta()).not.toBeInTheDocument();
  });
});

describe("Partida: información privada (CA-6, CA-2)", () => {
  /** 3 humanos, misiones secretas; cada uno con una carta y una misión inconfundibles. */
  function escenarioPrivado() {
    const sesion = crearPartida({ humanos: 3, modo: { type: "secret-missions" } });
    const st = sesion.estadoParaGuardar();
    darCartas(sesion, "j1", [carta("a1", "infantry", "n1")]);
    darCartas(sesion, "j2", [carta("b1", "cavalry", "s1")]);
    darCartas(sesion, "j3", [carta("c1", "artillery", "e1")]);
    (st as unknown as { missions: Record<string, unknown> }).missions = {
      j1: { id: "m1", type: "occupy-territories", count: 13 },
      j2: { id: "m2", type: "occupy-territories", count: 17 },
      j3: { id: "m3", type: "occupy-territories", count: 19 },
    };
    return sesion;
  }

  const PRIVADO: Record<string, { carta: string; mision: string }> = {
    Ana: { carta: "Infantería · Norte 1", mision: "Ocupa 13 territorios." },
    Luis: { carta: "Caballería · Sur 1", mision: "Ocupa 17 territorios." },
    Marta: { carta: "Artillería · Este 1", mision: "Ocupa 19 territorios." },
  };
  /** Nombre del jugador al que va dirigido el relevo que se ve. */
  const relevoDe = () =>
    /^Soy (.+)$/.exec(
      screen.getByRole("button", { name: /^Soy / }).textContent ?? "",
    )?.[1] as string;

  it("SPEC-UX-001 CA-6: mientras el relevo está activo el DOM no contiene cartas ni misión de nadie", async () => {
    const user = userEvent.setup();
    escenarioPrivado();
    mostrar();
    const sinPrivado = () => {
      const texto = document.body.textContent ?? "";
      for (const x of [
        /Infantería/,
        /Caballería/,
        /Artillería/,
        /Norte 1/,
        /Sur 1/,
        /Este 1/,
        /Ocupa \d+/,
        /\b1[379] territorios/,
      ]) {
        expect(texto).not.toMatch(x);
      }
      // Solo el botón del relevo; ni mapa ni paneles ni acciones.
      expect(screen.getAllByRole("button")).toHaveLength(1);
      expect(screen.queryByTestId("t-n1")).toBeNull();
      expect(screen.queryByRole("group", { name: "Mapa" })).toBeNull();
    };
    const vistos: string[] = [];
    for (let vuelta = 0; vuelta < 2; vuelta++) {
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      sinPrivado();
      const quien = relevoDe();
      vistos.push(quien);
      await user.click(boton(`Soy ${quien}`));
      const propio = PRIVADO[quien] as { carta: string; mision: string };
      // Quien tiene el mando ve SU carta y SU misión, y nada de las otras.
      await user.click(boton("Mis cartas"));
      expect(screen.getByLabelText(propio.carta)).toBeInTheDocument();
      for (const [otro, d] of Object.entries(PRIVADO)) {
        if (otro !== quien) expect(screen.queryByLabelText(d.carta)).toBeNull();
      }
      await user.click(boton("Misión"));
      expect(screen.getByText(propio.mision)).toBeInTheDocument();
      for (const [otro, d] of Object.entries(PRIVADO)) {
        if (otro !== quien) expect(screen.queryByText(d.mision)).toBeNull();
      }
      await user.click(boton("Cerrar"));
      await colocarInicial(user); // confirma y pasa al siguiente: vuelve el relevo
    }
    expect(new Set(vistos).size).toBe(2);
  });

  it("SPEC-UX-001 CA-2: durante el relevo nadie puede actuar (ni con botones ni con el teclado)", async () => {
    const user = userEvent.setup();
    const sesion = escenarioPrivado();
    const enviar = vi.spyOn(sesion, "enviar");
    mostrar();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Enter}{Escape}z+- ");
    expect(enviar).not.toHaveBeenCalled();
    expect(camara.acercar).not.toHaveBeenCalled();
    expect(camara.vistaGeneral).not.toHaveBeenCalled();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("con un solo humano el relevo nunca aparece y ve sus cartas aunque juegue un bot", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    darCartas(sesion, "j1", [carta("a1", "infantry", "n1")]);
    render(<Partida opcionesBots={{ sinPausa: true, pasos: 0 }} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(hayBoton(/^Soy /)).toBeNull();
    await user.click(boton("Mis cartas"));
    expect(screen.getByLabelText("Infantería · Norte 1")).toBeInTheDocument();
  });

  it("con varios humanos, mientras juega un bot no se muestran cartas ni misión", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 2 });
    darCartas(sesion, "j1", [carta("a1", "infantry", "n1")]);
    render(<Partida opcionesBots={{ sinPausa: true, pasos: 0 }} />);
    await user.click(boton(/^Soy /));
    await colocarInicial(user);
    await user.click(boton(/^Soy /));
    await colocarInicial(user); // el bot aún no ha confirmado (pasos: 0): nadie humano decide
    await user.click(boton("Mis cartas"));
    expect(screen.queryByText(/Infantería/)).toBeNull();
    expect(screen.getByText(/se muestran cuando te toca jugar/)).toBeInTheDocument();
  });
});

describe("Partida: atajos de teclado (SPEC-UX-001 §5.1)", () => {
  /** Lo que la sesión recibe al colocar todo con «Sugerir» y confirmar, por botón o con `Intro`. */
  async function confirmarCon(como: "boton" | "intro") {
    localStorage.clear();
    useApp.setState({ pantalla: "partida", sesion: null, partida: null });
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1, semilla: 23 });
    const r = mostrar();
    await aRefuerzo(user);
    await user.click(boton("Sugerir"));
    (document.activeElement as HTMLElement | null)?.blur();
    const enviar = vi.spyOn(sesion, "enviar");
    if (como === "boton") await user.click(boton("Confirmar y atacar"));
    else await user.keyboard("{Enter}");
    const llamadas = enviar.mock.calls.map(([j, a]) => [j, a]);
    r.unmount();
    return llamadas;
  }

  it("Intro produce el mismo envío que el botón principal (Confirmar y atacar)", async () => {
    const conBoton = await confirmarCon("boton");
    const conIntro = await confirmarCon("intro");
    expect(conBoton.length).toBeGreaterThan(1);
    expect(conIntro).toEqual(conBoton);
  });

  it("Intro con «Confirmar y atacar» enfocado con el teclado no hace doble acción (sin blur)", async () => {
    const referencia = await confirmarCon("boton");
    localStorage.clear();
    useApp.setState({ pantalla: "partida", sesion: null, partida: null });
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1, semilla: 23 });
    mostrar();
    await aRefuerzo(user);
    await user.click(boton("Sugerir"));
    boton("Confirmar y atacar").focus(); // foco de teclado, sin soltarlo
    const enviar = vi.spyOn(sesion, "enviar");
    await user.keyboard("{Enter}");
    expect(enviar.mock.calls.map(([j, a]) => [j, a])).toEqual(referencia);
  });

  it("Intro repite «Empezar» y «Canjear»", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    darCartas(sesion, "j1", [
      carta("k1", "infantry", null),
      carta("k2", "infantry", null),
      carta("k3", "infantry", null),
    ]);
    mostrar();
    await aInicioDeTurno(user);
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Enter}"); // Empezar
    expect(screen.getByRole("heading", { name: "Canje de cartas" })).toBeInTheDocument();
    const enviar = vi.spyOn(sesion, "enviar");
    await user.keyboard("{Enter}"); // Canjear
    expect(enviar.mock.calls[0]?.[1].type).toBe("TRADE_CARDS");
  });

  it("Z hace lo mismo que Deshacer", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    await aRefuerzo(user);
    const total = faltan();
    await user.click(elegibles()[0] as HTMLElement);
    await user.click(boton("Más"));
    await user.click(boton("Más"));
    await user.click(boton("Deshacer"));
    expect(faltan()).toBe(total - 1);
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("z");
    expect(faltan()).toBe(total);
  });

  it("Esc cierra el panel abierto, el canje opcional («Ahora no») y quita la selección", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    darCartas(sesion, "j1", [
      carta("k1", "infantry", null),
      carta("k2", "infantry", null),
      carta("k3", "infantry", null),
    ]);
    mostrar();
    await aInicioDeTurno(user);
    await user.click(boton("Empezar"));
    (document.activeElement as HTMLElement | null)?.blur();
    await user.click(boton("Mis cartas"));
    expect(boton("Mis cartas")).toHaveAttribute("aria-pressed", "true");
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Escape}");
    expect(boton("Mis cartas")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("heading", { name: "Canje de cartas" })).toBeInTheDocument();
    await user.keyboard("{Escape}"); // = Ahora no
    expect(screen.getByRole("heading", { name: "Refuerza tus territorios" })).toBeInTheDocument();
    await user.click(elegibles()[0] as HTMLElement);
    expect(hayBoton("Quitar selección")).not.toBeNull();
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Escape}"); // = Quitar selección
    expect(hayBoton("Quitar selección")).toBeNull();
  });

  it("+, − y Espacio mueven la cámara; con un contador enfocado, + y − suman y restan 1", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    await aRefuerzo(user);
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("+");
    expect(camara.acercar).toHaveBeenCalledTimes(1);
    await user.keyboard("-");
    expect(camara.alejar).toHaveBeenCalledTimes(1);
    await user.keyboard(" ");
    expect(camara.vistaGeneral).toHaveBeenCalledTimes(1);

    const total = faltan();
    await user.click(elegibles()[0] as HTMLElement);
    boton("Más").focus(); // foco dentro del contador
    await user.keyboard("+");
    expect(faltan()).toBe(total - 1);
    await user.keyboard("-");
    expect(faltan()).toBe(total);
    expect(camara.acercar).toHaveBeenCalledTimes(1);
    expect(camara.alejar).toHaveBeenCalledTimes(1);
  });

  it("no actúan con un campo de texto enfocado", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    mostrar();
    await aRefuerzo(user);
    await user.click(boton("Sugerir"));
    const enviar = vi.spyOn(sesion, "enviar");
    const campo = document.createElement("input");
    campo.type = "text";
    document.body.appendChild(campo);
    campo.focus();
    await user.keyboard("{Enter}+- z{Escape}");
    expect(campo.value).toBe("+- z");
    expect(enviar).not.toHaveBeenCalled();
    expect(camara.acercar).not.toHaveBeenCalled();
    expect(camara.alejar).not.toHaveBeenCalled();
    expect(camara.vistaGeneral).not.toHaveBeenCalled();
    expect(faltan()).toBe(0); // Z no deshizo la sugerencia
    campo.remove();
  });
});

describe("Partida: ficha, estructura y fin", () => {
  it("tocar un territorio sin acción en curso no abre ninguna ficha emergente", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    mostrar();
    await aInicioDeTurno(user);
    await user.click(screen.getByTestId("t-n1"));
    expect(screen.queryByRole("region", { name: /^Ficha de / })).toBeNull();
  });

  it("cada pantalla tiene un solo <h1>, también durante el relevo", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 2 });
    mostrar();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    await user.click(boton(/^Soy /));
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("al terminar la partida navega a Resultados", async () => {
    crearPartida({ humanos: 0 }); // solo bots: llegan hasta el final
    mostrar();
    await waitFor(() => expect(useApp.getState().pantalla).toBe("resultados"), { timeout: 20000 });
  }, 30000);

  it("sin partida en curso ofrece volver al inicio", async () => {
    const user = userEvent.setup();
    render(<Partida />);
    await user.click(boton("Volver al inicio"));
    expect(useApp.getState().pantalla).toBe("inicio");
  });
});

describe("Partida: avisos y turno de un bot", () => {
  it("si fallan los bots avisa con role=alert y ofrece «Volver al inicio»", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 1 });
    vi.spyOn(sesion, "jugarBots").mockRejectedValue(new Error("bot roto"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mostrar();
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toMatch(/bots dejaron de jugar/);
    await user.click(within(alerta).getByRole("button", { name: "Volver al inicio" }));
    expect(useApp.getState().pantalla).toBe("inicio");
    log.mockRestore();
  });

  it("al «Continuar» en una colocación avisa una sola vez de que lo pendiente se descartó", async () => {
    const user = userEvent.setup();
    crearPartida({ humanos: 1 });
    useApp.getState().continuar(); // recarga: la sesión guardada, sin EstadoUI
    const r = mostrar();
    expect(screen.getByText("Las colocaciones sin confirmar se descartaron.")).toBeInTheDocument();
    const aviso = screen.getByText("Las colocaciones sin confirmar se descartaron.")
      .parentElement as HTMLElement;
    await user.click(within(aviso).getByRole("button", { name: "Cerrar" }));
    expect(screen.queryByText(/se descartaron/)).toBeNull();
    r.unmount();
    mostrar(); // volver a montar la pantalla no repite el aviso
    expect(screen.queryByText(/se descartaron/)).toBeNull();
  });

  it("una partida nueva no muestra el aviso de recarga", () => {
    crearPartida({ humanos: 1 });
    mostrar();
    expect(screen.queryByText(/se descartaron/)).toBeNull();
  });

  it("SPEC-UX-001 CA-2: durante el turno de un bot nadie actúa (ni botones ni atajos)", async () => {
    const user = userEvent.setup();
    // Una semilla en la que el primer turno sea de un bot.
    let sesion: SesionLocal | null = null;
    for (let semilla = 1; semilla < 60 && sesion === null; semilla++) {
      const s = crearPartida({ humanos: 1, semilla });
      const v = s.vista("j1");
      const colocar = v.colocacion?.propios ?? 0;
      const t = v.acciones.find((a) => a.type === "PLACE");
      if (t?.type === "PLACE")
        s.enviar("j1", { type: "PLACE", territory: t.territory, count: colocar });
      s.enviar("j1", { type: "CONFIRM_PLACEMENT" });
      // Los bots confirman su colocación jugada a jugada; se paran al empezar el primer turno.
      for (let i = 0; i < 100 && s.estadoParaGuardar().status === "SETUP_PLACE"; i++) {
        await s.jugarBots({ sinPausa: true, pasos: 1 });
      }
      if (s.estadoParaGuardar().status === "IN_TURN" && s.quienDecide().every((j) => j !== "j1"))
        sesion = s;
    }
    expect(sesion).not.toBeNull();
    const enviar = vi.spyOn(sesion as SesionLocal, "enviar");
    render(<Partida opcionesBots={{ sinPausa: true, pasos: 0 }} />);
    // Solo la navegación (Jugadores, Mis cartas, Salir): ningún botón de acción.
    expect(screen.getAllByRole("button").map((b) => b.textContent)).not.toEqual(
      expect.arrayContaining(["Empezar"]),
    );
    expect(hayBoton(/Empezar|Confirmar|Continuar|Sugerir|Deshacer|Canjear/)).toBeNull();
    // Los territorios solo abren su ficha (no hay resaltados que tocar).
    expect(elegibles()).toHaveLength(0);
    await user.click(screen.getByTestId("t-n1"));
    (document.activeElement as HTMLElement | null)?.blur();
    await user.keyboard("{Enter}z{Escape}");
    expect(enviar).not.toHaveBeenCalled();
  });
});

describe("Partida: colocación simultánea oculta lo de los demás", () => {
  it("tras confirmar A, la vista de B no contiene lo colocado por A y la pantalla no lo pinta", async () => {
    const user = userEvent.setup();
    const sesion = crearPartida({ humanos: 2 });
    mostrar();
    const quien = (screen.getByRole("button", { name: /^Soy / }).textContent ?? "").replace(
      "Soy ",
      "",
    );
    const idA = quien === "Ana" ? "j1" : "j2";
    const idB = idA === "j1" ? "j2" : "j1";
    await user.click(boton(/^Soy /));
    const objetivo = elegibles()[0] as HTMLElement;
    const idT = objetivo.dataset.testid?.slice(2) as string;
    const antes = sesion.vista(idB).publico.territories[idT]?.armies;
    await colocarInicial(user);
    // La vista de B no refleja lo de A (ni en el estado público ni en lo que pinta la pantalla).
    expect(sesion.vista(idB).publico.territories[idT]?.armies).toBe(antes);
    await user.click(boton(/^Soy /));
    const texto = screen.getByTestId(`t-${idT}`).textContent;
    expect(texto).toBe(`${idT}: ${antes}`);
  });
});
