# SPEC-MAP-005: Diseño del mapa `mexico`

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-15 |
| Relacionadas | SPEC-MAP-001 (formato), ADR-0032 |

Los 32 estados en 6 regiones: Noroeste (+5), Noreste (+3), Occidente (+4), Centro (+6), Sur (+3) y Península (+2). El estilo (fronteras rectas, estados chicos agrandados) y la ruta marítima Baja California Sur–Sinaloa están en el ADR-0032. Fuente: `tools/mapas/mexico.def.mjs` y `packages/shared/maps/fuentes/mexico.juego.json`. Simulación rápida con bots (60 partidas por combinación): todas terminan (53–62 turnos de media en conquista mundial); Península es la región que más se conserva (6 turnos).
