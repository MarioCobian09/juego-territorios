// Validación estructural de lo que llega del cliente (SPEC-ARQ-002, foco de revisión 2):
// ningún mensaje toca el motor sin pasar por `validarMensaje`. Es una validación de forma, no
// de reglas: las reglas las comprueba el motor. Nunca lanza, sea cual sea la entrada.
import { jugadaValida } from "../reinos/publico";
import { MAX_CHAT, MAX_NOMBRE, type MensajeCliente } from "./mensajes";
import type { Action, ErrorCode, PlayerColor } from "./tipos";

/** Longitud máxima de cualquier cadena de un mensaje (ids de territorio, carta, jugador…). */
const MAX_CADENA = 64;
/** Cota superior de `ref` (2³¹). */
const MAX_REF = 2 ** 31;

const COLORES: readonly unknown[] = [
  "red",
  "blue",
  "green",
  "yellow",
  "purple",
  "orange",
  "gold",
  "violet",
  "brown",
  "lime",
] satisfies PlayerColor[];

/** Claves que nunca se aceptan en un objeto del cliente (contaminación de prototipos). */
const CLAVES_PROHIBIDAS: readonly string[] = ["__proto__", "constructor", "prototype"];

/** Claves de `Partial<GameConfig>` (más `preset`) que acepta `UPDATE_CONFIG`. */
const CLAVES_CONFIG: readonly string[] = [
  "preset",
  "mapId",
  "maxPlayers",
  "mode",
  "territoryDistribution",
  "initialPlacement",
  "defenderDice",
  "turnTimerSeconds",
  "hqChoice",
  "allowAutoAttack",
  "showOdds",
  "allowSpectators",
  "fogOfWar",
  "dynamics",
];

/** Claves de un `GameMode`. */
const CLAVES_MODO: readonly string[] = ["type", "short", "rounds"];

/** Profundidad máxima de `config`: config (1) → mode (2) → valores (3). */
const PROFUNDIDAD_CONFIG = 3;

type Objeto = Record<string, unknown>;

/** ¿Es un objeto plano (literal o de `JSON.parse`), sin ser arreglo ni instancia de clase? */
function esObjeto(x: unknown): x is Objeto {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return false;
  const proto: unknown = Object.getPrototypeOf(x);
  return proto === Object.prototype || proto === null;
}

/** ¿Tiene `o` exactamente estas claves propias (las opcionales pueden faltar)? */
function clavesExactas(
  o: Objeto,
  requeridas: readonly string[],
  opcionales: readonly string[] = [],
) {
  const claves = Object.keys(o);
  if (claves.some((k) => CLAVES_PROHIBIDAS.includes(k))) return false;
  if (!requeridas.every((k) => Object.hasOwn(o, k))) return false;
  return claves.every((k) => requeridas.includes(k) || opcionales.includes(k));
}

function esCadena(x: unknown): x is string {
  return typeof x === "string" && x.length <= MAX_CADENA;
}

function esEntero(x: unknown): x is number {
  return typeof x === "number" && Number.isSafeInteger(x);
}

/** Valor escalar permitido dentro de `config`. */
function esEscalar(x: unknown): boolean {
  return (
    x === null ||
    typeof x === "boolean" ||
    esCadena(x) ||
    (typeof x === "number" && Number.isFinite(x))
  );
}

/** `config` de UPDATE_CONFIG: solo claves conocidas, valores escalares y un `mode` plano. */
function configValida(x: unknown, profundidad = 1): boolean {
  if (profundidad > PROFUNDIDAD_CONFIG || !esObjeto(x)) return false;
  const claves = Object.keys(x);
  if (claves.some((k) => CLAVES_PROHIBIDAS.includes(k) || !CLAVES_CONFIG.includes(k))) return false;
  return claves.every((k) => {
    const v = x[k];
    if (k !== "mode") return esEscalar(v);
    if (!esObjeto(v) || profundidad + 1 > PROFUNDIDAD_CONFIG) return false;
    const ks = Object.keys(v);
    if (ks.some((c) => CLAVES_PROHIBIDAS.includes(c) || !CLAVES_MODO.includes(c))) return false;
    return ks.every((c) => esEscalar(v[c]));
  });
}

