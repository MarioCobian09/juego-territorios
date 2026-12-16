# SPEC-MAP-007: Mapas inventados (`archipielago`, `pangea`, `corona`)

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-15 |
| Relacionadas | SPEC-MAP-001 (formato), ADR-0034 |

| Mapa | Territorios | Zonas | Jugadores | Idea |
|---|---|---|---|---|
| Archipiélago | 70 | 10 | 2–10 | Siete islas unidas por rutas de mar: pocas entradas, fácil de defender |
| Pangea | 44 | 7 | 2–8 | Un solo continente con dos lagos: todo por tierra, muchos frentes |
| El Anillo | 40 | 6 | 2–8 | Tierra en anillo y una isla en el centro que conecta los cuatro lados |

## Hacer otro
1. Copiar `tools/mapas/pangea.def.mjs` con otro id, manchas, zonas, nombres y semilla.
2. `cd tools/mapas && node juego-ficticio.mjs <id> && node generar.mjs <id> && node probar.mjs <id> pruebas/mapa.test.mjs`.
3. `corepack pnpm --filter @territorios/shared export:maps`, `corepack pnpm validate:maps`, y darlo de alta en `packages/shared/src/maps/registro.ts` y en `MAPAS_OFRECIDOS`.

Bono de una zona: 0,35 × territorios + 0,45 × territorios con entrada desde fuera, redondeado (mínimo 2).

## Comprobado
Con bots, 60 partidas por combinación (conquista y misiones, 3 a 6 jugadores): todas terminan. `archipielago` es el más largo (70 a 114 turnos de media en conquista); `corona`, el más corto (52 a 68). Con 8 y 10 jugadores terminan los cuatro modos (`packages/shared/test/diez-jugadores.test.ts`).
