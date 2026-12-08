import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Raíz del repositorio: los SVG y datos de los mapas viven en `assets/mapas/` (fuera del
// paquete) y se importan como texto sin copiarlos (src/mapa/recursos.ts).
const raizRepo = fileURLToPath(new URL("../..", import.meta.url));

// Cliente web: Vite + React. Las pruebas corren en jsdom (SPEC-ARQ-005 §7).
export default defineConfig({
  plugins: [react()],
  server: { fs: { allow: [raizRepo] } },
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/preparar.ts"],
    css: false,
    // Las pruebas de la pantalla de partida juegan preparaciones enteras con toques (user-event).
    testTimeout: 30000,
  },
});
