// La pantalla de partida con `SesionRemota` sobre el servidor falso (Fase 2, Tarea 8): sin relevo,
// cartas y misión solo del asiento propio, espectador, «Espera a…», plazo, avisos de red fuera
// del mapa y los pendientes de la Fase 1 (D11: «Robaste una carta» solo al dueño de la mano).
import { useImperativeHandle } from "react";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyPreset, createRng, nextActors } from "@territorios/shared";
import type { GameConfig, GameEvent } from "@territorios/shared";
import { App } from "../../src/App";
import { useApp } from "../../src/estado/app";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { ServidorFalso } from "../sesion/servidor-falso";

vi.mock("../../src/mapa/MapView", () => ({
  MapView: ({
    estado,
    onToque,
    camaraRef,
  }: {
    estado: Record<string, { ejercitos: number; resaltado?: string }>;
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
        {Object.entries(estado).map(([id, e]) => (
          <button key={id} type="button" data-testid={`t-${id}`} onClick={() => onToque(id)}>
            {`${id}: ${e.ejercitos}`}
          </button>
        ))}
      </div>
    );
  },
}));

const CONFIG: GameConfig = applyPreset(
  {
    preset: "official-2016",
    mapId: "clasico",
    maxPlayers: 6,
    mode: { type: "secret-missions" },
    territoryDistribution: "random",
    initialPlacement: "one-by-one",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "official-2016",
);
const NOMBRES = ["Ana", "Beto", "Carla"];

/**
 * Una partida de 3 jugadores. Por defecto ya pasó la preparación (turno de uno solo, con misiones
 * repartidas); con `enPreparacion` se queda colocando los ejércitos iniciales.
 */
function servidor(opciones: { enPreparacion?: boolean } = {}) {
  const s = new ServidorFalso({ config: CONFIG, jugadores: 3, semilla: 11, nombres: NOMBRES });
  if (opciones.enPreparacion) return s;
  const rng = createRng(5);
  for (let i = 0; s.state.status !== "IN_TURN" && i < 1000; i++) {
    s.jugarBot(nextActors(s.state)[0] as string, rng);
  }
  expect(s.state.status).toBe("IN_TURN");
  return s;
}

/** Monta la partida del asiento `yo` (null = espectador) pasando por el store, como hace el lobby. */
function montar(s: ServidorFalso, yo: string | null, opciones: { reentrada?: boolean } = {}) {
  const sesion = new SesionRemota({
    conectar: s.puente(yo),
    reloj: () => s.reloj,
  });
  useApp.getState().usarSalaEnLinea("ABC234", { nombre: "X", sesion, ...opciones });
  expect(useApp.getState().entrarAPartidaEnLinea()).toBe(true);
  const vista = render(<App />);
  return { sesion, ...vista };
}

/** Un asiento al que no le toca (en la colocación uno por uno decide uno solo). */
function sinTurno(s: ServidorFalso): string {
  const quien = new SesionRemota({ conectar: s.puente("j1") }).quienDecide();
  s.clientes.pop();
  return ["j1", "j2", "j3"].find((id) => !quien.includes(id)) as string;
}
function conTurno(s: ServidorFalso): string {
  const quien = new SesionRemota({ conectar: s.puente("j1") }).quienDecide();
  s.clientes.pop();
  return quien[0] as string;
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useApp.setState({ pantalla: "inicio", sesion: null, partida: null, sala: null });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Partida en línea", () => {
  it("no hay pantalla de relevo y `local` es mi asiento", () => {
    const s = servidor();
    const yo = sinTurno(s);
    montar(s, yo);
    expect(useApp.getState().partida?.local).toBe(yo);
    expect(screen.queryByRole("button", { name: /^Soy / })).toBeNull();
    expect(screen.getByRole("group", { name: "Mapa" })).toBeInTheDocument();
  });

  it("el jugador sin turno ve todo, con la tarjeta de turno ajeno y sin controles de juego", () => {
    const s = servidor();
    const yo = sinTurno(s);
    const quien = s.state.players[conTurno(s)]?.name as string;
    montar(s, yo);
    expect(screen.getByText(`Turno de ${quien}`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Confirmar|Reclamar|Colocar/ })).toBeNull();
    // ve el mapa, el registro y los jugadores
    expect(screen.getByRole("group", { name: "Mapa" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Registro" })).toBeInTheDocument();
  });

  it("«Mis cartas» y «Misión» muestran lo del asiento propio, no lo de otros", async () => {
    const s = servidor();
    const yo = sinTurno(s);
    montar(s, yo);
    await userEvent.click(screen.getByRole("button", { name: "Misión" }));
    expect(s.state.missions?.[yo]).toBeDefined();
    const propia = screen.getByRole("region", { name: "Misión" });
    expect(propia.textContent).toMatch(/Conquista |Ocupa \d|Elimina a /);
    const sesion = useApp.getState().sesion as SesionRemota;
    expect(sesion.vista(yo).mision).toEqual(s.state.missions?.[yo]);
    // la sesión no entrega la misión de ningún otro asiento y el panel muestra una sola
    for (const otro of ["j1", "j2", "j3"].filter((id) => id !== yo)) {
      expect(s.state.missions?.[otro]).toBeDefined();
      expect(sesion.vista(otro).mision).toBeNull();
    }
    expect(screen.getAllByRole("region", { name: "Misión" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Mis cartas" }));
    expect(screen.getByRole("region", { name: /cartas/i })).toBeInTheDocument();
  });

  it("un espectador ve el mapa y el registro con «Mirando como espectador» y sin panel de acciones", async () => {
    const s = servidor();
    montar(s, null);
    expect(useApp.getState().partida?.local).toBe("");
    expect(screen.getAllByText("Mirando como espectador").length).toBeGreaterThan(0);
    expect(screen.getByRole("group", { name: "Mapa" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Registro" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Confirmar|Reclamar|Empezar|Colocar/ })).toBeNull();
    expect(document.querySelector(".panel-acciones")).toBeNull();
  });

  it("el DOM de un espectador no contiene cartas ni misión de nadie", async () => {
    const s = servidor();
    montar(s, null);
    expect(screen.queryByRole("button", { name: "Mis cartas" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Misión" })).toBeNull();
    // abrir los paneles que sí tiene no cambia nada
    await userEvent.click(screen.getByRole("button", { name: "Jugadores" }));
    const texto = document.body.textContent ?? "";
    expect(texto).not.toMatch(/Infantería|Caballería|Artillería|Comodín/);
    expect(texto).not.toMatch(/Conquista |Ocupa \d|Elimina a /);
    expect(screen.queryByText(/Tus cartas/)).toBeNull();
    // la sesión tampoco le entrega nada privado
    const v = useApp.getState().sesion?.vista("");
    expect(v?.mano).toEqual([]);
    expect(v?.mision).toBeNull();
  });
});

describe("Partida en línea: ventana «Jugadores» automática", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("se cierra aunque el turno empiece mientras está abierta", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", (media: string) => ({
      matches: false,
      media,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const s = servidor({ enPreparacion: true });
    montar(s, sinTurno(s));
    // Al cerrarse, el contenido sigue montado dentro del cajón: lo que cuenta es que no esté abierto.
    const abierta = () => document.querySelector(".partida-lateral.ventana-jugadores");
    act(() => void vi.advanceTimersByTime(500));
    expect(abierta()).not.toBeNull();
    act(() => s.mutarPublico((st) => ({ ...st, status: "IN_TURN" })));
    act(() => void vi.advanceTimersByTime(5000));
    expect(abierta()).toBeNull();
  });
});

describe("Partida en línea: jugador eliminado", () => {
  /** Beto (o quien sea) pierde todo a manos de `por`. */
  const eliminar = (s: ServidorFalso, id: string, por: string) => {
    act(() => {
      s.mutarPublico((st) => ({
        ...st,
        players: { ...st.players, [id]: { ...st.players[id]!, eliminated: true } },
      }));
      s.inyectarEventos([{ type: "PLAYER_ELIMINATED", player: id, by: por, cardsTransferred: 2 }]);
    });
  };

  it("al eliminado se le avisa y puede seguir mirando", () => {
    vi.useFakeTimers();
    const s = servidor();
    const yo = sinTurno(s);
    const por = conTurno(s);
    montar(s, yo);
    eliminar(s, yo, por);
    expect(screen.getByText("Has sido eliminado")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(3000));
    const ventana = screen.getByRole("dialog", { name: "Has sido eliminado" });
    act(() => within(ventana).getByRole("button", { name: "Seguir mirando" }).click());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(/sigues mirando/)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Mapa" })).toBeInTheDocument();
  });

  it("los demás ven el cartel, sin ventana, y no se repite", () => {
    vi.useFakeTimers();
    const s = servidor();
    const por = conTurno(s);
    const caido = sinTurno(s);
    const yo = ["j1", "j2", "j3"].find((id) => id !== por && id !== caido) as string;
    montar(s, yo);
    eliminar(s, caido, por);
    const texto = `${s.state.players[caido]?.name} ha sido eliminado`;
    expect(screen.getByText(texto)).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(3000));
    expect(screen.queryByText(texto)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Partida en línea: votación sobre un ausente (ADR-0031)", () => {
  const abrir = (s: ServidorFalso, ausente: string) =>
    act(() =>
      s.mutarPublico((st) => ({
        ...st,
        players: {
          ...st.players,
          [ausente]: { ...st.players[ausente]!, connection: "reconnecting" },
        },
        absences: { [ausente]: { deadline: s.reloj + 15_000, votes: {} } },
      })),
    );

  it("los conectados votan aunque no sea su turno, y la tarjeta se quita al decidir", async () => {
    const s = servidor();
    const yo = sinTurno(s);
    const ausente = conTurno(s);
    const { sesion } = montar(s, yo);
    const enviar = vi.spyOn(sesion, "enviar");
    expect(screen.queryByRole("region", { name: /^Votación/ })).toBeNull();
    abrir(s, ausente);
    const nombre = s.state.players[ausente]?.name as string;
    const tarjeta = screen.getByRole("region", { name: `Votación sobre ${nombre}` });
    expect(tarjeta).toHaveTextContent("15 s");
    await userEvent.click(within(tarjeta).getByRole("button", { name: /Que juegue un bot/ }));
    expect(enviar).toHaveBeenCalledWith(yo, {
      type: "VOTE_ABSENT",
      player: ausente,
      choice: "bot",
    });
    expect(enviar.mock.results[0]?.value).toMatchObject({ ok: true });
    act(() => {
      s.mutarPublico((st) => ({
        ...st,
        absences: {},
        players: { ...st.players, [ausente]: { ...st.players[ausente]!, substitute: "bot" } },
      }));
      s.inyectarEventos([{ type: "PLAYER_SUBSTITUTED", player: ausente, by: "bot" }]);
    });
    expect(screen.queryByRole("region", { name: /^Votación/ })).toBeNull();
    expect(screen.getAllByText(`Un bot juega por ${nombre} hasta que vuelva.`)).not.toHaveLength(0);
  });

  it("un espectador la ve pero no puede votar", () => {
    const s = servidor();
    montar(s, null);
    abrir(s, conTurno(s));
    const tarjeta = screen.getByRole("region", { name: /^Votación/ });
    for (const b of within(tarjeta).getAllByRole("button")) expect(b).toBeDisabled();
  });
});

describe("Partida en línea: plazo", () => {
  it("muestra la cuenta atrás con el reloj del servidor y baja cada segundo", () => {
    vi.useFakeTimers();
    const s = servidor();
    s.mutarPublico((st) => ({ ...st, turnDeadline: s.reloj + 65_000 }));
    montar(s, sinTurno(s));
    expect(screen.getByRole("timer")).toHaveTextContent("Plazo: 1:05");
    s.reloj += 3000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("timer")).toHaveTextContent("Plazo: 1:02");
    s.reloj += 60_000;
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByRole("timer")).toHaveTextContent("Plazo: 0:02");
    expect(screen.getByRole("timer")).toHaveClass("urgente");
  });

  it("sin límite de tiempo no hay plazo", () => {
    const s = servidor();
    montar(s, sinTurno(s));
    expect(screen.queryByRole("timer")).toBeNull();
  });
});

describe("Partida en línea: «Robaste una carta» (D11)", () => {
  const robo = (player: string): GameEvent => ({ type: "CARD_AWARDED", player });

  it("al dueño de la mano le sale «Robaste una carta» en el panel y en el registro", async () => {
    const s = servidor();
    const yo = sinTurno(s);
    montar(s, yo);
    expect(screen.queryByText("Robaste una carta.")).toBeNull();
    act(() => s.inyectarEventos([robo(yo)]));
    expect(screen.getAllByText("Robaste una carta.")).toHaveLength(1); // el aviso del panel
    await userEvent.click(screen.getByRole("button", { name: /^Registro/ }));
    expect(screen.getAllByText("Robaste una carta.")).toHaveLength(2); // y la línea del registro
  });

  it("a los demás les sale «Beto robó una carta» en el registro y ningún aviso propio", async () => {
    const s = servidor();
    const yo = sinTurno(s);
    const otro = ["j1", "j2", "j3"].find((id) => id !== yo) as string;
    montar(s, yo);
    act(() => s.inyectarEventos([robo(otro)]));
    await userEvent.click(screen.getByRole("button", { name: /^Registro/ }));
    const nombre = s.state.players[otro]?.name;
    expect(
      within(screen.getByRole("region", { name: "Registro" })).getByText(
        `${nombre} robó una carta.`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("Robaste una carta.")).toBeNull();
  });

  it("sin duplicados al reconectar: un sync no repite el aviso ni el registro", async () => {
    const s = servidor();
    const yo = sinTurno(s);
    const { sesion } = montar(s, yo);
    const cliente = s.clientes[s.clientes.length - 1] as (typeof s.clientes)[number];
    act(() => s.inyectarEventos([robo(yo)]));
    expect(screen.getAllByText("Robaste una carta.")).toHaveLength(1);
    act(() => s.caer(cliente));
    act(() => s.volver(cliente));
    expect(sesion.eventos()).toHaveLength(1); // el mismo estado: el registro se conserva…
    expect(screen.getAllByText("Robaste una carta.")).toHaveLength(1); // …pero no se repite el aviso
    await userEvent.click(screen.getByRole("button", { name: /^Registro/ }));
    expect(screen.getAllByText("Robaste una carta.")).toHaveLength(2); // aviso + una línea
    // un robo posterior sí cuenta, una sola vez
    act(() => s.inyectarEventos([robo(yo)]));
    expect(screen.getAllByText("Robaste una carta.")).toHaveLength(3); // aviso + dos líneas
  });

  it("no se ve la pantalla intermedia de relevo para el aviso (cada dispositivo es un solo jugador)", () => {
    const s = servidor();
    const yo = sinTurno(s);
    montar(s, yo);
    act(() => s.inyectarEventos([robo(yo)]));
    expect(screen.queryByRole("button", { name: "Entendido" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Fin de tu turno" })).toBeNull();
  });
});

describe("Partida en línea: D11 con 3 sesiones remotas sobre la misma sala", () => {
  it("el dueño ve «Robaste una carta» y los otros dos «Ana robó una carta», sin duplicados al reconectar", async () => {
    const s = servidor();
    const sesiones = ["j1", "j2", "j3"].map(
      (id) => new SesionRemota({ conectar: s.puente(id), reloj: () => s.reloj }),
    );
    const mostrar = (i: number) => {
      cleanup();
      useApp.setState({ pantalla: "inicio", sesion: null, partida: null, sala: null });
      useApp
        .getState()
        .usarSalaEnLinea("ABC234", { nombre: "X", sesion: sesiones[i] as SesionRemota });
      expect(useApp.getState().entrarAPartidaEnLinea()).toBe(true);
      render(<App />);
    };
    mostrar(0); // Ana, la dueña de la mano
    act(() => s.inyectarEventos([{ type: "CARD_AWARDED", player: "j1" }]));
    expect(screen.queryAllByText("Robaste una carta.").length).toBeGreaterThan(0);
    expect(screen.queryByText("Ana robó una carta.")).toBeNull();
    for (const i of [1, 2]) {
      mostrar(i);
      await userEvent.click(screen.getByRole("button", { name: /^Registro/ }));
      expect(screen.getByText("Ana robó una carta.")).toBeInTheDocument();
      expect(screen.queryByText("Robaste una carta.")).toBeNull();
    }
    // reconexión del segundo: el registro no repite la línea ni aparece el aviso
    const c = s.clientes[1] as (typeof s.clientes)[number];
    mostrar(1);
    act(() => s.caer(c));
    act(() => s.volver(c));
    expect(screen.queryByText("Robaste una carta.")).toBeNull();
    expect(screen.queryAllByText("Ana robó una carta.").length).toBeLessThanOrEqual(1);
  });
});

describe("Partida en línea: avisos de red (AvisoRed)", () => {
  it("«Reconectando…» va fuera del mapa y del panel de acciones, y el panel sigue a la vista", () => {
    const s = servidor();
    const yo = sinTurno(s);
    montar(s, yo);
    const cliente = s.clientes[s.clientes.length - 1] as (typeof s.clientes)[number];
    act(() => s.caer(cliente));
    const aviso = screen.getByText("Se perdió la conexión. Reconectando…");
    const app = document.querySelector(".app") as HTMLElement;
    expect(app.classList.contains("app-partida")).toBe(true);
    expect(aviso.closest(".partida-mapa")).toBeNull();
    expect(aviso.closest(".partida-inferior")).toBeNull();
    expect(aviso.closest("main")).toBeNull(); // es una fila propia sobre la pantalla de partida
    // el panel de acciones sigue ahí
    expect(screen.getByRole("group", { name: "Mapa" })).toBeInTheDocument();
    act(() => s.volver(cliente));
    expect(screen.queryByText("Se perdió la conexión. Reconectando…")).toBeNull();
  });

  it("si el asiento se abre en otra pestaña (4009) lo dice y ofrece volver al inicio", () => {
    const s = servidor();
    const yo = sinTurno(s);
    const sesion = new SesionRemota({
      conectar: (oyentes) => {
        const e = s.puente(yo)(oyentes);
        return e;
      },
    });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "X", sesion });
    useApp.getState().entrarAPartidaEnLinea();
    render(<App />);
    const cliente = s.clientes[s.clientes.length - 1] as (typeof s.clientes)[number];
    act(() =>
      cliente.oyentes?.estado("caida", {
        causa: "reemplazada",
        codigo: 4009,
        mensaje:
          "Tu asiento se abrió en otro dispositivo o pestaña. Recarga la página para volver aquí.",
      }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Tu asiento se abrió en otro dispositivo o pestaña.",
    );
    expect(screen.getByRole("button", { name: "Volver al inicio" })).toBeInTheDocument();
  });
});

describe("Partida en línea: recargar con colocaciones sin confirmar", () => {
  it("al reentrar con un asiento guardado avisa de que se descartaron", () => {
    const s = servidor({ enPreparacion: true });
    montar(s, conTurno(s), { reentrada: true });
    expect(screen.getByText("Las colocaciones sin confirmar se descartaron.")).toBeInTheDocument();
  });

  it("al entrar por primera vez no avisa", () => {
    const s = servidor({ enPreparacion: true });
    montar(s, conTurno(s));
    expect(screen.queryByText("Las colocaciones sin confirmar se descartaron.")).toBeNull();
  });
});
