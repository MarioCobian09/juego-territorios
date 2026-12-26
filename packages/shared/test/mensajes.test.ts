// Validación de mensajes del cliente (SPEC-ARQ-002 §1, §2 y CA-1; foco de revisión 2).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { MAX_NOMBRE, MAX_PAYLOAD_BYTES, normalizarNombre, validarMensaje } from "../src/index";

const accion = (action: unknown, extra: Record<string, unknown> = {}) => ({
  type: "action",
  ref: 0,
  action,
  ...extra,
});
const place = { type: "PLACE", territory: "t1", count: 3 };

describe("constantes", () => {
  it("SPEC-ARQ-002: límites del protocolo", () => {
    expect(MAX_NOMBRE).toBe(20);
    expect(MAX_PAYLOAD_BYTES).toBe(8192);
  });
});

describe("validarMensaje: acepta", () => {
  it("SPEC-ARQ-002 §1: la acción PLACE del ejemplo", () => {
    expect(validarMensaje({ type: "action", ref: 0, action: place })).toEqual({
      ok: true,
      mensaje: { type: "action", ref: 0, action: place },
    });
  });

  it("lo que ya se vio y si se está mirando (ADR-0048)", () => {
    for (const mensaje of [
      { type: "seen", seq: 12 },
      { type: "presence", visible: false },
    ])
      expect(validarMensaje(mensaje)).toEqual({ ok: true, mensaje });
  });

  it("resync sin más claves", () => {
    expect(validarMensaje({ type: "resync" })).toEqual({ ok: true, mensaje: { type: "resync" } });
  });

  it("ref en los extremos 0 y 2^31", () => {
    expect(validarMensaje(accion(place, { ref: 0 })).ok).toBe(true);
    expect(validarMensaje(accion(place, { ref: 2 ** 31 })).ok).toBe(true);
  });

  it("SPEC-ARQ-002 §2: una acción válida de cada variante", () => {
    const acciones: unknown[] = [
      { type: "SET_READY", ready: true },
      { type: "PICK_COLOR", color: "orange" },
      { type: "UPDATE_CONFIG", config: {} },
      {
        type: "UPDATE_CONFIG",
        config: {
          preset: "custom",
          mapId: "mundo",
          maxPlayers: 4,
          mode: { type: "turn-limit", rounds: 10 },
          territoryDistribution: "draft",
          initialPlacement: "one-by-one",
          defenderDice: "defender-chooses",
          turnTimerSeconds: null,
          allowAutoAttack: false,
          showOdds: true,
          allowSpectators: true,
          fogOfWar: false,
        },
      },
      { type: "UPDATE_CONFIG", config: { mode: { type: "headquarters", short: true } } },
      { type: "START_GAME" },
      { type: "ADD_BOT" },
      { type: "REMOVE_PLAYER", player: "j2" },
      { type: "CLAIM", territory: "t1" },
      place,
      { type: "PLACE_NEUTRAL", territory: "t1" },
      { type: "CONFIRM_PLACEMENT" },
      { type: "CHOOSE_HQ", territory: "t1" },
      { type: "DEFEND", dice: 1 },
      { type: "DEFEND", dice: 2 },
      { type: "TRADE_CARDS", cardIds: ["a", "b", "c"] },
      { type: "TRADE_CARDS", cardIds: ["a", "b", "c"], bonusTerritory: "t2" },
      { type: "ATTACK", from: "a", to: "b", dice: 3 },
      { type: "AUTO_ATTACK", from: "a", to: "b", stopAt: 2 },
      { type: "MOVE_AFTER_CONQUEST", count: 4 },
      { type: "FORTIFY", from: "a", to: "b", count: 2 },
      { type: "END_PHASE" },
    ];
    for (const a of acciones) {
      const r = validarMensaje(accion(a));
      expect(r.ok, JSON.stringify(a)).toBe(true);
      if (r.ok) expect(r.mensaje).toEqual(accion(a));
    }
  });

  it("acepta cadenas de exactamente 64 caracteres", () => {
    expect(validarMensaje(accion({ ...place, territory: "x".repeat(64) })).ok).toBe(true);
  });
});

