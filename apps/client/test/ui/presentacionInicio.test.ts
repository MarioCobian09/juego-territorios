import { describe, expect, it } from "vitest";
import type { PublicGameState } from "@territorios/shared";
import type { EstadoMapa } from "../../src/mapa/tipos";
import { mapaInicio } from "../../src/ui/partida/inicio/mapaInicio";
import type { Presentacion } from "../../src/ui/partida/inicio/usePresentacion";

// Cómo se va encendiendo el mapa al empezar (ADR-0050).

const publico = {
  territories: { a: { owner: "j1", armies: 3 }, b: { owner: "j2", armies: 4 } },
} as unknown as PublicGameState;
const estado: EstadoMapa = {
  a: { color: "red", ejercitos: 3, emblema: "●", cuartel: "red" },
  b: { color: "blue", ejercitos: 4, emblema: "▲", lugar: "arsenal" },
};
const escenas: Presentacion["escenas"] = [
  { tipo: "jugador", jugador: "j1", ms: 1 },
  { tipo: "jugador", jugador: "j2", ms: 1 },
  { tipo: "capitales", ms: 1 },
  { tipo: "lugar", lugar: "arsenal", ms: 1 },
];
const en = (i: number) => mapaInicio(estado, publico, { escenas, i });

describe("mapaInicio", () => {
  it("cada jugador enciende lo suyo; lo demás sigue a oscuras y sin número", () => {
    expect(en(0).a?.sinInsignia).toBeUndefined();
    expect(en(0).b?.sinInsignia).toBe(true);
    expect(en(1).b?.sinInsignia).toBeUndefined();
  });

  it("las capitales y los lugares salen cuando les toca, con lo demás atenuado", () => {
    expect(en(1).a?.cuartel).toBeUndefined();
    expect(en(2).a?.cuartel).toBe("red");
    expect(en(2).b?.resaltado).toBe("atenuado");
    expect(en(2).b?.lugar).toBeUndefined();
    expect(en(3).b?.lugar).toBe("arsenal");
    expect(en(3).a?.resaltado).toBe("atenuado");
  });
});
