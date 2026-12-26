# SPEC-ARQ-002: Protocolo de red: acciones, eventos y estado

| Campo           | Valor                                |
| --------------- | ------------------------------------ |
| Estado          | Aceptada                             |
| Creada          | 2026-12-05                           |
| Última revisión | 2026-12-08                           |
| Relacionadas    | SPEC-ARQ-001, SPEC-REG-001, ADR-0003 |

## 1. Canales

Todos los mensajes son objetos con un campo `type` (tipos en `packages/shared/src/protocol/mensajes.ts`; `validarMensaje` valida lo entrante). Sin `@colyseus/schema`: Colyseus es solo transporte (ADR-0027).

| Dirección | Mensaje | Contenido |
| --- | --- | --- |
| Cliente → Servidor | `action` | `{ ref: number, action: Action }` (§2); `ref` lo elige el cliente y vuelve en el `error` como `actionRef` |
| Cliente → Servidor | `chat` | `{ text: string }`, 300 caracteres como máximo; 5 seguidos y luego uno cada 2 s (`RATE_LIMITED`) |
| Cliente → Servidor | `resync` | `{}`: pide el estado completo (tras un salto de `seq`) |
| Servidor → Cliente | `sync` | `{ seq, t, state: PublicGameState, you }`: estado completo al entrar, al reconectar y tras un `resync`. `you = { role: "player" \| "spectator", player: PlayerId \| null }`; `t` es el reloj del servidor en ms (el cliente calcula el desfase para mostrar los plazos) |
| Servidor → Sala | `events` | `{ seq, t, events: GameEvent[], state: PublicGameState }` (§3): lo que pasó y el estado público resultante, atómicos |
| Servidor → Cliente | `private` | `{ seq, snapshot: PrivateSnapshot, events: PrivateEvent[] }` (§4.1): solo al dueño del asiento; **nunca a un espectador** |
| Servidor → Cliente | `error` | `{ code: ErrorCode, message: string, actionRef?: number }`, solo al emisor |
| Servidor → Cliente | `chat` | `{ mensajes: { id, player, nombre, texto, t }[], historial?: true }`; `historial` al entrar (últimos 50). `player` es `null` si escribe un espectador |
| Servidor → Cliente | `token` | `{ token, role, player }`: solo al crear un asiento (el token no se vuelve a enviar); `token: ""` indica espectador (§6) |

`seq` es creciente por partida. El cliente lo usa para detectar si le faltan eventos (un salto) y, en ese caso, envía `resync` y se resincroniza con el estado completo.

## 2. Acciones (intenciones del cliente)

```ts
type Action =
  // Lobby
  | { type: "SET_READY"; ready: boolean }
  | { type: "PICK_COLOR"; color: PlayerColor }
  | { type: "UPDATE_CONFIG"; config: Partial<GameConfig> } // solo el anfitrión
  | { type: "START_GAME" } // solo el anfitrión
  | { type: "ADD_BOT" } // solo el anfitrión, solo en LOBBY (Fase 2)
  | { type: "REMOVE_PLAYER"; player: PlayerId } // solo el anfitrión, solo en LOBBY; no puede quitarse a sí mismo (Fase 2)
  // Preparación
  | { type: "CLAIM"; territory: TerritoryId } // modo draft
  | { type: "PLACE"; territory: TerritoryId; count: number }
  | { type: "PLACE_NEUTRAL"; territory: TerritoryId } // 2 jugadores (SPEC-REG-001 §9)
  | { type: "UNPLACE"; territory: TerritoryId; count: number } // retira lo que él mismo colocó, antes de terminar su colocación
  | { type: "CONFIRM_PLACEMENT" } // colocación simultánea
  | { type: "CHOOSE_HQ"; territory: TerritoryId } // modo Cuartel General
  // Defensa (solo con defenderDice = "defender-chooses")
  | { type: "DEFEND"; dice: 1 | 2 }
  // Turno
  | { type: "TRADE_CARDS"; cardIds: [CardId, CardId, CardId]; bonusTerritory?: TerritoryId }
  | { type: "ATTACK"; from: TerritoryId; to: TerritoryId; dice: 1 | 2 | 3 }
  | { type: "AUTO_ATTACK"; from: TerritoryId; to: TerritoryId; stopAt: number }
  | { type: "MOVE_AFTER_CONQUEST"; count: number }
  | { type: "FORTIFY"; from: TerritoryId; to: TerritoryId; count: number }
  | { type: "END_PHASE" }; // refuerzo→ataque (si ya colocó todo), ataque→fortificar, fortificar→fin del turno
```

