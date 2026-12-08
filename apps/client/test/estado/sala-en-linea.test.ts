// El store con una sala en línea (Fase 2, Tarea 8): `usarSalaEnLinea`, el paso del lobby a la
// partida con `local` definido, el enlace `?sala=` y la revancha.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyPreset } from "@territorios/shared";
import type { GameConfig } from "@territorios/shared";
import { dependencias, useApp } from "../../src/estado/app";
import { guardarAsiento, leerAsiento } from "../../src/net/identidad";
import { SesionRemota } from "../../src/sesion/remota/SesionRemota";
import { ServidorFalso } from "../sesion/servidor-falso";

const CONFIG: GameConfig = applyPreset(
  {
    preset: "recommended",
    mapId: "prueba",
    maxPlayers: 6,
    mode: { type: "world-conquest" },
    territoryDistribution: "random",
    initialPlacement: "simultaneous",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "recommended",
);

function sesionDe(opciones: { enLobby?: boolean; asiento?: string | null } = {}) {
  const servidor = new ServidorFalso({
    config: CONFIG,
    jugadores: 3,
    semilla: 9,
    nombres: ["Ana", "Beto", "Carla"],
    ...(opciones.enLobby ? { enLobby: true } : {}),
  });
  const asiento = opciones.asiento === undefined ? "j2" : opciones.asiento;
  const sesion = new SesionRemota({ conectar: servidor.puente(asiento) });
  return { servidor, sesion };
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  useApp.setState({
    pantalla: "inicio",
    sesion: null,
    partida: null,
    sala: null,
    codigoInicial: "",
  });
});
afterEach(() => vi.restoreAllMocks());

describe("usarSalaEnLinea", () => {
  it("pasa al lobby, guarda los datos de la sala y pone ?sala= en la dirección", () => {
    const { sesion } = sesionDe({ enLobby: true });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion });
    const s = useApp.getState();
    expect(s.pantalla).toBe("sala");
    expect(s.sesion).toBe(sesion);
    expect(s.sala).toEqual({
      codigo: "ABC234",
      nombre: "Beto",
      espectador: false,
      reentrada: false,
      vioLobby: false,
      deRevancha: false,
      revancha: null,
    });
    expect(window.location.search).toBe("?sala=ABC234");
  });

  it("sin sesión dada, crea la remota con el código, el nombre y el rol de espectador", () => {
    const { sesion } = sesionDe({ enLobby: true });
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesion);
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto" });
    expect(crear).toHaveBeenCalledWith({ codigo: "ABC234", nombre: "Beto" });
    useApp.getState().usarSalaEnLinea("K7M9PQ", { nombre: "Eva", espectador: true });
    expect(crear).toHaveBeenLastCalledWith({ codigo: "K7M9PQ", nombre: "Eva", rol: "spectator" });
  });

  it("irAInicio cierra la sesión y quita ?sala= de la dirección", () => {
    const { sesion } = sesionDe({ enLobby: true });
    const cerrar = vi.spyOn(sesion, "cerrar");
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion });
    useApp.getState().irAInicio();
    expect(cerrar).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe("");
    expect(useApp.getState()).toMatchObject({ pantalla: "inicio", sesion: null, sala: null });
  });
});

describe("entrarAPartidaEnLinea", () => {
  it("con la sala aún en el lobby no hace nada", () => {
    const { sesion } = sesionDe({ enLobby: true });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion });
    expect(useApp.getState().entrarAPartidaEnLinea()).toBe(false);
    expect(useApp.getState().pantalla).toBe("sala");
  });

  it("sin estado del servidor todavía (no está lista) no pasa a la partida", () => {
    const sesion = new SesionRemota({ conectar: () => ({ enviar() {}, cerrar() {} }) });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion });
    expect(sesion.lista()).toBe(false);
    expect(useApp.getState().entrarAPartidaEnLinea()).toBe(false);
    expect(useApp.getState().pantalla).toBe("sala");
  });

  it("partida en curso: pasa a «partida» con mi asiento en `local` y los jugadores con su bot", () => {
    const { sesion } = sesionDe();
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion, reentrada: true });
    expect(useApp.getState().entrarAPartidaEnLinea()).toBe(true);
    const s = useApp.getState();
    expect(s.pantalla).toBe("partida");
    expect(s.partida?.local).toBe("j2");
    expect(s.partida?.mapa).toBe("prueba");
    expect(s.partida?.jugadores.map((j) => [j.id, j.nombre, j.bot]).sort()).toEqual([
      ["j1", "Ana", false],
      ["j2", "Beto", false],
      ["j3", "Carla", false],
    ]);
    expect(s.restaurada).toBe(true); // entró con un asiento guardado: se avisa de lo no confirmado
  });

  it("si se reentró al lobby y la partida empieza después, no hay nada que descartar (restaurada = false)", () => {
    const { servidor, sesion } = sesionDe({ enLobby: true, asiento: "j1" });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Ana", sesion, reentrada: true });
    expect(useApp.getState().entrarAPartidaEnLinea()).toBe(false);
    expect(useApp.getState().sala?.vioLobby).toBe(true);
    sesion.enviar("j1", { type: "SET_READY", ready: true });
    for (const id of ["j2", "j3"]) {
      new SesionRemota({ conectar: servidor.puente(id) }).enviar(id, {
        type: "SET_READY",
        ready: true,
      });
    }
    sesion.enviar("j1", { type: "START_GAME" });
    expect(useApp.getState().entrarAPartidaEnLinea()).toBe(true);
    expect(useApp.getState().pantalla).toBe("partida");
    expect(useApp.getState().restaurada).toBe(false);
  });

  it("sin reentrada no marca la partida como restaurada", () => {
    const { sesion } = sesionDe();
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Beto", sesion });
    useApp.getState().entrarAPartidaEnLinea();
    expect(useApp.getState().restaurada).toBe(false);
  });

  it("un espectador entra con local = «» y sin restaurada", () => {
    const { sesion } = sesionDe({ asiento: null });
    useApp
      .getState()
      .usarSalaEnLinea("ABC234", { nombre: "Eva", espectador: true, sesion, reentrada: true });
    expect(useApp.getState().entrarAPartidaEnLinea()).toBe(true);
    expect(useApp.getState().partida?.local).toBe("");
    expect(useApp.getState().restaurada).toBe(false);
  });
});