/** ¿Es `a` una acción con la forma exacta de alguna variante de `Action`? */
function accionValida(a: unknown): a is Action {
  if (!esObjeto(a) || typeof a.type !== "string") return false;
  switch (a.type) {
    case "SET_READY":
      return clavesExactas(a, ["type", "ready"]) && typeof a.ready === "boolean";
    case "PICK_COLOR":
      return clavesExactas(a, ["type", "color"]) && COLORES.includes(a.color);
    case "UPDATE_CONFIG":
      return clavesExactas(a, ["type", "config"]) && configValida(a.config);
    case "START_GAME":
    case "ADD_BOT":
    case "CONFIRM_PLACEMENT":
    case "SKIP_TURN":
    case "END_PHASE":
      return clavesExactas(a, ["type"]);
    case "MOVE_AFTER_CONQUEST":
      return clavesExactas(a, ["type", "count"]) && esEntero(a.count);
    case "SET_TURN_TIMER":
      return (
        clavesExactas(a, ["type", "seconds"]) &&
        (a.seconds === null ||
          (typeof a.seconds === "number" &&
            Number.isInteger(a.seconds) &&
            a.seconds >= 1 &&
            a.seconds <= 3600))
      );
    case "SET_DEFENDER_DICE":
      return (
        clavesExactas(a, ["type", "mode"]) &&
        (a.mode === "auto-max" || a.mode === "defender-chooses")
      );
    case "REMOVE_PLAYER":
      return clavesExactas(a, ["type", "player"]) && esCadena(a.player);
    case "VOTE_ABSENT":
      return (
        clavesExactas(a, ["type", "player", "choice"]) &&
        esCadena(a.player) &&
        (a.choice === "bot" || a.choice === "skip")
      );
    case "CLAIM":
    case "PLACE_NEUTRAL":
    case "CHOOSE_HQ":
    case "SHIELD":
      return clavesExactas(a, ["type", "territory"]) && esCadena(a.territory);
    case "BOMB":
      return (
        clavesExactas(a, ["type", "territory"], ["from"]) &&
        esCadena(a.territory) &&
        (!Object.hasOwn(a, "from") || esCadena(a.from))
      );
    case "PLACE":
    case "UNPLACE":
      return (
        clavesExactas(a, ["type", "territory", "count"]) &&
        esCadena(a.territory) &&
        esEntero(a.count)
      );
    case "DEFEND":
      return clavesExactas(a, ["type", "dice"]) && (a.dice === 1 || a.dice === 2);
    case "TRADE_CARDS":
      return (
        clavesExactas(a, ["type", "cardIds"], ["bonusTerritory"]) &&
        Array.isArray(a.cardIds) &&
        a.cardIds.length === 3 &&
        a.cardIds.every(esCadena) &&
        (!Object.hasOwn(a, "bonusTerritory") || esCadena(a.bonusTerritory))
      );
    case "ATTACK":
      return (
        clavesExactas(a, ["type", "from", "to", "dice"]) &&
        esCadena(a.from) &&
        esCadena(a.to) &&
        (a.dice === 1 || a.dice === 2 || a.dice === 3)
      );
    case "AUTO_ATTACK":
      return (
        clavesExactas(a, ["type", "from", "to", "stopAt"]) &&
        esCadena(a.from) &&
        esCadena(a.to) &&
        esEntero(a.stopAt)
      );
    case "REINOS":
      return clavesExactas(a, ["type", "jugada"]) && jugadaValida(a.jugada);
    case "FORTIFY":
      return (
        clavesExactas(a, ["type", "from", "to", "count"]) &&
        esCadena(a.from) &&
        esCadena(a.to) &&
        esEntero(a.count)
      );
    default:
      return false;
  }
}

/**
 * Valida un mensaje del cliente. Acepta `{type:"action", ref, action}`, `{type:"resync"}`,
 * `{type:"seen", seq}`, `{type:"presence", visible}` y `{type:"chat", text}` (devuelve el texto ya
 * limpio); todo lo demás se rechaza con `INVALID_ACTION`. Rechaza claves de más y tipos erróneos. No
 * lanza nunca.
 */
export function validarMensaje(
  x: unknown,
): { ok: true; mensaje: MensajeCliente } | { ok: false; error: ErrorCode } {
  const invalido = { ok: false, error: "INVALID_ACTION" } as const;
  try {
    if (!esObjeto(x)) return invalido;
    if (x.type === "resync") {
      return clavesExactas(x, ["type"]) ? { ok: true, mensaje: { type: "resync" } } : invalido;
    }
    if (x.type === "seen") {
      const { seq } = x;
      return clavesExactas(x, ["type", "seq"]) && esEntero(seq) && seq >= 0
        ? { ok: true, mensaje: { type: "seen", seq } }
        : invalido;
    }
    if (x.type === "presence") {
      const { visible } = x;
      return clavesExactas(x, ["type", "visible"]) && typeof visible === "boolean"
        ? { ok: true, mensaje: { type: "presence", visible } }
        : invalido;
    }
    if (x.type === "chat") {
      const text = clavesExactas(x, ["type", "text"]) ? normalizarChat(x.text) : null;
      return text === null ? invalido : { ok: true, mensaje: { type: "chat", text } };
    }
    if (x.type !== "action" || !clavesExactas(x, ["type", "ref", "action"])) return invalido;
    const ref = x.ref;
    if (!esEntero(ref) || ref < 0 || ref > MAX_REF) return invalido;
    if (!accionValida(x.action)) return invalido;
    return { ok: true, mensaje: { type: "action", ref, action: x.action } };
  } catch {
    return invalido;
  }
}

// --- Nombres ---

/** Caracteres de control y separadores de línea o párrafo (se eliminan de los nombres). */
const CONTROL = /[\p{Cc}\u2028\u2029]/gu;

/**
 * Limpia un mensaje del chat: NFC, los saltos de línea y demás controles pasan a espacio, recortado.
 * Null si no es una cadena, queda vacío o pasa de `MAX_CHAT` caracteres.
 */
export function normalizarChat(x: unknown): string | null {
  if (typeof x !== "string" || x.length > MAX_CHAT * 4) return null;
  const limpio = x.normalize("NFC").replace(CONTROL, " ").replace(/\s+/g, " ").trim();
  if (limpio.length === 0 || [...limpio].length > MAX_CHAT) return null;
  return limpio;
}

/**
 * Normaliza el nombre de un jugador: NFC, sin caracteres de control, recortado. Devuelve null
 * si no es una cadena, queda vacío o pasa de `MAX_NOMBRE` caracteres (no se trunca).
 */
export function normalizarNombre(x: unknown): string | null {
  if (typeof x !== "string") return null;
  const limpio = x.normalize("NFC").replace(CONTROL, "").trim();
  if (limpio.length === 0 || [...limpio].length > MAX_NOMBRE) return null;
  return limpio;
}