`UPDATE_CONFIG` se rechaza con `INVALID_CONFIG` si deja `maxPlayers` por debajo de los jugadores que ya están en la sala. Un `UPDATE_CONFIG` aceptado pone `ready = false` a todos los jugadores: cada uno tiene que volver a marcarse listo con la configuración nueva antes de que el anfitrión pueda enviar `START_GAME`.

## 3. Eventos (lo que pasó; se usan para animar y para el registro)

```ts
type GameEvent =
  | { type: "GAME_STARTED"; turnOrder: PlayerId[] }
  | { type: "TERRITORIES_ASSIGNED"; assignments: Record<TerritoryId, PlayerId | "neutral"> }
  | { type: "PHASE_CHANGED"; phase: Phase; player: PlayerId }
  | { type: "TURN_STARTED"; player: PlayerId; turn: number; deadline: number | null }
  | {
      type: "REINFORCEMENTS_GRANTED";
      player: PlayerId;
      base: number;
      continents: { id: string; bonus: number }[];
    }
  | {
      type: "CARDS_TRADED";
      player: PlayerId;
      symbols: CardSymbol[];
      armies: number;
      bonusTerritory?: TerritoryId;
    } // armies = valor del canje; el +2 del bono va aparte en un ARMIES_PLACED directo en el territorio
  | { type: "ARMIES_PLACED"; player: PlayerId | "neutral"; territory: TerritoryId; count: number }
  | { type: "ARMIES_REMOVED"; player: PlayerId | "neutral"; territory: TerritoryId; count: number }
  | {
      type: "BATTLE_RESOLVED";
      from: TerritoryId;
      to: TerritoryId;
      attackerDice: number[];
      defenderDice: number[];
      attackerLosses: number;
      defenderLosses: number;
    }
  | {
      type: "TERRITORY_CONQUERED";
      territory: TerritoryId;
      by: PlayerId;
      from: PlayerId | "neutral";
    } // "neutral" con 2 jugadores (SPEC-REG-001 §9)
  | {
      type: "ARMIES_MOVED";
      from: TerritoryId;
      to: TerritoryId;
      count: number;
      reason: "conquest" | "fortify";
    }
  | { type: "CARD_AWARDED"; player: PlayerId } // público: solo indica que recibió una carta
  | { type: "PLAYER_ELIMINATED"; player: PlayerId; by: PlayerId; cardsTransferred: number }
  | { type: "TURN_TIMED_OUT"; player: PlayerId; phase: Phase | null } // null en preparación; en simultánea y cuartel, uno por jugador pendiente
  | { type: "PLAYER_CONNECTION"; player: PlayerId; status: "connected" | "reconnecting" | "away" }
  | { type: "PLAYER_SUBSTITUTED"; player: PlayerId; by: "bot" | "skip" } // resultado de la votación (ADR-0031)
  | { type: "ATTACK_DECLARED"; from: TerritoryId; to: TerritoryId; dice: number } // dispara la cámara de batalla
  | { type: "DEFENSE_REQUESTED"; territory: TerritoryId; deadline: number } // defensor elige dados
  | { type: "HQ_REVEALED"; headquarters: Record<PlayerId, TerritoryId> }
  | {
      type: "GAME_OVER";
      winner: PlayerId;
      reason: "world-conquest" | "mission" | "headquarters" | "turn-limit";
      missions?: Record<PlayerId, Mission>;
    }; // se revelan al final

// Solo por el canal "private"
type PrivateEvent =
  | { type: "CARD_DRAWN"; card: Card }
  | { type: "HAND_UPDATED"; hand: Card[] }
  | { type: "MISSION_ASSIGNED"; mission: Mission }
  | { type: "MISSION_CHANGED"; mission: Mission; reason: "target-left" }
  | { type: "MISSION_PROGRESS"; progress: MissionProgress };
```