describe("validarMensaje: rechaza con INVALID_ACTION", () => {
  const rechazados: [string, unknown][] = [
    ["count 1.5", accion({ ...place, count: 1.5 })],
    ["count como cadena", accion({ ...place, count: "3" })],
    ["count NaN", accion({ ...place, count: Number.NaN })],
    ["count Infinity", accion({ ...place, count: Infinity })],
    ["territory de 65 caracteres", accion({ ...place, territory: "x".repeat(65) })],
    ["territory numérico", accion({ ...place, territory: 7 })],
    ["clave extra en la acción", accion({ ...place, admin: true })],
    ["clave extra en el mensaje", accion(place, { admin: true })],
    ["ref -1", accion(place, { ref: -1 })],
    ["ref 2^31 + 1", accion(place, { ref: 2147483649 })],
    ["ref 1.5", accion(place, { ref: 1.5 })],
    ["ref cadena", accion(place, { ref: "0" })],
    ["sin ref", { type: "action", action: place }],
    ["sin action", { type: "action", ref: 0 }],
    ["action null", accion(null)],
    ["action arreglo", accion([place])],
    ["action cadena", accion("PLACE")],
    ["action sin type", accion({ territory: "t1", count: 3 })],
    ["action de tipo desconocido", accion({ type: "HACK" })],
    ["chat (D16)", { type: "CHAT" }],
    ["chat vacío", { type: "chat", text: "  \n " }],
    ["chat demasiado largo", { type: "chat", text: "a".repeat(301) }],
    ["chat sin texto", { type: "chat" }],
    ["chat con claves de más", { type: "chat", text: "hola", player: "j1" }],
    ["tipo de mensaje desconocido", { type: "otro" }],
    ["sin tipo", {}],
    ["resync con claves de más", { type: "resync", extra: 1 }],
    ["seen sin seq", { type: "seen" }],
    ["seen con seq negativa", { type: "seen", seq: -1 }],
    ["seen con seq no entera", { type: "seen", seq: 1.5 }],
    ["seen con claves de más", { type: "seen", seq: 1, extra: 1 }],
    ["presence sin visible", { type: "presence" }],
    ["presence con visible no booleano", { type: "presence", visible: 1 }],
    ["presence con claves de más", { type: "presence", visible: true, extra: 1 }],
    ["null", null],
    ["undefined", undefined],
    ["arreglo", []],
    ["arreglo con el mensaje", [accion(place)]],
    ["cadena", "action"],
    ["número", 42],
    ["booleano", true],
    ["SET_READY no booleano", accion({ type: "SET_READY", ready: "sí" })],
    ["PICK_COLOR desconocido", accion({ type: "PICK_COLOR", color: "pink" })],
    ["DEFEND con 3 dados", accion({ type: "DEFEND", dice: 3 })],
    ["ATTACK con 4 dados", accion({ type: "ATTACK", from: "a", to: "b", dice: 4 })],
    ["ATTACK con 0 dados", accion({ type: "ATTACK", from: "a", to: "b", dice: 0 })],
    ["ATTACK sin to", accion({ type: "ATTACK", from: "a", dice: 1 })],
    [
      "AUTO_ATTACK con stopAt decimal",
      accion({ type: "AUTO_ATTACK", from: "a", to: "b", stopAt: 0.5 }),
    ],
    ["TRADE_CARDS con 2 cartas", accion({ type: "TRADE_CARDS", cardIds: ["a", "b"] })],
    ["TRADE_CARDS con 4 cartas", accion({ type: "TRADE_CARDS", cardIds: ["a", "b", "c", "d"] })],
    ["TRADE_CARDS con carta numérica", accion({ type: "TRADE_CARDS", cardIds: ["a", "b", 3] })],
    [
      "TRADE_CARDS con bonus largo",
      accion({ type: "TRADE_CARDS", cardIds: ["a", "b", "c"], bonusTerritory: "x".repeat(65) }),
    ],
    ["END_PHASE con claves", accion({ type: "END_PHASE", extra: 1 })],
    ["REMOVE_PLAYER sin player", accion({ type: "REMOVE_PLAYER" })],
    ["MOVE_AFTER_CONQUEST sin count", accion({ type: "MOVE_AFTER_CONQUEST" })],
    ["UPDATE_CONFIG sin config", accion({ type: "UPDATE_CONFIG" })],
    ["UPDATE_CONFIG con config arreglo", accion({ type: "UPDATE_CONFIG", config: [] })],
    ["UPDATE_CONFIG con config null", accion({ type: "UPDATE_CONFIG", config: null })],
    ["config con clave desconocida", accion({ type: "UPDATE_CONFIG", config: { admin: true } })],
    [
      "config con __proto__",
      accion({ type: "UPDATE_CONFIG", config: JSON.parse('{"__proto__":{"x":1}}') }),
    ],
    [
      "config con __proto__ vacío",
      accion({ type: "UPDATE_CONFIG", config: JSON.parse('{"__proto__":1}') }),
    ],
    ["config con constructor", accion({ type: "UPDATE_CONFIG", config: { constructor: 1 } })],
    [
      "mode con __proto__",
      accion({
        type: "UPDATE_CONFIG",
        config: { mode: JSON.parse('{"__proto__":1,"type":"world-conquest"}') },
      }),
    ],
    [
      "mode con constructor",
      accion({ type: "UPDATE_CONFIG", config: { mode: { type: "x", constructor: 1 } } }),
    ],
    [
      "mode con clave desconocida",
      accion({ type: "UPDATE_CONFIG", config: { mode: { type: "world-conquest", x: 1 } } }),
    ],
    [
      "mode anidado de más (profundidad 4)",
      accion({ type: "UPDATE_CONFIG", config: { mode: { type: { a: 1 } } } }),
    ],
    ["config con valor arreglo", accion({ type: "UPDATE_CONFIG", config: { maxPlayers: [3] } })],
    [
      "config con cadena larga",
      accion({ type: "UPDATE_CONFIG", config: { mapId: "m".repeat(65) } }),
    ],
    [
      "config con número NaN",
      accion({ type: "UPDATE_CONFIG", config: { maxPlayers: Number.NaN } }),
    ],
    [
      "__proto__ en el mensaje",
      JSON.parse('{"type":"action","ref":0,"action":{"type":"END_PHASE"},"__proto__":{"a":1}}'),
    ],
    ["__proto__ en la acción", accion(JSON.parse('{"type":"END_PHASE","__proto__":1}'))],
    [
      "objeto de clase",
      new (class Mensaje {
        type = "resync";
      })(),
    ],
  ];

  it.each(rechazados)("%s", (_nombre, entrada) => {
    expect(validarMensaje(entrada)).toEqual({ ok: false, error: "INVALID_ACTION" });
  });

  it("no lanza con getters que lanzan ni con proxies hostiles", () => {
    const hostil = {
      type: "action",
      get ref(): number {
        throw new Error("boom");
      },
      action: place,
    };
    expect(validarMensaje(hostil)).toEqual({ ok: false, error: "INVALID_ACTION" });
    const proxy = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error("boom");
        },
        getPrototypeOf() {
          throw new Error("boom");
        },
      },
    );
    expect(validarMensaje(proxy)).toEqual({ ok: false, error: "INVALID_ACTION" });
  });

  it("no modifica el mensaje ni contamina Object.prototype", () => {
    const m = JSON.parse(
      '{"type":"action","ref":1,"action":{"type":"UPDATE_CONFIG","config":{"__proto__":{"polluted":true}}}}',
    );
    const copia = structuredClone(m);
    validarMensaje(m);
    expect(m).toEqual(copia);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe("validarMensaje: propiedades", () => {
  it("con JSON arbitrario nunca lanza y devuelve un resultado bien formado", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (x) => {
        const r = validarMensaje(x);
        if (r.ok) expect(["action", "resync"]).toContain(r.mensaje.type);
        else expect(r.error).toBe("INVALID_ACTION");
      }),
      { numRuns: 2000 },
    );
  });

  it("con cualquier valor (no solo JSON) nunca lanza", () => {
    fc.assert(
      fc.property(
        fc.anything({
          withBigInt: true,
          withDate: true,
          withMap: true,
          withSet: true,
          withNullPrototype: true,
          withTypedArray: true,
        }),
        (x) => {
          expect(() => validarMensaje(x)).not.toThrow();
        },
      ),
      { numRuns: 1000 },
    );
  });

  it("con mensajes casi válidos (mutaciones de uno bueno) nunca lanza", () => {
    const tipos = fc.constantFrom("PLACE", "ATTACK", "UPDATE_CONFIG", "TRADE_CARDS", "x");
    fc.assert(
      fc.property(tipos, fc.jsonValue(), fc.jsonValue(), fc.jsonValue(), (type, ref, a, b) => {
        const r = validarMensaje({
          type: "action",
          ref,
          action: { type, territory: a, count: b, config: a, cardIds: b },
        });
        if (r.ok) expect(r.mensaje.type).toBe("action");
      }),
      { numRuns: 1000 },
    );
  });

  it("todo mensaje aceptado reproduce exactamente la entrada (sin claves añadidas ni perdidas)", () => {
    const valido = fc.oneof(
      fc.record({
        type: fc.constant("action"),
        ref: fc.integer({ min: 0, max: 2 ** 31 }),
        action: fc.record({
          type: fc.constant("PLACE"),
          territory: fc.string({ maxLength: 64 }),
          count: fc.integer(),
        }),
      }),
      fc.record({
        type: fc.constant("action"),
        ref: fc.integer({ min: 0, max: 2 ** 31 }),
        action: fc.record({
          type: fc.constant("FORTIFY"),
          from: fc.string({ maxLength: 64 }),
          to: fc.string({ maxLength: 64 }),
          count: fc.integer({ min: -1000, max: 1000 }),
        }),
      }),
    );
    fc.assert(
      fc.property(valido, (m) => {
        const r = validarMensaje(m);
        expect(r.ok).toBe(true);
        if (r.ok) expect(r.mensaje).toEqual(m);
      }),
    );
  });
});

