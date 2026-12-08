# @territorios/client

Cliente web: React (interfaz) + Vite. (PixiJS, GSAP y Howler llegan en tareas posteriores.)

- Specs: [SPEC-UX-001](../../specs/experiencia/interfaz.md), [SPEC-UX-002](../../specs/experiencia/animaciones-audio.md), [SPEC-ARQ-005](../../specs/arquitectura/cliente.md)
- Decisión: [ADR-0004](../../specs/decisiones/0004-react-pixijs.md)

## Comandos (desde la raíz)

`corepack pnpm dev` · `build` · `test` · `lint` · `typecheck`

## Capas e importaciones

Solo `src/sesion/**` (`local`, `remota` y `comun`) importa valores del motor de `@territorios/shared`. El resto importa
únicamente tipos (`import type`). `src/mapa/` puede importar además `getMap` y `neighbors` (datos de
mapa). Nadie importa rutas internas del paquete. Lo impone `no-restricted-imports` en
`eslint.config.js` y lo prueba `test/importaciones.test.ts`.
