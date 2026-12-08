import { defineConfig } from "vitest/config";

// Pruebas del motor: entorno Node, sin navegador.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    // Algunas pruebas juegan partidas enteras y, con la máquina cargada, superan los 5 s por defecto.
    testTimeout: 30000,
  },
});
