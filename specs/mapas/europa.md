# SPEC-MAP-006: Diseño del mapa `europa`

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-15 |
| Relacionadas | SPEC-MAP-001 (formato), ADR-0018, ADR-0024, ADR-0033 |

39 territorios en 8 regiones y 82 conexiones, para 2–6 jugadores. La etiqueta de zona es «Región». Usa las **reglas normales** del juego: no es la variante «Risk Europa» (con capitales, reyes y construcción), que sería un modo aparte.

| Región | Bono | Territorios |
|---|---|---|
| Islas del Norte | 3 | Islandia, Irlanda, Escocia, Inglaterra |
| Iberia | 2 | Portugal, Castilla, Aragón, Andalucía |
| Galia | 3 | Norte de Francia, Sur de Francia, Benelux |
| Europa Central | 5 | Norte de Alemania, Baviera, Polonia, Bohemia, Alpes, Hungría |
| Países Nórdicos | 3 | Dinamarca, Noruega, Suecia, Finlandia |
| Italia | 2 | Norte de Italia, Sur de Italia, Cerdeña y Córcega |
| Balcanes | 5 | Croacia y Bosnia, Serbia, Albania y Macedonia, Grecia, Bulgaria, Rumania, Turquía |
| Europa del Este | 6 | Países Bálticos, Bielorrusia, Kiev, Crimea y Donbás, Moscú, Arcángel, Volga, Cáucaso Norte |

- Fuente del dibujo: `tools/mapas/europa.def.mjs`. Las divisiones son propias y las misiones y bonos están en `packages/shared/maps/fuentes/europa.juego.json`.
- El mar de Mármara se rellena y Turquía es un solo territorio a los dos lados.
- Simulación rápida con bots (60 partidas por combinación, 3 a 6 jugadores): todas terminan (56–70 turnos de media en conquista mundial). Iberia es la región que más se conserva (6 turnos) y las misiones de dos regiones ganan menos que las de ocupar, igual que en `mundo` y `clasico`. Se repite con `MAPAS=europa corepack pnpm calibrate --partidas 60`.

## Criterios de aceptación
- [x] CA-1: pasa el validador (`corepack pnpm validate:maps`) y las pruebas del generador.
- [x] CA-2: se ofrece en «Partida local» y en la sala en línea, y una partida con bots termina.
