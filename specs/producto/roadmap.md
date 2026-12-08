# SPEC-PRD-002: Roadmap por fases

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-PRD-001, ADR-0016 |

Cada fase termina cuando se cumplen sus criterios de salida. Una fase no empieza hasta que sus specs están en estado `Aceptada`.

## Fase 0: Motor de reglas ✅ (terminada el 2026-12-05)
**Specs:** SPEC-REG-001, SPEC-REG-002, SPEC-REG-003, SPEC-ARQ-002 (tipos), SPEC-ARQ-003, SPEC-UX-003 §4–5 (funciones del motor)
- Monorepo con pnpm, TypeScript, Vitest y ESLint.
- Tipos del protocolo; PRNG con semilla.
- `applyAction` completo (reglamento 2016) para los dos presets y los cuatro modos.
- `validActions`, `attackOdds`, `suggest*` y `missionProgress`.
- Mapa `prueba` en JSON y validador de mapas.
- JSON del grafo de `mundo` (sin arte) y **simulaciones de calibración** de bonos y misiones (SPEC-MAP-003 §9).

**Salida:** pruebas que simulan partidas completas entre jugadores aleatorios en cada preset y modo, hasta que hay ganador; todos los CA de las specs REG en verde.

**Resultado:** 346 pruebas; partidas completas con bots en los dos presets, los cuatro modos y de 2 a 6 jugadores, todas con ganador; calibración de `mundo` y `clasico` en [`calibracion.md`](../mapas/calibracion.md) (CA-5 se cumple; las misiones de dos continentes quedan bajas con bots, pendiente de decidir).

## Fase 1: Mapa mundial + juego local (hot-seat) ✅ (terminada el 2026-12-07)
**Specs:** SPEC-UX-001, SPEC-ARQ-005, SPEC-UX-004 (cámara libre), SPEC-MAP-001; ADR-0025, ADR-0026
- Cliente con Vite, React y TypeScript; el mapa (`mundo` y `clasico`) se dibuja como SVG con zoom y desplazamiento (PixiJS llega en la Fase 3).
- Interfaz táctil y adaptable (celular y computadora): barra de fase siempre visible, panel que pregunta «¿qué quieres hacer?», ejércitos como números con `[−] n [+]`.
- Varios jugadores (y bots) por turnos en el mismo navegador, con pantalla de relevo y guardado de la partida.

**Salida:** una partida completa en `mundo` y otra en `clasico` en un solo navegador, probadas de punta a punta en pantalla de celular y de escritorio.

**Resultado:** cliente completo (`corepack pnpm dev`); partidas completas en `mundo` y `clasico` con bots, de 1 a 3 humanos, probadas de punta a punta en 390×844 y 1280×800 (`corepack pnpm e2e`); CA-1 a CA-7 de SPEC-UX-001 y CA-1 a CA-6 de SPEC-ARQ-005 cumplidos. Lo que queda: [`2026-12-05-fase-1-pendientes.md`](../planes/2026-12-05-fase-1-pendientes.md).

## Fase 2: Multijugador
**Specs:** SPEC-ARQ-001, SPEC-ARQ-002, SPEC-ARQ-004
- Servidor Colyseus autoritativo; lobby con código de sala; espectadores; reconexión; temporizador.
- Persistencia en SQLite; `pnpm start` en un solo puerto; prueba con Cloudflare Tunnel.

**Salida:** criterios CA-1 a CA-4 de SPEC-PRD-001 con amigos reales.

**Plan:** [`2026-12-07-fase-2-multijugador.md`](../planes/2026-12-07-fase-2-multijugador.md) (10 tareas; ADR-0027). Specs aceptadas: SPEC-ARQ-001, SPEC-ARQ-002 y SPEC-ARQ-004.

## Fase 3: Pulido ("se siente vivo")
**Specs:** SPEC-UX-002, SPEC-UX-003 completa, SPEC-UX-004 completa
- Vista cinemática de batalla, cola de animaciones y todo el catálogo de animaciones.
- Probabilidades, panel de objetivo, mensajes de ayuda.
- Audio, chat y pantalla de resultados.

**Salida:** primera "noche de juego" oficial con amigos. 🎉

## Fase 4: Contenido y variantes
- Mapa `europa`; después, otros según lo pida el grupo.
- Franja de combate en la vista de batalla.
- Bots, repeticiones, inicio de sesión con Discord y estadísticas.
- Migración a la nube (ADR-0009), con PostgreSQL.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | `mundo` pasa a ser el primer mapa (Fase 1); los modos y la asistencia entran en la Fase 0; la cámara se reparte entre las Fases 1 y 3. |
| 2026-12-05 | Fase 0 terminada (rama `fase-0-motor`). |
| 2026-12-05 | Fase 1 redefinida: cliente con SVG (sin PixiJS), interfaz táctil y adaptable, relevo y guardado local (ADR-0025, ADR-0026, SPEC-ARQ-005). |
| 2026-12-07 | Fase 1 terminada (rama `fase-1-cliente`). |
| 2026-12-07 | Plan de la Fase 2 (rama `fase-2-multijugador`); SPEC-ARQ-001 y SPEC-ARQ-004 aceptadas para la fase. |