## 4. Estado público sincronizado

```ts
interface PublicGameState {
  status: "LOBBY" | "SETUP_CLAIM" | "SETUP_PLACE" | "SETUP_HQ" | "IN_TURN" | "GAME_OVER";
  config: GameConfig;
  players: Record<
    PlayerId,
    {
      name: string;
      color: PlayerColor;
      isHost: boolean;
      ready: boolean;
      isBot: boolean; // bot del servidor (Fase 2)
      connection: "connected" | "reconnecting" | "away";
      eliminated: boolean;
      cardCount: number;
      armiesToPlace: number;
      substitute?: "bot" | "skip"; // ausente ya votado (ADR-0031); desaparece al volver
    }
  >;
  absences?: Record<PlayerId, { deadline: number; votes: Record<PlayerId, "bot" | "skip"> }>; // votaciones abiertas
  turnOrder: PlayerId[];
  currentPlayer: PlayerId | null;
  phase: "REINFORCE" | "ATTACK" | "FORTIFY" | null;
  turn: number;
  turnDeadline: number | null; // epoch en ms
  territories: Record<TerritoryId, { owner: PlayerId | "neutral" | null; armies: number }>;
  pendingConquestMove: { from: TerritoryId; to: TerritoryId; min: number; max: number } | null;
  pendingDefense: { territory: TerritoryId; deadline: number } | null;
  headquarters: Record<PlayerId, TerritoryId> | null; // visible tras HQ_REVEALED
  tradesCount: number;
  conqueredThisTurn: boolean;
  spectators: number;
}
```

El estado completo del servidor (`GameState`) agrega datos privados que nunca salen de él: `hands`, `deck`, `missions`, `pendingHqChoices`, `rngState` y `seed`. En la Fase 2 el estado público viaja entero en cada `sync` y `events` (no hay deltas): es pequeño y así estado y eventos son atómicos.

### 4.1 Estado privado de un jugador (`PrivateSnapshot`)

Lo único que el motor necesita de un jugador y no está en el estado público; solo lo recibe su dueño por `private`. Con el estado público, `estadoDeMirada` reconstruye un `GameState` con el que funcionan `validActions` y las sugerencias.

```ts
interface PrivateSnapshot {
  hand: Card[];
  mission: Mission | null;
  hqChoice: TerritoryId | null; // cuartel elegido en SETUP_HQ, oculto hasta HQ_REVEALED
  setupHidden: Record<TerritoryId, number>; // sus colocaciones ocultas de la colocación simultánea
  round: number;
  fortifiedThisTurn: boolean;
  tradeRequiredByElimination: boolean;
  pendingAttack: { from: TerritoryId; to: TerritoryId; dice: number } | null;
  setup: {
    placeIndex: number; roundOwnPlaced: number; roundNeutralPlaced: number;
    neutralToPlace: number; confirmed: boolean; neutralShare: number;
  } | null; // lo que el motor lleva de la preparación y le afecta; null fuera de ella
}
```

### Dinámicas de mapa (ADR-0043)

Con `config.dynamics`: estado público `dynamics`, acciones `BOMB` y `SHIELD` (`{ territory }`), eventos `BOMB_GRANTED`, `BOMB_DROPPED`, `SHIELD_RAISED` y `shielded` en `BATTLE_RESOLVED`.

