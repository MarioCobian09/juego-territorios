# SPEC-MAP-006: Diseño del mapa `europa`

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-15 |
| Relacionadas | SPEC-MAP-001 (formato), ADR-0018, ADR-0024, ADR-0033, ADR-0037 |

49 territorios en 10 regiones y 102 conexiones, para 2–6 jugadores. La etiqueta de zona es «Región». Se juega con las reglas normales y es también el tablero del modo «Reinos» (SPEC-REG-004).

| Región | Bono | Territorios |
|---|---|---|
| Islas Británicas | 3 | Irlanda, Escocia, Gales, Inglaterra |
| Reinos del Norte | 3 | Noruega, Suecia, Finlandia, Dinamarca |
| Iberia | 4 | Portugal, León y Castilla, Navarra, Barcelona, Valencia, Granada |
| Galia | 4 | Normandía, Bretaña, Francia, Borgoña, Lorena |
| Sacro Imperio | 5 | Frisia, Sajonia, Franconia, Baviera, Suabia, Bohemia |
| Italia | 3 | Lombardía, Venecia, Roma, Reino de Sicilia, Cerdeña |
| Coronas del Este | 4 | Pomerania, Prusia, Polonia, Tierras Altas, Hungría |
| Tierras de Rus | 5 | Estonia, Lituania, Nóvgorod, Smolensk, Pólotsk, Rutenia, Galitzia |
| Bizancio | 3 | Serbia, Bulgaria, Grecia, Constantinopla |
| Berbería | 2 | Marruecos, Argelia, Túnez |

- Fuente del dibujo: `tools/mapas/europa.def.mjs`. Las divisiones son propias y las misiones y bonos están en `packages/shared/maps/fuentes/europa.juego.json`.
- Constantinopla es un solo territorio a los dos lados del estrecho.
- Con bots (15 partidas por combinación, 3 a 6 jugadores) todas terminan. Se repite con `MAPAS=europa corepack pnpm calibrate --partidas 15`.

## Criterios de aceptación
- [x] CA-1: pasa el validador (`corepack pnpm validate:maps`) y las pruebas del generador.
- [x] CA-2: se ofrece en «Partida local» y en la sala en línea, y una partida con bots termina.