describe("normalizarNombre", () => {
  it("recorta espacios", () => {
    expect(normalizarNombre("  Ana  ")).toBe("Ana");
  });

  it("normaliza a NFC", () => {
    expect(normalizarNombre("Jose\u0301")).toBe("José");
    expect(normalizarNombre("Jose\u0301")?.length).toBe(4);
  });

  it("quita caracteres de control, también dentro del nombre", () => {
    expect(normalizarNombre("A\u0000n\u0007a\n")).toBe("Ana");
    expect(normalizarNombre("A\u2028na")).toBe("Ana");
    expect(normalizarNombre("\u0000\u001f")).toBeNull();
  });

  it("devuelve null con vacío, solo espacios o algo que no es cadena", () => {
    for (const x of ["", "   ", null, undefined, 3, {}, [], true]) {
      expect(normalizarNombre(x)).toBeNull();
    }
  });

  it("acepta 20 caracteres y rechaza 21 (cuenta caracteres, no unidades UTF-16)", () => {
    expect(normalizarNombre("a".repeat(20))).toBe("a".repeat(20));
    expect(normalizarNombre("a".repeat(21))).toBeNull();
    expect(normalizarNombre("😀".repeat(20))).toBe("😀".repeat(20));
    expect(normalizarNombre("😀".repeat(21))).toBeNull();
  });

  it("los espacios de los extremos no cuentan para el límite", () => {
    expect(normalizarNombre(` ${"a".repeat(20)} `)).toBe("a".repeat(20));
  });

  it("propiedad: si devuelve un nombre, es NFC, sin control, recortado y de 1 a 20 caracteres", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary" }), (s) => {
        const n = normalizarNombre(s);
        if (n === null) return;
        expect(n).toBe(n.normalize("NFC"));
        expect(n).toBe(n.trim());
        expect(/[\p{Cc}]/u.test(n)).toBe(false);
        expect([...n].length).toBeGreaterThanOrEqual(1);
        expect([...n].length).toBeLessThanOrEqual(MAX_NOMBRE);
        expect(normalizarNombre(n)).toBe(n); // idempotente
      }),
      { numRuns: 1000 },
    );
  });
});
