import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Cliente web: Vite + React. Las pruebas corren en jsdom (SPEC-ARQ-005 §7).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/preparar.ts"],
    css: false,
  },
});
