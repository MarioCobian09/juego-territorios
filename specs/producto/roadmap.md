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

## Fase 2: Multijugador (implementada; pendiente de la noche de prueba con amigos)
**Specs:** SPEC-ARQ-001, SPEC-ARQ-002, SPEC-ARQ-004
- Servidor Colyseus autoritativo; lobby con código de sala; espectadores; reconexión; temporizador.
- Persistencia en SQLite; `pnpm start` en un solo puerto; prueba con Cloudflare Tunnel.

**Salida:** criterios CA-1 a CA-4 de SPEC-PRD-001 con amigos reales.

**Plan:** [`2026-12-07-fase-2-multijugador.md`](../planes/2026-12-07-fase-2-multijugador.md) (10 tareas; ADR-0027). Specs aceptadas: SPEC-ARQ-001, SPEC-ARQ-002 y SPEC-ARQ-004.

**Estado (2026-12-08):** Fase 2 implementada; pendiente de la noche de prueba con amigos. La prueba de punta a punta multijugador (`corepack pnpm e2e:multi`) arranca el servidor real y juega con tres humanos en navegadores independientes (390×844, 1280×800 y 360×740) más un bot y un espectador: entran por el enlace de invitación, juegan solo con toques su primer turno, uno recarga y vuelve a su asiento, el servidor se detiene y se vuelve a levantar sobre el mismo archivo y puerto y los clientes reconectan solos, el temporizador juega la segunda ronda hasta `GAME_OVER` y un cliente de Node con acciones basura no cambia el estado; además se comprueba por los fotogramas WebSocket que nadie recibe lo privado de otro. CA-1 a CA-4 de SPEC-PRD-001 con amigos reales y CA-2 de SPEC-ARQ-004 (túnel de Cloudflare) quedan sin marcar hasta que el usuario haga la noche de prueba: lista de comprobación en [`2026-12-07-fase-2-pendientes.md`](../planes/2026-12-07-fase-2-pendientes.md). Lo que queda fuera de la fase: esa misma lista de pendientes.

## Diseño visual (mini-fase, en curso)

Rediseño pantalla por pantalla antes de la noche de prueba: nombre «Bastión» y Inicio con mapa azul animado (ADR-0028). Siguen Preparar, Lobby/Unirse, Partida y Resultados.

## Fase 3: Pulido ("se siente vivo")
**Specs:** SPEC-UX-002, SPEC-UX-003 completa, SPEC-UX-004 completa
- Vista cinemática de batalla, cola de animaciones y todo el catálogo de animaciones.
- Probabilidades, panel de objetivo, mensajes de ayuda.
- Audio, chat y pantalla de resultados.

**Estado (2026-12-15):** implementada (ADR-0029 a ADR-0033): batalla con dados 3D, probabilidades, misión, sonido, música, cambio de turno, votación sobre ausentes, pintura de la conquista desde el borde de ataque, tropas que viajan, canje animado, confeti, mensajes de ayuda y chat. Falta la noche de juego oficial.

**Salida:** primera "noche de juego" oficial con amigos. 🎉

## Fase 4: Contenido y variantes
- Mapa `europa`; después, otros según lo pida el grupo.
- Franja de combate en la vista de batalla.
- Bots, repeticiones, inicio de sesión con Discord y estadísticas.
- Migración a la nube (ADR-0009), con PostgreSQL.

**Estado (2026-12-15):** hechos `europa` (y `mexico`), la franja de combate, los bots, las repeticiones y las estadísticas (ADR-0033). **Pendientes**, porque necesitan cuentas y credenciales del usuario: inicio de sesión con Discord y migración a la nube con PostgreSQL. Aparte: personajes animados y el modo «Reinos» (SPEC-REG-004).

**Añadido (ADR-0034):** tutorial en el turno, sala por pestañas, zonas con bono en el mapa, hasta 10 jugadores y tres mapas inventados.

**Añadido (ADR-0035, ADR-0036):** modo «Reinos» jugable en local y en línea, con bots, tutorial propio y aspecto antiguo; preparado el alojamiento en Render ([guía](../arquitectura/alojamiento.md)). Publicarlo queda en manos del usuario. Siguen pendientes: personajes animados, Discord y las misiones del reino.

**Añadido (ADR-0037):** Europa completa, costas naturales en los mapas inventados, mapas `japon`, `norteamerica` y `britanicas`, y en «Reinos» coronas y figuras en el mapa y mercenarios por los que se puja.

**Añadido (ADR-0038):** música en tramos cortos que cambia según cómo va cada jugador, dados que no se descolocan con ataques seguidos y diez colores de jugador nuevos.

**Añadido (ADR-0039 a ADR-0042):** misión y preparación claras, crear partida rediseñado, botones y estadísticas en vivo, pantalla final con el mapa, relieve y capitales en 3D, reloj en pausa durante las batallas y refuerzos por capitales.

**Añadido (ADR-0043):** dinámicas de mapa opcionales: arsenal (bomba), puerto (atacar una costa lejana) y fortaleza (blindaje).

**Añadido (ADR-0044 y ADR-0045):** la música sigue a quien tiene el turno; terreno con montañas y bases militares iluminadas por el mismo sol, y tarjeta de fase más limpia.

**Añadido (ADR-0046):** las dinámicas de mapa, animadas en 3D: arsenal y puerto, misil con explosión, barco que navega hasta la costa atacada y placa de acero que cae sobre lo blindado y se rompe al conquistarlo.

**Añadido (ADR-0047):** «Reinos» en 3D: relieve a tinta, las 15 ciudades con su monumento, tropas y bosques en miniatura; marchas, asaltos y castillos que se ven ocurrir, y la batalla en un campo 3D.

**Añadido (ADR-0048 a ADR-0050):** preparación y poderes más claros (se usan tocando el mapa), lugares especiales al azar con fortaleza, fábrica, aeropuerto y antimisiles, todo lo de los demás se ve ocurrir, aviso cuando alguien se va y presentación del mapa al empezar.

**Añadido (ADR-0051):** «Reinos» se explica mientras se juega (presentación animada, lecciones, consejos, «Qué pasó», libro de reglas y batalla contada), con música antigua propia y letras mayores.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | `mundo` pasa a ser el primer mapa (Fase 1); los modos y la asistencia entran en la Fase 0; la cámara se reparte entre las Fases 1 y 3. |
| 2026-12-05 | Fase 0 terminada (rama `fase-0-motor`). |
| 2026-12-05 | Fase 1 redefinida: cliente con SVG (sin PixiJS), interfaz táctil y adaptable, relevo y guardado local (ADR-0025, ADR-0026, SPEC-ARQ-005). |
| 2026-12-07 | Fase 1 terminada (rama `fase-1-cliente`). |
| 2026-12-08 | Fase 2 implementada (rama `fase-2-multijugador`); pendiente de la noche de prueba con amigos (SPEC-PRD-001 CA-1 a CA-4 reales y SPEC-ARQ-004 CA-2). |
| 2026-12-07 | Plan de la Fase 2 (rama `fase-2-multijugador`); SPEC-ARQ-001 y SPEC-ARQ-004 aceptadas para la fase. |