describe("iniciarDesdeUrl (SPEC-UX-001 CA-8)", () => {
  it("?sala=CODIGO sin asiento guardado abre Unirse con el código escrito", () => {
    window.history.replaceState(null, "", "/?sala=abc234");
    useApp.getState().iniciarDesdeUrl();
    expect(useApp.getState().pantalla).toBe("unirse");
    expect(useApp.getState().codigoInicial).toBe("ABC234");
  });

  it("con asiento guardado de esa sala reentra sola, con el apodo guardado", () => {
    guardarAsiento("ABC234", { token: "secreto", nombre: "Beto" });
    const { sesion } = sesionDe({ enLobby: true });
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(sesion);
    window.history.replaceState(null, "", "/?sala=ABC234");
    useApp.getState().iniciarDesdeUrl();
    expect(crear).toHaveBeenCalledWith({ codigo: "ABC234", nombre: "Beto" });
    expect(useApp.getState().pantalla).toBe("sala");
    expect(useApp.getState().sala?.reentrada).toBe(true);
  });

  it("sin ?sala= no hace nada; con un código mal formado abre Unirse con un aviso", () => {
    useApp.getState().iniciarDesdeUrl();
    expect(useApp.getState().pantalla).toBe("inicio");
    window.history.replaceState(null, "", "/?sala=XYZ");
    useApp.getState().iniciarDesdeUrl();
    expect(useApp.getState().pantalla).toBe("unirse");
    expect(useApp.getState().codigoInicial).toBe("XYZ");
    expect(useApp.getState().avisoUnirse).toMatch(/no es válido/);
  });

  it("solo actúa desde Inicio", () => {
    window.history.replaceState(null, "", "/?sala=ABC234");
    useApp.setState({ pantalla: "preparar" });
    useApp.getState().iniciarDesdeUrl();
    expect(useApp.getState().pantalla).toBe("preparar");
  });
});

describe("revanchaEnLinea", () => {
  it("crea una sala nueva, olvida el asiento viejo y entra con la configuración y los bots", async () => {
    const { sesion } = sesionDe();
    guardarAsiento("ABC234", { token: "viejo", nombre: "Ana" });
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Ana", sesion });
    useApp.getState().entrarAPartidaEnLinea();
    const nueva = sesionDe({ enLobby: true, asiento: "j1" }).sesion;
    const crear = vi.spyOn(dependencias, "crearSesionRemota").mockReturnValue(nueva);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ codigo: "K7M9PQ" }), { status: 201 })),
    );
    expect(await useApp.getState().revanchaEnLinea()).toBeNull();
    vi.unstubAllGlobals();
    expect(crear).toHaveBeenCalledWith({ codigo: "K7M9PQ", nombre: "Ana" });
    expect(leerAsiento("ABC234")).toBeNull();
    const s = useApp.getState();
    expect(s.pantalla).toBe("sala");
    expect(s.sala?.codigo).toBe("K7M9PQ");
    expect(s.sala?.deRevancha).toBe(true);
    expect(s.sala?.revancha).toEqual({ config: s.sala?.revancha?.config, bots: 0 });
    expect(s.sala?.revancha?.config.mapId).toBe("prueba");
    expect(window.location.search).toBe("?sala=K7M9PQ");
  });

  it("si la API falla devuelve el texto y se queda donde estaba", async () => {
    const { sesion } = sesionDe();
    useApp.getState().usarSalaEnLinea("ABC234", { nombre: "Ana", sesion });
    useApp.getState().entrarAPartidaEnLinea();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 503 })),
    );
    const texto = await useApp.getState().revanchaEnLinea();
    vi.unstubAllGlobals();
    expect(texto).toBe(
      "El servidor tiene demasiadas salas abiertas. Inténtalo de nuevo más tarde.",
    );
    expect(useApp.getState().sala?.codigo).toBe("ABC234");
  });
});