### Añadidos (ADR-0039, ADR-0042)
- Acción `SET_TURN_TIMER { seconds }` (solo anfitrión) y evento `CONFIG_CHANGED`.
- El mensaje `private` lleva `ack` con la jugada atendida; el estado público lleva `setupDone`.
- `REINFORCEMENTS_GRANTED` lleva `capitals` cuando hay refuerzo por capitales.
- La crónica de una partida en curso se pide con la cabecera `x-asiento`.

## 5. Códigos de error

`NOT_YOUR_TURN`, `WRONG_PHASE`, `INVALID_TERRITORY`, `NOT_OWNER`, `NOT_ADJACENT`, `NOT_CONNECTED`, `INSUFFICIENT_ARMIES`, `INVALID_COUNT`, `INVALID_CARD_SET`, `MUST_TRADE_CARDS`, `PENDING_CONQUEST_MOVE`, `NOT_HOST`, `GAME_FULL`, `RATE_LIMITED`, `INVALID_CONFIG`, `COLOR_TAKEN`, `PLAYERS_NOT_READY`, `INVALID_ACTION` (acción no permitida en esta configuración o tras `GAME_OVER`).

## 6. Roles

- **Jugador:** puede enviar `action` (y `chat` desde la Fase 3). Los bots no son conexiones: los juega el servidor.
- **Espectador:** recibe `sync` y `events` (estado y eventos públicos), nunca `private`; podrá usar `chat` si `allowSpectators` (Fase 3). Sus `action` se rechazan.

### Reglas del cliente remoto (Fase 2)

- **`private` no se empareja con `events`.** El cliente **no** exige `private.seq === events.seq`: el servidor no reenvía `private` en los cambios que solo tocan lo público (nº de espectadores, `PLAYER_CONNECTION`), así que a veces llega un `events` sin `private` de su `seq`. El cliente conserva el **último** `private` recibido y lo combina con el último estado público. Un `private` lleva la `seq` del cambio que lo originó y, cuando llega, es siempre el más reciente de su dueño; `sync` y `resync` siempre traen el `private` completo: el cliente descarta su `private` anterior (y su `seq`) al recibir un `sync` con cambios (uno idéntico a lo que ya tiene, como el del latido, no cambia nada, y tras uno con cambios no se repinta hasta el `private`), porque tras un reinicio del servidor la `seq` puede bajar. Un `private` de una `seq` aún no aplicada va seguido de su `events`: el cliente espera a este para repintar.
- **Token desconocido.** Un `token` que no corresponde a ningún asiento de la sala (inventado, de otra sala, de un asiento liberado o de una sala anterior al reinicio sin esa partida) **no es un error** (no hay `INVALID_ACTION`): se trata como si no hubiera token. En el lobby da un asiento nuevo (con su token nuevo); con la partida empezada, un espectador si `allowSpectators`, o `GAME_FULL` si no. En cualquiera de los dos casos el servidor envía el mensaje `token` con el token nuevo (asiento nuevo) o con `token: ""` (espectador): **si el cliente recibe `token: ""` debe borrar el token que tenía guardado** para esa sala.
- **Reinicio del servidor.** Tras un reinicio, el cliente vuelve a unirse con su token (el `roomId` cambia: se resuelve de nuevo con `GET /api/salas/:codigo`); recibe `sync` y `private` completos y su asiento aparece `connected` de nuevo. Mientras tanto los humanos quedan `reconnecting` y los plazos vigentes se alargan al menos `RECONNECT_SECONDS` (D10).
- **Cierres.** Códigos propios del servidor: 4009 asiento abierto en otro dispositivo (4001 es de Colyseus —apagado del servidor— y se reintenta), 4002 quitado por el anfitrión (el cliente borra su token), 4003 rechazado al entrar, 4008 expulsado por tasa. Ninguno de los cuatro propios se reintenta.
- **Cerrojo de envío.** El cliente suelta su cerrojo solo con un `events` cuya `seq` cubra su envío y traiga eventos de juego (o cambie sus acciones), con `error`, `sync`, caída o 6 s. Riesgo residual: la actuación simultánea de otro jugador puede soltarlo antes de tiempo.
- **Guardado fallido.** Si el servidor no puede guardar una jugada, no la aplica: el emisor recibe `error` con `code: "INVALID_ACTION"` y su `actionRef` (el texto dice que no se pudo guardar) y nadie más ve nada. El cliente puede reintentar.

