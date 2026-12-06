import { describe, expect, it } from "vitest";
import type { MapDefinition } from "../src/maps/definicion";
import { getMap, neighbors } from "../src/maps/registro";
import { validateMap } from "../src/maps/validar";

/** Devuelve el mapa o falla la prueba si no está registrado. */
function mapa(id: string): MapDefinition {
  const def = getMap(id);
  if (!def) throw new Error(`el mapa ${id} no está registrado`);
  return def;
}

/** Copia profunda para mutar un mapa en una prueba sin tocar el registro. */
function copia(def: MapDefinition): MapDefinition {
  return structuredClone(def);
}

describe("registro de mapas", () => {
  it("los tres mapas validan sin errores", () => {
    for (const id of ["prueba", "mundo", "clasico"]) {
      expect(validateMap(mapa(id)), id).toEqual([]);
    }
  });

  it("un id desconocido devuelve undefined", () => {
    expect(getMap("atlantida")).toBeUndefined();
  });

  it("mundo tiene 45 territorios y 7 continentes", () => {
    const def = mapa("mundo");
    expect(def.territories).toHaveLength(45);
    expect(def.continents).toHaveLength(7);
  });

  it("clasico tiene 43 territorios y 6 continentes", () => {
    const def = mapa("clasico");
    expect(def.territories).toHaveLength(43);
    expect(def.continents).toHaveLength(6);
  });

  it("mundo tiene 15 símbolos de cada tipo y cada continente tiene mezcla", () => {
    const def = mapa("mundo");
    const cuenta = { infantry: 0, cavalry: 0, artillery: 0 };
    for (const t of def.territories) {
      if (t.cardSymbol) cuenta[t.cardSymbol]++;
    }
    expect(cuenta).toEqual({ infantry: 15, cavalry: 15, artillery: 15 });
    for (const c of def.continents) {
      const simbolos = new Set(
        def.territories.filter((t) => t.continent === c.id).map((t) => t.cardSymbol),
      );
      expect(simbolos.size, c.id).toBe(3);
    }
  });

  it("mundo y clasico traen sus misiones y la misión de reemplazo", () => {
    expect(mapa("mundo").missions).toHaveLength(9);
    expect(mapa("mundo").defaultOccupyMission).toEqual({ count: 26 });
    expect(mapa("clasico").missions).toHaveLength(8);
    expect(mapa("clasico").defaultOccupyMission).toEqual({ count: 24 });
  });

  it("prueba tiene 18 territorios, 3 continentes y 4 misiones", () => {
    const def = mapa("prueba");
    expect(def.territories).toHaveLength(18);
    expect(def.continents.map((c) => [c.id, c.bonus])).toEqual([
      ["norte", 3],
      ["sur", 2],
      ["este", 2],
    ]);
    expect(def.missions.map((m) => m.id)).toEqual([
      "p-norte-sur",
      "p-este-1",
      "p-ocupar-10",
      "p-fortificar-8",
    ]);
    expect(def.initialArmies).toEqual({ 2: 15, 3: 12, 4: 10, 5: 8, 6: 7 });
  });

  it("la adyacencia es simétrica: n4 y s1 son vecinos en ambos sentidos", () => {
    const def = mapa("prueba");
    expect(neighbors(def, "n4")).toContain("s1");
    expect(neighbors(def, "s1")).toContain("n4");
    expect([...neighbors(def, "n1")].sort()).toEqual(["n2", "n4"]);
  });
});

