// Lanza `node --test` con la variable de entorno MAPA fijada (sin dependencias; funciona en Windows).
// Uso: node probar.mjs <mapa> <archivo-de-prueba>...
import { spawnSync } from "node:child_process";
const [mapa, ...archivos] = process.argv.slice(2);
const r = spawnSync(process.execPath, ["--test", "--test-concurrency=1", ...archivos], { stdio: "inherit", env: { ...process.env, MAPA: mapa } });
process.exit(r.status ?? 1);
