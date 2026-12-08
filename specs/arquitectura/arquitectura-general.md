# SPEC-ARQ-001: Arquitectura general

| Campo | Valor |
|---|---|
| Estado | Aceptada (Fase 2) |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-07 |
| Relacionadas | SPEC-ARQ-002, SPEC-ARQ-003, SPEC-ARQ-004, ADR-0001 a ADR-0008 |

## 1. Vista general

> **Nota de la Fase 2 (ADR-0027):** el estado público no se sincroniza con `@colyseus/schema` (deltas); cada acción aceptada se difunde como un mensaje `events` con los eventos y el `PublicGameState` completo, y lo privado va por `private` a su dueño. La `GameRoom` es un adaptador sobre un `NucleoSala` sin red. Colyseus aporta salas, clientes y transporte.

```
 ┌──────────────── Navegador (jugador o espectador) ────────────────┐
 │  React (lobby, paneles, chat)                                     │
 │  PixiJS + GSAP (tablero, animaciones)                             │
 │  Cola de animaciones ← eventos         Estado local ← cambios     │
 │  @shared/engine (solo para validar antes de enviar)               │
 └───────────▲──────────────────────────────────────┬───────────────┘
             │  WebSocket (Colyseus)                 │ intenciones (Action)
             │  · cambios de estado (deltas)         │
             │  · eventos (GameEvent[])              ▼
 ┌──────────────────────── Servidor Node.js ─────────────────────────┐
 │  Colyseus                                                          │
 │   ├─ LobbyRoom: lista de salas, códigos                            │
 │   └─ GameRoom (una por partida)                                    │
 │        1. recibe la Action del cliente                             │
 │        2. @shared/engine.applyAction(state, player, action, rng)   │
 │        3. si es válida: actualiza el estado sincronizado y         │
 │           emite los eventos; si no, responde error solo al emisor  │
 │        4. guarda el evento en el registro y, cada tanto, una copia │
 │  Express: sirve el cliente compilado y una API HTTP mínima         │
 └───────────────────────────────┬────────────────────────────────────┘
                                 ▼
                SQLite (desarrollo) / PostgreSQL (producción)
                partidas, registro de eventos, copias, usuarios
```

## 2. Componentes

| Componente | Ubicación | Responsabilidad |
|---|---|---|
| Motor de reglas | `packages/shared/src/engine` | Funciones puras: `applyAction`, `resolveBattle`, `calcReinforcements`… Sin red, sin E/S y sin `Math.random`. |
| Tipos y protocolo | `packages/shared/src/protocol` | `Action`, `GameEvent`, `GameConfig`, `GameState` (SPEC-ARQ-002). |
| Datos de mapas | `packages/shared/maps` | JSON de cada mapa y su validador (SPEC-MAP-001). |
| Servidor | `apps/server` | Salas Colyseus, autoridad, temporizadores, persistencia y espectadores. |
| Cliente | `apps/client` | Interfaz, render del tablero, animaciones, audio y entrada del usuario. |

## 3. Principios

1. **El servidor tiene la autoridad** (ADR-0002). El cliente nunca decide resultados.
2. **Un solo motor de reglas** (ADR-0005). El servidor lo usa para decidir y el cliente para dar retroalimentación inmediata (deshabilitar botones, resaltar destinos válidos).
3. **Estado + eventos.** El estado dice cómo está todo ahora; los eventos dicen qué pasó, para animarlo. Quien llega a mitad de partida carga el estado actual y anima solo los eventos nuevos.
4. **Azar determinista con semilla secreta** (ADR-0007). Permite repeticiones exactas sin que se puedan predecir los dados durante la partida.
5. **Lo oculto no sale del servidor.** Las cartas en mano (y la niebla de guerra, en el futuro) se envían solo a quien corresponde.

## 4. Flujo de una acción

1. El jugador arrastra de A a B y elige 3 dados. El cliente valida con el motor local; si no es válido, ni siquiera lo envía.
2. El cliente envía `{ type: "ATTACK", from: "A", to: "B", dice: 3 }`.
3. `GameRoom` comprueba que el remitente sea el jugador activo y llama a `applyAction`.
4. El motor devuelve `{ state, events: [BattleResolved, TerritoryConquered] }`.
5. El servidor aplica el estado al esquema sincronizado (Colyseus envía solo los cambios) y transmite los eventos a toda la sala.
6. Cada cliente encola los eventos y los anima en orden. Cuando la animación muestra la conquista, la vista refleja el nuevo estado.

> **Consistencia visual:** el estado llega antes que la animación. El cliente muestra el valor "visual" del tablero (el que va animando) y lo iguala al estado real cuando la cola de animaciones se vacía. Ver SPEC-UX-002 §3.

## 5. Persistencia

- **Registro de eventos:** cada acción aceptada se guarda (`game_id`, `seq`, `action`, `events`, `timestamp`).
- **Copias del estado:** se guarda el estado completo tras cada acción aceptada y antes de transmitirla (una fila por partida que se sobrescribe; ADR-0027).
- **Recuperación:** si el servidor se reinicia, las partidas activas se restauran desde el último estado guardado (con el RNG), sin reproducir acciones. El registro de acciones queda para las repeticiones.
- **Repeticiones:** la semilla + el registro de acciones reproducen la partida exacta.

## 6. Conexiones y reconexión

- Al desconectarse, el servidor reserva el lugar del jugador durante `RECONNECT_SECONDS` (120 s por defecto) con un temporizador propio (no `allowReconnection`; ADR-0027).
- Cada asiento tiene un token secreto (el servidor guarda su hash); el cliente lo guarda en `localStorage` y lo usa al recargar, al volver tras un reinicio del servidor o desde otra pestaña (la conexión anterior se cierra).
- Si el tiempo de reconexión vence, el jugador queda como "ausente": sus turnos se resuelven por tiempo (SPEC-REG-001 §7) hasta que vuelva. Después habrá un bot.

## 7. Seguridad

- Toda acción se valida en el servidor: turno, fase, propiedad, adyacencia y cantidades.
- Límite de mensajes por cliente (por ejemplo, 20 por segundo) para evitar spam.
- El código de sala no es adivinable (6 caracteres alfanuméricos sin ambiguos).
- El chat se escapa al mostrarse (React lo hace por defecto) y tiene un límite de longitud.

## 8. Criterios de aceptación
- [ ] CA-1: El motor de reglas no importa nada de `apps/*` ni usa APIs de Node o del navegador.
- [ ] CA-2: Un cliente modificado que envía `ATTACK` fuera de su turno recibe un error y el estado no cambia.
- [ ] CA-3: Al reiniciar el servidor a mitad de partida, la partida se restaura en el último turno completo o más reciente.
- [ ] CA-4: Las cartas de un jugador no aparecen en los mensajes recibidos por otro jugador ni por un espectador.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-07 | **Aceptada** para la Fase 2: sincronización por mensajes, asientos con token y persistencia del último estado (ADR-0027); límite de tasa y validaciones concretados en el plan de la Fase 2. |
