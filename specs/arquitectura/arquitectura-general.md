# SPEC-ARQ-001: Arquitectura general

| Campo | Valor |
|---|---|
| Estado | Aceptada (Fase 2) |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-08 |
| Relacionadas | SPEC-ARQ-002, SPEC-ARQ-003, SPEC-ARQ-004, ADR-0001 a ADR-0008 |

## 1. Vista general

> **Nota de la Fase 2 (ADR-0027):** el estado público no se sincroniza con `@colyseus/schema` (deltas); cada acción aceptada se difunde como un mensaje `events` con los eventos y el `PublicGameState` completo, y lo privado va por `private` a su dueño. La `GameRoom` es un adaptador sobre un `NucleoSala` sin red. Colyseus aporta salas, clientes y transporte.

```
 ┌──────────────── Navegador (jugador o espectador) ────────────────┐
 │  React (lobby, paneles) + mapa SVG (PixiJS y GSAP: Fase 3)        │
 │  SesionRemota + Espejo: el estado público y lo privado del        │
 │  asiento llegan por mensajes; la interfaz no cambia entre         │
 │  juego local y en línea (SPEC-ARQ-005)                            │
 └───────────▲──────────────────────────────────────┬───────────────┘
             │ WebSocket (Colyseus, mismo puerto)    │ action { ref, action }
             │ · sync / events: estado público       │ resync
             │ · private: mano, misión (solo dueño)  ▼
             │ · error, token
 ┌──────────────────────── Servidor Node.js (un proceso, un puerto) ──┐
 │  Express: estáticos del cliente compilado, GET/POST /api/salas     │
 │  Colyseus: una GameRoom por partida, delgada: solo adapta          │
 │   └─ NucleoSala (sin red, con Reloj inyectable)                    │
 │        1. valida el mensaje (validarMensaje) y el límite de tasa   │
 │        2. deduce el jugador del asiento de la conexión             │
 │        3. @territorios/shared applyAction / applyTimeout / bots    │
 │        4. si es válida: guarda el estado y luego lo transmite;     │
 │           si no, responde `error` solo al emisor                   │
 │        5. un plazo único por sala (turno, defensa, ausentes, bots) │
 └───────────────────────────────┬────────────────────────────────────┘
                                 ▼
                SQLite (libsql; PostgreSQL en la Fase 4)
                partidas, asientos (hash del token), registro de acciones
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
5. El servidor guarda el nuevo estado y transmite a toda la sala un mensaje `events` con los eventos y el `PublicGameState` completo (sin deltas de Colyseus, ADR-0027); lo privado va por `private` solo a su dueño.
6. Cada cliente encola los eventos y los anima en orden. Cuando la animación muestra la conquista, la vista refleja el nuevo estado.

> **Consistencia visual:** el estado llega antes que la animación. El cliente muestra el valor "visual" del tablero (el que va animando) y lo iguala al estado real cuando la cola de animaciones se vacía. Ver SPEC-UX-002 §3.

## 5. Persistencia

- **Registro de eventos:** cada acción aceptada se guarda (`game_id`, `seq`, `action`, `events`, `timestamp`).
- **Copias del estado:** se guarda el estado completo tras cada acción aceptada y antes de transmitirla (una fila por partida que se sobrescribe; ADR-0027).
- **Recuperación:** si el servidor se reinicia, las partidas activas se restauran desde el último estado guardado (con el RNG), sin reproducir acciones. El registro de acciones queda para las repeticiones. Al arrancar se aplican las migraciones, se purga lo antiguo y se recuperan las partidas en `lobby` y en curso (el servidor no escucha hasta terminar). En la base solo vive el **hash** del token de cada asiento, nunca el token.
- **Retención (D14):** partidas terminadas, 7 días; partidas en curso sin actividad durante 7 días pasan a `abandonada`; un lobby sin conectados durante 30 minutos se elimina.
- **Partidas abandonadas (pausa):** una partida en curso sin ningún humano conectado durante 30 min se pausa: sin plazos, ausentes ni bots, la sala sale de memoria y la fila de la base queda intacta (su `actualizada` no se renueva, así que la purga de 7 días la alcanza). Cuando alguien consulta su código (`GET /api/salas/:codigo`), el servidor la recrea con `reanudar()` (humanos `reconnecting`, plazos alargados). La purga corre al arrancar y cada 24 h.
- **Archivo y proceso:** un solo archivo SQLite y un solo proceso de servidor; con varios procesos habría que pasar a PostgreSQL (Fase 4).
- **Repeticiones:** la semilla + el registro de acciones reproducen la partida exacta.

## 6. Conexiones y reconexión

- Al desconectarse, el servidor reserva el lugar del jugador durante `RECONNECT_SECONDS` (120 s por defecto) con un temporizador propio (no `allowReconnection`; ADR-0027).
- Cada asiento tiene un token secreto (el servidor guarda su hash); el cliente lo guarda en `localStorage` y lo usa al recargar, al volver tras un reinicio del servidor o desde otra pestaña (la conexión anterior se cierra).
- Si el tiempo de reconexión vence, el jugador queda como "ausente" (`away`): sus turnos se resuelven por tiempo (SPEC-REG-001 §7) a los 5 s de que le toquen, aunque la partida no tenga límite de tiempo (D9); un jugador `reconnecting` espera el temporizador normal. A los 10 s de faltar, los demás votan si un bot juega por él o si se saltan sus turnos, hasta que vuelva (ADR-0031).
- **Reinicio del servidor (D10):** todos los humanos de una partida en curso quedan `reconnecting` y el plazo vigente se alarga al menos `RECONNECT_SECONDS` desde el arranque; el cliente reconecta solo con su token (el `roomId` cambia: se resuelve de nuevo por `GET /api/salas/:codigo`).
- **Un asiento, una conexión:** abrir el asiento con su token desde otra pestaña cierra la conexión anterior con el código 4009 (que el cliente no reintenta, para que dos pestañas no se expulsen en bucle). El 4001 es de Colyseus (apagado del servidor) y sí se reintenta.

## 7. Seguridad

- Toda acción se valida en el servidor: turno, fase, propiedad, adyacencia y cantidades.
- Límite de mensajes por cliente (D13): cubo de 50 mensajes (cabe un «Confirmar» con un `PLACE` por territorio —45 en `mundo`— más `END_PHASE`) con recarga de 20 por segundo, aplicado al llegar el mensaje (antes de encolarlo, así un guardado lento no hace crecer la cola); los de más se descartan con `RATE_LIMITED` (a lo sumo un aviso por segundo) y más de 200 descartados en 10 s expulsan al cliente (código 4008). `maxPayload` de 8 KB. `POST /api/salas`: 10 por 10 min por IP y 50 salas activas como máximo; `GET /api/salas/:codigo` y `POST /matchmake/*`: 60 por minuto por IP cada uno (cubos aparte); `TRUST_PROXY` decide si se lee la IP real de `X-Forwarded-For` (SPEC-ARQ-004).
- El código de sala no es adivinable (6 caracteres alfanuméricos sin ambiguos).
- El chat se escapa al mostrarse (React lo hace por defecto) y tiene un límite de longitud.

## 8. Criterios de aceptación
- [x] CA-1: El motor de reglas no importa nada de `apps/*` ni usa APIs de Node o del navegador. _Verificado: reglas de ESLint de `packages/shared/src/engine/**` (sin `Math.random`, `Date`, módulos de Node ni `require`) y de `apps/server` y `apps/client` (no se importan entre sí; `corepack pnpm lint`)._
- [x] CA-2: Un cliente modificado que envía `ATTACK` fuera de su turno recibe un error y el estado no cambia. _Verificado: `apps/server/test/hostil.test.ts` (40 mensajes malos y una prueba de propiedades: el estado, la `seq` y el `rngState` no cambian y el rechazo vuelve solo al emisor) y `corepack pnpm e2e:multi` (un cliente de Node con el asiento de un jugador envía 36 mensajes basura y fuera de turno al servidor real: al menos 20 rechazos con su código de error, ningún `events` y el mapa no cambia)._
- [x] CA-3: Al reiniciar el servidor a mitad de partida, la partida se restaura en el último turno completo o más reciente. _Verificado: `apps/server/test/reinicio.test.ts`, `persistencia.test.ts`, `arranque.test.ts` (cerrar y reabrir sobre el mismo SQLite) y `corepack pnpm e2e:multi` (el proceso del servidor se detiene y se vuelve a levantar sobre el mismo archivo y el mismo puerto con tres navegadores conectados: reconectan solos, el turno y el mapa son los mismos y la partida sigue hasta el final)._
- [x] CA-4: Las cartas de un jugador no aparecen en los mensajes recibidos por otro jugador ni por un espectador. _Verificado: `apps/server/test/privacidad.test.ts` y, en red, `corepack pnpm e2e:multi` (se registran los fotogramas WebSocket de cada navegador: ninguno contiene las cartas de otro jugador ni campos internos como `rngState`, `seed` o `deck`, y el espectador no recibe ningún mensaje `private`)._

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-08 | Fase 2 terminada (Tarea 10): diagrama de la Fase 2, notas de persistencia, reconexión (D9, D10, código 4009) y límites (D13); CA-1 a CA-4 verificados, con la prueba de punta a punta multijugador (`corepack pnpm e2e:multi`). |
| 2026-12-07 | **Aceptada** para la Fase 2: sincronización por mensajes, asientos con token y persistencia del último estado (ADR-0027); límite de tasa y validaciones concretados en el plan de la Fase 2. |
