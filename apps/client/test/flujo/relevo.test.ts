import { describe, expect, it } from "vitest";
import { humanoQueDecide, necesitaRelevo } from "../../src/flujo/relevo";

const DOS = [
  { id: "j1", bot: false },
  { id: "j2", bot: false },
  { id: "j3", bot: true },
];
const UNO = [
  { id: "j1", bot: false },
  { id: "j2", bot: true },
];

describe("necesitaRelevo", () => {
  it("SPEC-UX-001 CA-6: cambia el humano que decide → relevo", () => {
    expect(necesitaRelevo("j1", "j2", DOS)).toBe(true);
  });
  it("el primer humano de la partida con varios humanos → relevo", () => {
    expect(necesitaRelevo(null, "j1", DOS)).toBe(true);
  });
  it("el mismo humano sigue decidiendo → sin relevo", () => {
    expect(necesitaRelevo("j1", "j1", DOS)).toBe(false);
  });
  it("sigue un bot o nadie → sin relevo", () => {
    expect(necesitaRelevo("j1", "j3", DOS)).toBe(false);
    expect(necesitaRelevo("j1", null, DOS)).toBe(false);
  });
  it("tras un bot vuelve el mismo humano de antes: sin relevo (anterior es el último humano)", () => {
    expect(necesitaRelevo("j1", "j1", DOS)).toBe(false);
  });
  it("con un solo humano nunca hay relevo", () => {
    expect(necesitaRelevo(null, "j1", UNO)).toBe(false);
    expect(necesitaRelevo("j1", "j1", UNO)).toBe(false);
  });
  it("un jugador desconocido no provoca relevo", () => {
    expect(necesitaRelevo("j1", "zz", DOS)).toBe(false);
  });
});

describe("humanoQueDecide", () => {
  it("conserva al anterior si sigue entre los que deciden (colocación simultánea)", () => {
    expect(humanoQueDecide(["j1", "j2"], DOS, "j2")).toBe("j2");
  });
  it("si no, el primer humano de la lista; null si solo deciden bots", () => {
    expect(humanoQueDecide(["j3", "j2"], DOS, "j1")).toBe("j2");
    expect(humanoQueDecide(["j3"], DOS, "j1")).toBeNull();
    expect(humanoQueDecide([], DOS, null)).toBeNull();
  });
});
