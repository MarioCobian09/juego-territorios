// Pantalla Unirse y las entradas en línea de Inicio (SPEC-UX-001 §8 y CA-8).
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../src/App";
import { dependencias, useApp } from "../../src/estado/app";
import { guardarAsiento } from "../../src/net/identidad";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";

/** Respuesta de `GET /api/salas/:codigo`. */
const sala = (extra: Record<string, unknown> = {}) =>
  new Response(
    JSON.stringify({
      roomId: "r1",
      fase: "lobby",
      jugadores: 2,
      maxPlayers: 6,
      admiteEspectadores: true,
      ...extra,
    }),
    { status: 200 },
  );

function sesionMuda(): SesionRemota {
  return new SesionRemota({ conectar: () => ({ enviar() {}, cerrar() {} }) });
}

let fetchFalso: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useApp.setState({
    pantalla: "enlinea",
    sesion: null,
    partida: null,
    sala: null,
    codigoInicial: "",
  });
  fetchFalso = vi.fn(async () => sala());
  vi.stubGlobal("fetch", fetchFalso);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const codigo = () => screen.getByRole("textbox", { name: /Código de la sala/ });
const apodo = () => screen.getByRole("textbox", { name: "Tu apodo" });

async function abrirUnirse(user: ReturnType<typeof userEvent.setup>) {
  render(<App />);
  await user.click(screen.getByRole("button", { name: "Unirse con código" }));
}

