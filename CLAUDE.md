# Bastión: cómo trabajar en este repo

Juego de conquista de territorios en el navegador, multijugador. Responde al usuario **en español**, breve y sin jerga.

## Reglas
- Rama de trabajo: `diseno/inicio-bastion` (y ramas salidas de ella). **No fusionar a `main`**: lo decide el usuario.
- Guiado por specs (`specs/README.md`): las decisiones van en un ADR nuevo de `specs/decisiones/` y el estado en `specs/producto/roadmap.md`.
- El repo es **público**: nada de fotos de personas, datos privados, reglamentos ni arte de terceros (ADR-0010).
- Diseño: minimalista, táctil primero (667×375 y 1280×800), botones del HUD solo con icono, el botón de cambio de fase siempre activo.
- Atajos de teclado solo en `apps/client/src/ui/atajos.ts`. Fuera de `src/sesion`, el cliente solo hace `import type` de `@territorios/shared`; los valores pasan por `src/sesion/comun/`.
- `.pantalla` tiene una animación con `transform`: lo que sea `position: fixed` va con `createPortal` a `document.body`.
- No publicar ni tocar la base de datos del usuario (`apps/server/data`). Los e2e compilan en `apps/client/dist-e2e`, nunca en `dist`.

## Comandos
- Instalar: `corepack pnpm install`. Pruebas: `npx vitest run` dentro de `packages/shared`, `apps/server` o `apps/client`; tipos con `npx tsc --noEmit -p .`; lint con `npx eslint packages apps`.
- Formato: `npx prettier --write src test e2e` en `apps/client` (en `apps/server` solo los archivos que cambies).
- Mapas: `node tools/mapas/generar.mjs <id>`, `corepack pnpm --filter @territorios/shared export:maps`, `corepack pnpm validate:maps`. Mapas inventados: `specs/mapas/inventados.md`.
- Partidas de punta a punta: `npx tsx e2e/jugar.e2e.ts` (también `modos`, `ausencia`, `multijugador`, `tutorial`) en `apps/client`; necesitan Chrome.
