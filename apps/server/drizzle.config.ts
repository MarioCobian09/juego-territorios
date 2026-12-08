// Configuración de drizzle-kit: `corepack pnpm --filter @territorios/server db:generar`
// genera las migraciones SQL en `drizzle/` a partir de `src/persistence/esquema.ts`.
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/persistence/esquema.ts",
  out: "./drizzle",
});
