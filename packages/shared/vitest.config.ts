import { defineConfig } from "vitest/config";

// Pruebas del motor: entorno Node, sin navegador.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
  },
});
