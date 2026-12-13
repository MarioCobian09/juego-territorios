import { describe, expect, it } from "vitest";
import type { GameEvent } from "@territorios/shared";
import { ultimoCambioTurno } from "../../src/ui/partida/cambioTurno";
import { resaltarPelea } from "../../src/ui/partida/estadoMapa";

const turno = (player: string, turn: number): GameEvent => ({
  type: "TURN_STARTED",
  player,
  turn,
  deadline: null,
});
const carta = (player: string): GameEvent => ({ type: "CARD_AWARDED", player });

describe("cambio de turno", () => {
  it("dice quién empieza y quién ganó una carta en el turno anterior", () => {
    expect(ultimoCambioTurno([turno("a", 1), carta("a"), turno("b", 2)])).toEqual({
      clave: "2-b",
      jugador: "b",
      turno: 2,
      premiado: "a",
    });
  });
  it("una carta de un turno más antiguo no cuenta, y sin turnos no hay cambio", () => {
    const e = [turno("a", 1), carta("a"), turno("b", 2), turno("a", 3)];
    expect(ultimoCambioTurno(e)?.premiado).toBeNull();
    expect(ultimoCambioTurno([carta("a")])).toBeNull();
  });
  it("la clave es la misma aunque una resincronización traiga eventos nuevos iguales", () => {
    expect(ultimoCambioTurno([turno("b", 2)])?.clave).toBe(
      ultimoCambioTurno([turno("b", 2)])?.clave,
    );
  });
});

describe("mapa del combate", () => {
  it("solo los dos que pelean conservan su color, venga como venga el estado", () => {
    const t = (color: string) => ({ color, ejercitos: 1, emblema: "" });
    const r = resaltarPelea({ x: t("red"), y: t("blue"), z: t("green") }, ["x", "y"]);
    expect(r["x"]?.resaltado).toBe("seleccionado");
    expect(r["y"]?.resaltado).toBe("seleccionado");
    expect(r["z"]?.resaltado).toBe("atenuado");
  });
});
