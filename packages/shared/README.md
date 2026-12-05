# @territorios/shared

Motor de reglas puro, tipos del protocolo y datos de mapas, compartidos por el cliente y el servidor.

- Specs: [SPEC-REG-001](../../specs/reglas/reglas-base.md), [SPEC-REG-002](../../specs/reglas/configuracion-partida.md), [SPEC-MAP-001](../../specs/mapas/formato-mapas.md)
- Decisiones: [ADR-0005](../../specs/decisiones/0005-motor-reglas-puro.md), [ADR-0007](../../specs/decisiones/0007-azar-en-servidor.md)

Estado: Fase 0 en curso. Ya está el andamiaje del paquete (TypeScript estricto, Vitest y una prueba de humo); el motor se construye en `src/engine/`.

- `pnpm test`: pruebas (`vitest run`).
- `pnpm typecheck`: comprobación de tipos (`tsc --noEmit`).
- `pnpm validate:maps`, `pnpm export:maps`, `pnpm calibrate`: ejecutan con `tsx` los scripts de `scripts/` (llegan en tareas posteriores).

Regla de ESLint: el código de `src/engine/**` no puede usar `Math.random`, `Date`, `fetch`, `require` ni importar `node:*` (motor puro y determinista, SPEC-ARQ-003 §4).
