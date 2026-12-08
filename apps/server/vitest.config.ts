import { defineConfig } from "vitest/config";

// Pruebas del servidor: entorno Node. Las de red usan puertos efímeros y cierran todo.
export default defineConfig({
  test: {
    environment: "node",
    include: ["test/**/*.test.ts"],
    testTimeout: 20000,
    // Las pruebas de persistencia fuerzan la recogida de basura para que libsql suelte el
    // archivo temporal antes de borrarlo (Windows).
    execArgv: ["--expose-gc"],
  },
});
