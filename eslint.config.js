// Configuración de ESLint (flat config) para todo el monorepo.
import { builtinModules } from "node:module";
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

const MENSAJE_RUTA_INTERNA =
  "Importa solo desde '@territorios/shared' (su punto de entrada), no desde rutas internas.";

// SPEC-ARQ-003 §4: cliente y servidor no se importan entre sí; solo comparten @territorios/shared.
const PATRON_SERVIDOR = {
  group: ["**/apps/server/**", "@territorios/server", "@territorios/server/*"],
  message: "El cliente no importa del servidor: solo comparten '@territorios/shared'.",
};
const PATRON_CLIENTE = {
  group: ["**/apps/client/**", "@territorios/client", "@territorios/client/*"],
  message: "El servidor no importa del cliente: solo comparten '@territorios/shared'.",
};

/** Regla del cliente: de '@territorios/shared' solo tipos y, como mucho, los nombres permitidos. */
function reglaImportacionesCliente(nombresPermitidos) {
  return {
    paths: [
      {
        name: "@territorios/shared",
        allowTypeImports: true,
        allowImportNames: nombresPermitidos,
        message:
          "Fuera de src/sesion solo se importan tipos del motor (import type). " +
          "Los valores del motor viven detrás de la sesión (SPEC-ARQ-005 §2).",
      },
    ],
    patterns: [
      { group: ["@territorios/shared/*"], message: MENSAJE_RUTA_INTERNA },
      PATRON_SERVIDOR,
    ],
  };
}

export default tseslint.config(
  {
    // tools/mapas tiene su propio package.json y no forma parte del workspace.
    ignores: ["tools/**", "**/dist/**", "**/dist-e2e/**", "**/node_modules/**"],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // El motor de reglas es puro y determinista (SPEC-ARQ-003 §4, ADR-0005, ADR-0007):
    // nada de azar propio, reloj, red, módulos de Node ni require.
    files: ["packages/shared/src/engine/**"],
    rules: {
      "no-restricted-properties": [
        "error",
        {
          object: "Math",
          property: "random",
          message: "El motor usa el RNG inyectado, no Math.random.",
        },
        {
          object: "Date",
          property: "now",
          message: "El motor recibe el tiempo como parámetro, no usa Date.now.",
        },
      ],
      "no-restricted-globals": [
        "error",
        {
          name: "Date",
          message: "El motor no usa el reloj (Date): el tiempo llega como parámetro.",
        },
        { name: "fetch", message: "El motor no hace red." },
        { name: "require", message: "Usa import de ES modules." },
        { name: "performance", message: "El motor no usa el reloj (performance)." },
        { name: "crypto", message: "El motor usa el RNG inyectado, no crypto." },
        { name: "process", message: "El motor no depende del proceso de Node." },
        { name: "setTimeout", message: "El motor no programa temporizadores." },
        { name: "setInterval", message: "El motor no programa temporizadores." },
      ],
      "no-restricted-imports": [
        "error",
        {
          // Módulos de Node sin prefijo (fs, path, fs/promises, …), con nombre exacto
          // para no bloquear archivos propios como "./path".
          paths: builtinModules.map((nombre) => ({
            name: nombre,
            message: "El motor no importa módulos de Node.",
          })),
          patterns: [{ group: ["node:*"], message: "El motor no importa módulos de Node." }],
        },
      ],
    },
  },
  {
    // Cliente web (SPEC-ARQ-005 §2): reglas de hooks de React.
    files: ["apps/client/**/*.{ts,tsx}"],
    ...reactHooks.configs.flat.recommended,
  },
  {
    // Capas del cliente: solo sesion/** (local, remota y común) importa VALORES del motor; el resto
    // importa únicamente tipos (`import type`). Tampoco se importan rutas internas.
    files: ["apps/client/src/**/*.{ts,tsx}"],
    ignores: ["apps/client/src/sesion/**", "apps/client/src/mapa/**"],
    rules: {
      "no-restricted-imports": ["error", reglaImportacionesCliente([])],
    },
  },
  {
    // Datos de mapa: src/mapa/ puede importar solo getMap y neighbors (datos, no motor).
    files: ["apps/client/src/mapa/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", reglaImportacionesCliente(["getMap", "neighbors"])],
    },
  },
  {
    // sesion/** (local, remota y común) es la única capa que habla con el motor: sin restricción
    // de valores, pero tampoco rutas internas del paquete.
    files: ["apps/client/src/sesion/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@territorios/shared/*"], message: MENSAJE_RUTA_INTERNA },
            PATRON_SERVIDOR,
          ],
        },
      ],
    },
  },
  {
    // Servidor (Fase 2): no importa nada del cliente ni rutas internas de shared.
    files: ["apps/server/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@territorios/shared/*"], message: MENSAJE_RUTA_INTERNA },
            PATRON_CLIENTE,
          ],
        },
      ],
    },
  },
);