describe("validateMap", () => {
  it("SPEC-MAP-001 CA-2: una adyacencia hacia un territorio inexistente da un error que nombra el id", () => {
    const def = copia(mapa("prueba"));
    def.adjacency.push(["n1", "fantasma"]);
    const errores = validateMap(def);
    expect(errores.length).toBeGreaterThan(0);
    expect(errores.some((e) => e.includes("fantasma"))).toBe(true);
  });

  it('SPEC-MAP-001 CA-3: una isla sin conexión da el error "no es conexo"', () => {
    const def = copia(mapa("prueba"));
    def.territories.push({ id: "isla", name: "Isla", continent: "norte", labelPos: [0, 0] });
    const errores = validateMap(def);
    expect(errores.some((e) => e.includes("no es conexo"))).toBe(true);
    expect(errores.some((e) => e.includes("isla"))).toBe(true);
  });

  it("un continente vacío da error", () => {
    const def = copia(mapa("prueba"));
    def.continents.push({ id: "vacio", name: "Vacío", bonus: 1 });
    expect(validateMap(def).some((e) => e.includes("vacio"))).toBe(true);
  });

  it("un bono 0 da error", () => {
    const def = copia(mapa("prueba"));
    def.continents[1] = { id: "sur", name: "Sur", bonus: 0 };
    expect(validateMap(def).some((e) => e.includes("sur"))).toBe(true);
  });

  it("una misión con un continente inexistente da error", () => {
    const def = copia(mapa("prueba"));
    def.missions.push({ id: "p-mal", type: "conquer-continents", continents: ["norte", "oeste"] });
    const errores = validateMap(def);
    expect(errores.some((e) => e.includes("p-mal") && e.includes("oeste"))).toBe(true);
  });

  it("una misión con count mayor que el número de territorios da error", () => {
    const def = copia(mapa("prueba"));
    def.missions.push({ id: "p-ocupar-19", type: "occupy-territories", count: 19 });
    expect(validateMap(def).some((e) => e.includes("p-ocupar-19"))).toBe(true);
  });

  it("territories.length < players.max * 3 da error", () => {
    const def = copia(mapa("prueba"));
    def.players = { min: 2, max: 7 };
    expect(validateMap(def).length).toBeGreaterThan(0);
  });

  it("un territorio adyacente a sí mismo o un par duplicado da error", () => {
    const def = copia(mapa("prueba"));
    def.adjacency.push(["n1", "n1"], ["n2", "n1"]);
    const errores = validateMap(def);
    expect(errores.some((e) => e.includes("n1") && e.includes("sí mismo"))).toBe(true);
    expect(errores.some((e) => e.includes("duplicad"))).toBe(true);
  });

  it("un territorio de un continente inexistente o un id repetido da error", () => {
    const def = copia(mapa("prueba"));
    def.territories.push({ id: "n1", name: "Otro", continent: "oeste", labelPos: [0, 0] });
    const errores = validateMap(def);
    expect(errores.some((e) => e.includes("oeste"))).toBe(true);
    expect(errores.some((e) => e.includes("n1") && e.includes("repetido"))).toBe(true);
  });

  it("con svgIds compara los territorios con los <path> del SVG en ambos sentidos", () => {
    const def = mapa("prueba");
    const ids = def.territories.map((t) => t.id).filter((id) => id !== "e6");
    const errores = validateMap(def, [...ids, "extra"]);
    expect(errores.some((e) => e.includes("e6"))).toBe(true);
    expect(errores.some((e) => e.includes("extra"))).toBe(true);
    expect(
      validateMap(
        def,
        def.territories.map((t) => t.id),
      ),
    ).toEqual([]);
  });
});

describe("mapas inmutables (ola final de arreglos)", () => {
  it("las definiciones del registro están congeladas en profundidad: mutarlas lanza y no cambia el mapa", () => {
    for (const id of ["prueba", "mundo", "clasico"]) {
      const def = mapa(id);
      const antes = structuredClone(def);
      const t0 = def.territories[0] as MapDefinition["territories"][number];
      expect(Object.isFrozen(def)).toBe(true);
      expect(() => {
        (def as { id: string }).id = "otro";
      }).toThrow(TypeError);
      expect(() => {
        (t0 as { continent: string }).continent = "otro";
      }).toThrow(TypeError);
      expect(() => {
        (def.territories as unknown[]).push(t0);
      }).toThrow(TypeError);
      expect(() => {
        (def.adjacency as unknown[]).pop();
      }).toThrow(TypeError);
      expect(() => {
        (def.continents[0] as { bonus: number }).bonus = 99;
      }).toThrow(TypeError);
      expect(getMap(id)).toEqual(antes);
    }
  });

  it("neighbors devuelve una lista congelada", () => {
    const vecinos = neighbors(mapa("prueba"), "n1");
    expect(Object.isFrozen(vecinos)).toBe(true);
    expect(() => {
      (vecinos as string[]).push("zz");
    }).toThrow(TypeError);
    expect(neighbors(mapa("prueba"), "n1")).not.toContain("zz");
  });
});
