// Chat de la sala (Fase 3): lo ven todos, el autor sale de la conexión y hay límite de ritmo.
import { describe, expect, it } from "vitest";
import { entrar, montar } from "./ayudas";

function sala() {
  const m = montar();
  entrar(m, "c1", "Ana");
  entrar(m, "c2", "Beto");
  m.salida.conectar("e1");
  m.nucleo.unirse("e1", { nombre: "Mirón", rol: "spectator" });
  m.salida.limpiar();
  return m;
}

describe("chat", () => {
  it("llega a todos, también a quien lo escribió y a los espectadores, con su autor real", () => {
    const m = sala();
    m.nucleo.recibir("c2", { type: "chat", text: "  hola\na  todos " });
    for (const c of ["c1", "c2", "e1"]) {
      expect(m.salida.ultimo(c, "chat")?.mensajes).toEqual([
        { id: 1, player: "j2", nombre: "Beto", texto: "hola a todos", t: m.reloj.ahora() },
      ]);
    }
    m.nucleo.recibir("e1", { type: "chat", text: "buena" });
    expect(m.salida.ultimo("c1", "chat")?.mensajes[0]).toMatchObject({
      id: 2,
      player: null,
      nombre: "Mirón",
    });
  });

  it("no cambia la partida ni se guarda", () => {
    const m = sala();
    const antes = m.nucleo.instantanea();
    const guardados = m.repo.guardados.length;
    m.nucleo.recibir("c1", { type: "chat", text: "hola" });
    expect(m.nucleo.instantanea()).toEqual(antes);
    expect(m.repo.guardados.length).toBe(guardados);
  });

  it("quien entra recibe los últimos mensajes; sin mensajes no recibe nada", () => {
    const m = sala();
    expect(m.salida.tipos("e1")).not.toContain("chat");
    m.nucleo.recibir("c1", { type: "chat", text: "uno" });
    m.nucleo.recibir("c1", { type: "chat", text: "dos" });
    entrar(m, "c3", "Carla");
    const h = m.salida.ultimo("c3", "chat");
    expect(h?.historial).toBe(true);
    expect(h?.mensajes.map((x) => x.texto)).toEqual(["uno", "dos"]);
  });

  it("frena a quien escribe demasiado deprisa, sin frenar a los demás", () => {
    const m = sala();
    for (let i = 0; i < 7; i++) m.nucleo.recibir("c1", { type: "chat", text: `m${i}` });
    expect(m.salida.tipos("c2")).toHaveLength(5);
    expect(m.salida.ultimo("c1", "error")?.code).toBe("RATE_LIMITED");
    m.nucleo.recibir("c2", { type: "chat", text: "yo sí" });
    expect(m.salida.ultimo("c1", "chat")?.mensajes[0]?.texto).toBe("yo sí");
    m.reloj.avanzar(2000);
    m.nucleo.recibir("c1", { type: "chat", text: "ya" });
    expect(m.salida.ultimo("c2", "chat")?.mensajes[0]?.texto).toBe("ya");
  });
});
