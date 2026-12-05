// Configuración de ESLint (flat config) para todo el monorepo.
import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    // tools/mapas tiene su propio package.json y no forma parte del workspace.
    ignores: ["tools/**", "**/dist/**", "**/node_modules/**"],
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
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [{ group: ["node:*"], message: "El motor no importa módulos de Node." }],
        },
      ],
    },
  },
);