## 7. Criterios de aceptación

- [x] CA-1: Todos los tipos de §2–§4 viven en `packages/shared/src/protocol` y se usan tal cual en el cliente y en el servidor. _Verificado: `corepack pnpm typecheck` (cliente y servidor importan los mismos tipos de `@territorios/shared`; ESLint prohíbe las rutas internas del paquete y que cliente y servidor se importen entre sí) y `packages/shared/test/mensajes.test.ts`._
- [x] CA-2: Un espectador nunca recibe mensajes del canal `private`. _Verificado: `apps/server/test/privacidad.test.ts` y `espectadores.test.ts`, y `corepack pnpm e2e:multi` (los fotogramas WebSocket del navegador del espectador, entrado a mitad de partida, no incluyen ningún `private` hasta el final de la partida)._
- [x] CA-3: Si el cliente detecta un salto en `seq`, pide el estado completo y la vista vuelve a quedar consistente. _Verificado: `apps/client/test/sesion/sesion-remota-red.test.ts` (`SesionRemota` contra un servidor falso en memoria: un salto de `seq` envía `resync` y la `Vista` coincide con el estado completo)._

## Historial

| Fecha      | Cambio                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-05 | Creación                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-05 | Acciones `PLACE_NEUTRAL`, `CONFIRM_PLACEMENT`, `CHOOSE_HQ` y `DEFEND`; eventos de ataque, defensa, cuartel general y misiones.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-05 | **Aceptada** para la Fase 0. `TRADE_CARDS` acepta `bonusTerritory?`; errores `INVALID_CONFIG`, `COLOR_TAKEN`, `PLAYERS_NOT_READY` e `INVALID_ACTION`; el motor devuelve además `privateEvents` y recibe `now` (ms) para los plazos.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-05 | Cierre de la Fase 0: `TERRITORY_CONQUERED.from` admite `"neutral"` (conquista de un territorio neutral con 2 jugadores, como `ARMIES_PLACED` y `TERRITORIES_ASSIGNED`). Un `UPDATE_CONFIG` aceptado reinicia `ready` de todos los jugadores; `maxPlayers` no puede quedar por debajo de los jugadores de la sala.                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-08 | Fase 2 terminada (Tarea 10): §1 reescrita con los mensajes reales (`sync`, `events`, `private`, `error`, `token`, `resync`; sin `@colyseus/schema`), §4.1 con `PrivateSnapshot` completo (incluido `setup`), `ADD_BOT`/`REMOVE_PLAYER` e `isBot` en §2 y §4; CA-1 a CA-3 verificados. |
| 2026-12-07 | Fase 2 (multijugador, Tarea 1; ADR-0027): `action` pasa a `{ ref, action }`; mensajes `sync` `{ seq, t, state, you }`, `events` `{ seq, t, events, state }`, `private` `{ seq, snapshot, events }`, `error` `{ code, message, actionRef? }` y `resync` `{}` (tipos en `protocol/mensajes.ts`; `validarMensaje` valida lo entrante y rechaza `chat` con `INVALID_ACTION` hasta la Fase 3). Acciones `ADD_BOT` y `REMOVE_PLAYER { player }` (anfitrión, solo `LOBBY`). `players[*].isBot`. `BATTLE_RESOLVED` gana `attacker` y `defender` (`"neutral"` si defiende el neutral). `PrivateSnapshot` (mano, misión, cuartel elegido, colocaciones ocultas e indicadores internos del motor) y `estadoDeMirada`. |
| 2026-12-07 | Fase 2 (Tarea 2): sobre Colyseus, el `type` del mensaje de red es el `type` del `MensajeServidor`; mensaje adicional `token` `{ type: "token", token, role, player }`, solo al crear un asiento. `seq` sube con todo cambio del estado público (también entradas, salidas y conexión). Detalle en `apps/server/README.md`.                                                                                                                                                                                                                                                                                                                                                                                 |
| 2026-12-07 | Fase 2 (Tarea 4): `private` (snapshot completo del jugador, aunque su mano no cambie) se envía a cada jugador conectado en cada `seq`, antes del `events` de esa `seq`; el que entra lo recibe en su `sync`. Sin token, entrar como jugador a una partida empezada da rol espectador si `allowSpectators`, o `GAME_FULL` si no (nunca un asiento libre); máximo 20 espectadores (el 21.º, `GAME_FULL`). Límite de tasa (D13): 20 mensajes de ráfaga y 20/s por conexión (`RATE_LIMITED`, un aviso por segundo; 201 descartados en 10 s cierran con el código 4008) y 10 `POST /api/salas` por IP cada 10 min (HTTP 429 con `Retry-After`).                                                                 |
| 2026-12-07 | Fase 2 (Tarea 5): (1) `private` se omite en las `seq` que solo cambian el número de espectadores o la conexión de un jugador (`PLAYER_CONNECTION`): el cliente conserva el último `private`; `sync` y `resync` siempre lo traen. (2) Plazos: `turnDeadline` también se fija en la preparación (D8: 1× por reclamo y por ronda, 3× en colocación simultánea y cuartel; `null` sin límite); al vencer el servidor aplica `applyTimeout` y difunde `TURN_TIMED_OUT`. (3) Reconexión: tras `RECONNECT_SECONDS` sin volver, `away` (`PLAYER_CONNECTION`); en el lobby el vencimiento libera el asiento (equivale a salir a propósito, traspasa la anfitrionía). Un `away` resuelve su decisión a los 5 s (D9). Los bots juegan con 700 ms de pausa (D7). (4) El límite de tasa (D13) es del asiento: reconectarse con el token no repone fichas ni reinicia los descartes tras un 4008. |
| 2026-12-07 | Fase 2 (Tarea 6): persistencia. Cada cambio se guarda antes de transmitirse; si falla, la jugada se revierte y el emisor recibe `error` `INVALID_ACTION` con su `actionRef`. Tras un reinicio los humanos quedan `reconnecting` y los plazos se alargan (D10). Un `token` desconocido con la partida empezada devuelve el mensaje `token` con `token: ""` (el cliente borra el suyo). Reglas del cliente remoto en §6. |
| 2026-12-08 | Fase 2 (Tarea 7, ronda 1): código de cierre «asiento reemplazado» pasa de 4001 a 4009 (4001 es de Colyseus); `sync` descarta siempre el `private` anterior; reglas del cerrojo y de los cierres en §6. |
| 2026-12-12 | Acción `UNPLACE` (no la lista `validActions`; lo retirable va en `setupHidden`, que ahora también se llena en la colocación por turnos) y evento `ARMIES_REMOVED` (no se emite en la simultánea). Un `sync` idéntico al estado que ya tiene el cliente no reinicia nada (ADR-0029). |
| 2026-12-13 | Votación sobre un ausente (ADR-0031): acción `VOTE_ABSENT { player, choice: "bot" \| "skip" }` (no la lista `validActions`; la atiende el servidor en cualquier turno), evento `PLAYER_SUBSTITUTED` y campos `substitute` y `absences` |
| 2026-12-15 | Mensaje `chat` en los dos sentidos y `round` en el estado público (ADR-0033). |

## Lugares especiales y presencia (ADR-0048, ADR-0049)

- Acciones: `BOMB { territory, from? }` y `SHIELD { territory }`.
- Eventos: `BOMB_GRANTED`, `TROOPS_PRODUCED`, `BOMB_DROPPED`, `SHIELD_RAISED`.
- Mensajes del cliente: `seen { seq }` (ya vio hasta ahí; los bots siguen) y `presence { visible }` (dejó de mirar o volvió).
