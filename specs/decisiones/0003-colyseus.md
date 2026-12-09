# ADR-0003: Colyseus como servidor de tiempo real

| Campo | Valor |
|---|---|
| Estado | Aceptada (matizada por ADR-0027) |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-001, SPEC-ARQ-002 |

## Contexto
Hacen falta salas, sincronización del estado entre varios clientes, espectadores, reconexión y estado oculto por jugador. Construir todo esto a mano es mucho trabajo y propenso a errores.

## Decisión
Usar **Colyseus** (Node.js) para las salas y la sincronización de estado. El motor de reglas no depende de Colyseus: la `GameRoom` es una capa delgada que traduce entre Colyseus y `@territorios/shared`.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Socket.IO + código propio | Control total, muy conocido | Habría que construir a mano las salas, la sincronización por diferencias, la reconexión y el filtrado por jugador |
| boardgame.io | Pensado para juegos de mesa (fases, movimientos) | Mantenimiento muy lento en los últimos años; menos flexible para animaciones y tiempo real |
| Firebase / Supabase Realtime | Sin servidor propio | La lógica autoritativa y los dados secretos quedan incómodos (habría que usar funciones en la nube) |
| WebSocket puro (`ws`) | Mínimo | Lo mismo que Socket.IO, pero con aún más trabajo |

## Consecuencias
- **Positivas:** salas, sincronización por diferencias, `allowReconnection`, vistas filtradas por cliente (`StateView`) y SDK para el navegador incluidos.
- **Negativas:** hay que aprender el esquema de estado de Colyseus (`@colyseus/schema`); dependemos de un framework.
- **Si se revierte:** como el motor es independiente, solo se reescribe `apps/server/src/rooms` y `apps/client/src/net`.
