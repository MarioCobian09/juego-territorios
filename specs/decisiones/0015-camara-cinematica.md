# ADR-0015: Cámara con zoom libre y vista cinemática de batalla

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-UX-004, SPEC-UX-002 |

## Contexto
La referencia de experiencia del grupo es un tablero digital que se acerca a cada batalla (encuadra los dos territorios, oscurece el resto y muestra dados y contendientes) y luego vuelve a la vista general. Esto aporta emoción y deja claro, también a los espectadores, qué está pasando.

## Decisión
- La cámara es la transformación de un contenedor de Pixi, interpolada con GSAP.
- Tiene los modos general, libre, foco de turno, batalla y seguimiento (SPEC-UX-004).
- La vista de batalla es configurable por cada jugador (siempre / solo ataques grandes / nunca).
- La presentación (placas, dados, franja de combate) es de **diseño propio**; se toma la idea de experiencia, no el arte.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Mapa fijo sin zoom | Simple | Poco legible en mapas grandes; menos emoción |
| Pantalla de batalla separada (cambio de escena) | Muy vistoso | Se pierde el contexto del mapa; más arte que producir |

## Consecuencias
- **Positivas:** la batalla se vive en el mapa mismo; funciona igual para los espectadores.
- **Negativas:** hay que cuidar que la cámara no "pelee" con el jugador (se pausa durante la interacción manual).