describe("Inicio en línea", () => {
  it("ofrece apodo, «Crear sala» y «Unirse con código»", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Partida en línea" })).toBeInTheDocument();
    expect(apodo()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear sala" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Unirse con código" })).toBeInTheDocument();
  });

  it("Unirse avisa de abrir el enlace en Safari o Chrome y no cambiar de navegador", async () => {
    const user = userEvent.setup();
    await abrirUnirse(user);
    expect(
      screen.getByText(
        "Abre el enlace en Safari o Chrome y no cambies de navegador durante la partida.",
      ),
    ).toBeInTheDocument();
  });

  it("el apodo se recuerda en localStorage y vuelve a aparecer", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.type(apodo(), "Ana");
    expect(localStorage.getItem("territorios:apodo")).toBe("Ana");
    unmount();
    render(<App />);
    expect(apodo()).toHaveValue("Ana");
  });

  it("«Crear sala» sin apodo lo pide y no llama a la red", async () => {
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escribe tu apodo para jugar en línea.");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("«Crear sala» crea la sala, entra con el apodo y abre el lobby con ?sala=", async () => {
    fetchFalso.mockImplementation(
      async () => new Response(JSON.stringify({ codigo: "K7M9PQ" }), { status: 201 }),
    );
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesionMuda());
    const user = userEvent.setup();
    render(<App />);
    await user.type(apodo(), "Ana");
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(fetchFalso).toHaveBeenCalledWith(expect.stringMatching(/\/api\/salas$/), {
      method: "POST",
    });
    expect(crear).toHaveBeenCalledWith({ codigo: "K7M9PQ", nombre: "Ana" });
    expect(useApp.getState().pantalla).toBe("sala");
    expect(window.location.search).toBe("?sala=K7M9PQ");
    expect(screen.getByRole("heading", { name: "Sala K7M9PQ" })).toBeInTheDocument();
  });

  it("si el servidor limita las salas, lo dice y se queda en Inicio", async () => {
    fetchFalso.mockImplementation(
      async () => new Response("{}", { status: 429, headers: { "Retry-After": "30" } }),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.type(apodo(), "Ana");
    await user.click(screen.getByRole("button", { name: "Crear sala" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Has creado demasiadas salas. Inténtalo de nuevo en 30 s.",
    );
    expect(useApp.getState().pantalla).toBe("enlinea");
    expect(screen.getByRole("button", { name: "Crear sala" })).toBeEnabled();
  });
});

describe("Unirse", () => {
  it("SPEC-UX-001 CA-8: abrir ?sala=ABC234 lleva directo a Unirse con el código escrito", () => {
    useApp.setState({ pantalla: "inicio" });
    window.history.replaceState(null, "", "/?sala=ABC234");
    render(<App />);
    expect(screen.getByRole("heading", { name: "Unirse a una sala" })).toBeInTheDocument();
    expect(codigo()).toHaveValue("ABC234");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("SPEC-UX-001 CA-8: con asiento guardado de esa sala, ?sala= reentra sola (PRD CA-3)", () => {
    useApp.setState({ pantalla: "inicio" });
    guardarAsiento("ABC234", { token: "secreto", nombre: "Beto" });
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesionMuda());
    window.history.replaceState(null, "", "/?sala=ABC234");
    render(<App />);
    expect(crear).toHaveBeenCalledWith({ codigo: "ABC234", nombre: "Beto" });
    expect(screen.getByRole("heading", { name: "Sala ABC234" })).toBeInTheDocument();
    // Inicio consulta si la sala sigue abierta («Volver a la sala»); nunca crea ni pide otra cosa.
    for (const [, init] of fetchFalso.mock.calls) expect(init).toEqual({ method: "GET" });
  });

  it("escribir en minúsculas o pegar con espacios y guiones deja el código en mayúsculas", async () => {
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(codigo(), "abc234");
    expect(codigo()).toHaveValue("ABC234");
    await user.clear(codigo());
    await user.click(codigo());
    await user.paste(" k7m-9pq ");
    expect(codigo()).toHaveValue("K7M9PQ");
    await user.clear(codigo());
    await user.paste("https://juego.example/?sala=abc234");
    expect(codigo()).toHaveValue("ABC234");
  });

  it("un código mal formado se rechaza sin llamar a la red", async () => {
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    for (const malo of ["ABC", "ABC23", "ABC0O1", "ABCIL2"]) {
      await user.clear(codigo());
      await user.type(codigo(), malo);
      await user.click(screen.getByRole("button", { name: "Unirse" }));
      expect(screen.getByRole("alert")).toHaveTextContent(
        "El código tiene 6 caracteres: letras y números, sin 0, 1, I, L ni O.",
      );
    }
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(useApp.getState().pantalla).toBe("unirse");
  });

  it("sin apodo no entra ni llama a la red", async () => {
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Escribe tu apodo para entrar a la sala.");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("«No encontramos esa sala» si el servidor no la conoce", async () => {
    fetchFalso.mockImplementation(async () => new Response("{}", { status: 404 }));
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No encontramos esa sala");
    expect(fetchFalso).toHaveBeenCalledWith(expect.stringMatching(/\/api\/salas\/ABC234$/), {
      method: "GET",
    });
    expect(useApp.getState().pantalla).toBe("unirse");
  });

  it("«La sala está llena» y, si admite espectadores, ofrece mirar", async () => {
    fetchFalso.mockImplementation(async () => sala({ jugadores: 6, maxPlayers: 6 }));
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La sala está llena");
    expect(screen.getByRole("button", { name: "Mirar como espectador" })).toBeInTheDocument();
  });

  it("«La partida ya empezó: puedes mirar como espectador» y mirar entra con rol de espectador", async () => {
    fetchFalso.mockImplementation(async () => sala({ fase: "en-curso" }));
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesionMuda());
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "La partida ya empezó: puedes mirar como espectador",
    );
    await user.click(screen.getByRole("button", { name: "Mirar como espectador" }));
    expect(crear).toHaveBeenCalledWith({ codigo: "ABC234", nombre: "Beto", rol: "spectator" });
    expect(useApp.getState().pantalla).toBe("sala");
  });

  it("si la partida ya empezó y no admite espectadores, no ofrece mirar", async () => {
    fetchFalso.mockImplementation(async () =>
      sala({ fase: "en-curso", admiteEspectadores: false }),
    );
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    await screen.findByRole("alert");
    expect(screen.queryByRole("button", { name: "Mirar como espectador" })).toBeNull();
  });

  it("una partida terminada no admite a nadie", async () => {
    fetchFalso.mockImplementation(async () => sala({ fase: "terminada", roomId: "" }));
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La partida ya terminó");
  });

  it("si no hay red, muestra el texto del fallo", async () => {
    fetchFalso.mockImplementation(async () => {
      throw new TypeError("fallo");
    });
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No se pudo conectar con el servidor.",
    );
  });

  it("con una sala libre entra como jugador con el apodo y abre el lobby", async () => {
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesionMuda());
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "abc234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(crear).toHaveBeenCalledWith({ codigo: "ABC234", nombre: "Beto" });
    expect(screen.getByRole("heading", { name: "Sala ABC234" })).toBeInTheDocument();
    expect(window.location.search).toBe("?sala=ABC234");
    expect(localStorage.getItem("territorios:apodo")).toBe("Beto");
  });

  it("con asiento guardado en esa sala, «Unirse» reentra sin consultar la red", async () => {
    guardarAsiento("ABC234", { token: "secreto", nombre: "Beto" });
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesionMuda());
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.type(apodo(), "Beto");
    await user.type(codigo(), "ABC234");
    await user.click(screen.getByRole("button", { name: "Unirse" }));
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(crear).toHaveBeenCalledTimes(1);
    expect(useApp.getState().sala?.reentrada).toBe(true);
  });

  it("«Volver al inicio» regresa", async () => {
    const user = userEvent.setup();
    await abrirUnirse(user);
    await user.click(screen.getByRole("button", { name: "Volver al inicio" }));
    expect(useApp.getState().pantalla).toBe("inicio");
  });
});
