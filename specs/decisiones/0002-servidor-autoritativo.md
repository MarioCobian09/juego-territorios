# ADR-0002: El servidor tiene la autoridad del juego

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-001, SPEC-ARQ-002 |

## Contexto
En un juego con dados y cartas ocultas, si el cliente calcula los resultados, cualquiera puede hacer trampa desde las herramientas del navegador. Además, todos deben ver exactamente el mismo estado.

## Decisión
El cliente solo envía **intenciones** (`Action`). El servidor valida, tira los dados, calcula el resultado y lo distribuye. El cliente nunca modifica el estado por su cuenta.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Entre pares (P2P, WebRTC) | No necesita servidor | Trampas triviales; NAT y reconexiones complejas |
| El cliente del jugador activo decide | Simple | Trampas; hay que confiar en el navegador de cada uno |
| Predicción optimista en el cliente | Respuesta instantánea | Innecesaria en un juego por turnos; agrega complejidad |

## Consecuencias
- **Positivas:** juego justo y una única fuente de verdad; los espectadores son triviales de soportar.
- **Negativas:** requiere un servidor siempre encendido (ver ADR-0009); cada acción pasa por la red (unos 50–150 ms, aceptable en un juego por turnos).
