# Plan de implementación: Fase 2, multijugador

> **Para agentes:** SUB-SKILL REQUERIDA: superpowers:subagent-driven-development (ADR-0020). Cada tarea la hace un implementador (Sonnet). **Ahorro de tokens (decisión del usuario, igual que en la Fase 1):** una revisión por tarea con un solo revisor Sonnet que revisa cumplimiento y calidad, máximo 2 rondas de arreglos por tarea, informes breves y una revisión final única de la rama con Sonnet. La Tarea 10 trae la prueba de punta a punta; no hay agente «probador» aparte.

**Objetivo:** que 3 a 6 amigos reales jueguen una partida completa de `mundo` o `clasico` desde dispositivos mezclados (celular y computadora) entrando por una sola URL con un código de sala, con un servidor autoritativo que sobrevive a reinicios.

**Arquitectura:** SPEC-ARQ-001 (con las notas de la Fase 2), SPEC-ARQ-002 (más los añadidos de este plan), SPEC-ARQ-004, [ADR-0027](../decisiones/0027-sincronizacion-por-mensajes-y-asientos.md). El servidor es una `GameRoom` delgada de Colyseus sobre un `NucleoSala` (clase sin red, probada sin sockets) que usa el motor de `@territorios/shared`. El cliente añade `SesionRemota` y `net/`; la interfaz de partida no cambia.

**Tecnología:** Node 24, TypeScript estricto, Colyseus (la versión estable vigente, fijada en la Tarea 2) con `colyseus.js` en el cliente, Express (estáticos y `/api`), Drizzle ORM + `@libsql/client` (SQLite; ADR-0027), `tsx` para ejecutar el servidor (el motor se consume como código fuente, sin paso de compilación), Vitest, `playwright-core` con el Chrome local. pnpm vía `corepack pnpm`.

**Specs:** [SPEC-ARQ-001](../arquitectura/arquitectura-general.md), [SPEC-ARQ-002](../arquitectura/protocolo-red.md), [SPEC-ARQ-004](../arquitectura/despliegue.md), [SPEC-ARQ-005](../arquitectura/cliente.md) §3 y CA-7, [SPEC-UX-001](../experiencia/interfaz.md) §8 y CA-8, [SPEC-REG-001](../reglas/reglas-base.md) §7, [SPEC-PRD-001](../producto/vision.md) CA-1 a CA-4, [ADR-0002](../decisiones/0002-servidor-autoritativo.md), [ADR-0003](../decisiones/0003-colyseus.md), [ADR-0007](../decisiones/0007-azar-en-servidor.md), [ADR-0008](../decisiones/0008-persistencia.md), [ADR-0009](../decisiones/0009-hosting.md), [ADR-0025](../decisiones/0025-interfaz-tactil-guiada.md), [ADR-0027](../decisiones/0027-sincronizacion-por-mensajes-y-asientos.md).

## Decisiones

### Necesitan al usuario (ninguna bloquea el arranque; la Fase 2 se construye con las opciones por defecto marcadas)
| ID | Decisión | Por defecto del plan | Cuándo hace falta |
|---|---|---|---|
| U1 | **Hosting definitivo** (VPS, Oracle Always Free, Railway/Fly…) | Seguir ADR-0009: PC propia + Cloudflare Tunnel rápido | Antes de la Fase 3 si la PC no puede estar encendida en las «noches de juego» |
| U2 | **Dominio propio** (túnel con nombre y URL fija, `PUBLIC_URL`) | Sin dominio: la URL `*.trycloudflare.com` cambia en cada arranque y se comparte a mano | Cuando se quiera una URL fija; cuesta ~10 USD/año |
| U3 | **Instalar `cloudflared`** en la PC y salir a internet con un túnel sin cuenta; **convocar a 2–5 amigos** para la prueba real de CA-1 a CA-4 de SPEC-PRD-001 (Tarea 10, paso manual) | El agente prepara script y guía; la sesión la hace el usuario | Al cerrar la fase |
| U4 | **Nombre definitivo del juego** (pregunta abierta de SPEC-PRD-001) | «Territorios» provisional; solo afecta al título de la página | Opcional; no bloquea |

### Decisión propuesta (las toma el plan; el usuario puede vetarlas)
| ID | Decisión | Justificación |
|---|---|---|
| D1 | Sincronización por mensajes `sync`/`events`/`private` con el estado público completo, sin `@colyseus/schema` (**ADR-0027**) | Un solo juego de tipos (ARQ-002 CA-1); estado y eventos atómicos; el tamaño por acción es despreciable en un juego por turnos |
| D2 | Asientos con token propio en `localStorage`; sin `allowReconnection` (**ADR-0027**) | Es lo único que sobrevive a recargas con pestaña cerrada y a reinicios del servidor (PRD CA-3, ARQ-001 CA-3) |
| D3 | Persistencia write-through del último estado + registro de acciones; libsql (**ADR-0027**) | Recuperación exacta incluido el RNG; sin binarios que compilar |
| D4 | `NucleoSala` sin red + `Reloj` inyectable; `GameRoom` solo adapta | Pruebas deterministas del temporizador y de la reconexión sin esperar tiempo real; cumple «`GameRoom` delgada» (ADR-0003) |
| D5 | Código de sala: 6 caracteres de `23456789ABCDEFGHJKMNPQRSTUVWXYZ` (31 símbolos, sin ambiguos), generado con `crypto.randomInt`; `GET /api/salas/:codigo` lo resuelve al `roomId` de Colyseus | ARQ-001 §7; el `roomId` interno nunca se comparte |
| D6 | Jugadores con ids de asiento `j1…j6` (el primero es el anfitrión); bots con `isBot: true` público | Cumplen el formato del motor; la interfaz necesita saber quién es bot |
| D7 | Los bots del servidor (los añade el anfitrión en el lobby) juegan con `botAction` y 700 ms de pausa; **no** sustituyen a jugadores ausentes (eso es Fase 4, como dice la visión) | Mantiene el alcance; los ausentes se resuelven con `applyTimeout` |
| D8 | Plazos: el motor fija el plazo del turno y de la defensa; el servidor fija `turnDeadline` en la preparación: 1× `turnTimerSeconds` por ronda en `one-by-one` y por reclamo en `draft`, 3× en colocación simultánea y en elección de cuartel; `null` si no hay límite | SPEC-REG-001 §7 y el motor no fijan plazos de preparación; sin plazo, un ausente bloquearía el inicio |
| D9 | Un jugador `away` (pasó `RECONNECT_SECONDS` sin volver) resuelve sus pendientes con `applyTimeout` a los 5 s de que le toque, aunque no haya temporizador; `reconnecting` espera el temporizador normal (SPEC-REG-001 §7) | Una partida sin límite de tiempo no puede quedar parada por un ausente |
| D10 | Tras un reinicio del servidor, todos los humanos de una partida en curso quedan `reconnecting`, y el plazo vigente se alarga a al menos `RECONNECT_SECONDS` desde el arranque | Evita que el servidor juegue los turnos de todos mientras vuelven |
| D11 | Colocaciones de refuerzo sin confirmar: **no** las conserva el servidor; se descartan con el aviso de la Fase 1 al recargar. Las de la colocación simultánea **sí** viven en el servidor (las guarda el motor, ocultas) | Lo pendiente es estado de interfaz; el motor ya guarda lo que cuenta |
| D12 | `Sesion.enviar` remoto devuelve `{ ok: true, eventos: [] }` al enviar; los rechazos del servidor llegan como `error` asíncrono y se muestran en un aviso de red fuera de `Partida`; un cerrojo evita el doble envío hasta la respuesta | La interfaz de partida no cambia; se evita añadir esperas a `Sesion` |
| D13 | Límite de tasa: cubo de 20 mensajes con recarga de 20/s por cliente (ARQ-001 §7); mensajes de más se descartan con `RATE_LIMITED` (como mucho un aviso por segundo) y más de 200 descartados en 10 s expulsan (código 4008); `maxPayload` 8 KB; `POST /api/salas` 10 por 10 min por IP; 50 salas activas como máximo | Tapa el spam sin molestar al juego normal |
| D14 | Retención: partidas terminadas 7 días; partidas en curso sin actividad 7 días pasan a `abandonada`; lobby sin conectados durante 30 min se elimina | Evita que la base crezca sin límite |
| D15 | El servidor corre con `tsx` también en `start`; un solo proceso, un solo puerto (`PORT`, 2567 por defecto) | `shared` se consume como TypeScript; a esta escala no justifica un paso de compilación |
| D16 | El chat queda para la Fase 3 (roadmap); el servidor ignora el mensaje `chat` con `INVALID_ACTION` | El alcance de la Fase 2 del roadmap no lo incluye |
| D17 | Desarrollo: cliente en 5173 y servidor en 2567; el cliente deduce la URL del servidor (`VITE_SERVIDOR` si existe; en `import.meta.env.DEV` sin ella, mismo `hostname` y puerto 2567; en producción el mismo origen) | ARQ-004 CA-3; funciona también desde un celular en la red local |

## Cambios de protocolo (se aplican en la Tarea 1 y se anotan en el historial de SPEC-ARQ-002)
- `Action` gana `ADD_BOT` (anfitrión, solo `LOBBY`) y `REMOVE_PLAYER { player }` (anfitrión, solo `LOBBY`; no puede quitarse a sí mismo).
- `PlayerState`/`PublicGameState.players` ganan `isBot: boolean` (sube `ESQUEMA_MOTOR` del cliente: los guardados locales viejos se descartan con el aviso existente).
- `BATTLE_RESOLVED` gana `attacker: PlayerId` y `defender: PlayerId | "neutral"` (pendiente de la Fase 1).
- Mensajes nuevos o precisados (SPEC-ARQ-002 §1): `action` pasa a `{ ref: number, action: Action }`; `sync` `{ seq, t, state, you }`; `events` `{ seq, t, events, state }`; `private` `{ seq, snapshot: PrivateSnapshot, events: PrivateEvent[] }`; `error` `{ code, message, actionRef? }`; `resync` `{}`. `t` es el reloj del servidor en ms (el cliente calcula el desfase para mostrar el plazo).
- `you` = `{ role: "player" | "spectator"; player: PlayerId | null }`.
- `PrivateSnapshot`: todo lo que el motor necesita de un jugador y no está en el estado público: `hand`, `mission`, `hqChoice`, `setupHidden` (sus colocaciones ocultas) y los indicadores internos `round`, `fortifiedThisTurn`, `tradeRequiredByElimination`, `pendingAttack`. La Tarea 1 fija la lista exacta con la prueba de equivalencia.

## Restricciones globales

- Servidor en `apps/server` (paquete `@territorios/server`). **No importa nada de `apps/client`** y el cliente no importa del servidor (SPEC-ARQ-003 §4). El motor sigue puro: en `packages/shared` solo se añade lo listado en la Tarea 1 (cada cambio, anotado en el informe). Reglas de ESLint nuevas: `apps/server/**` no importa de `apps/client`; el cliente puede importar valores del motor solo en `src/sesion/**` (local, remota y común).
- TypeScript `strict`, `noUncheckedIndexedAccess`. Identificadores del protocolo en inglés; nombres internos, comentarios, mensajes de error al usuario y **todos los textos de la interfaz en español**.
- **Nunca confiar en el cliente:** todo mensaje entrante se valida estructuralmente (`validarMensaje`) antes de tocar el motor; el servidor deduce el jugador del asiento de la conexión, jamás de un campo del mensaje; ninguna ruta del servidor devuelve `GameState` completo, `seed`, `rngState`, mazo ni datos de otros jugadores.
- **Cada llamada al motor del servidor** va dentro de `try/catch` (SPEC-ARQ-003 §4.1): si lanza, la acción se rechaza, el estado se conserva y el RNG se restaura con `restoreRng(state.rngState)`; el error se registra. Una sala que lanza no tumba el proceso.
- **Orden:** cada sala procesa mensajes, temporizadores y cambios de conexión por una única cola; el estado se guarda en la base antes de transmitirse.
- Pruebas deterministas: semillas fijas, `Reloj` falso, sin esperas reales salvo en las pruebas de red (que usan puertos efímeros y cierran todo). Cada CA de las specs con prueba cuyo nombre lleva el ID: `it("SPEC-ARQ-001 CA-2: …")`.
- Comandos: `corepack pnpm install`, `dev`, `build`, `start`, `test`, `lint`, `typecheck`, `e2e`. Variables de entorno de SPEC-ARQ-004 §3 más `RECONNECT_SECONDS` (120), `MAX_SALAS` (50) y `DATA_DIR`; se versiona `.env.example`.
- Un commit por tarea, con mensaje `feat(server): …`, `feat(shared): …` o `feat(client): …` y la línea `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Rama `fase-2-multijugador`.

## Foco de revisión

1. **Fuga de información:** ningún mensaje a un jugador o espectador contiene manos, misiones, mazo, semilla, `rngState`, colocaciones ocultas ni elecciones de cuartel de otro (prueba que serializa y busca); los espectadores jamás reciben `private`; las misiones solo se revelan en `GAME_OVER`.
2. **Autoridad:** una acción fuera de turno, de un espectador, con campos extra, con tipos erróneos o de un asiento ajeno no cambia el estado ni el RNG y solo responde al emisor.
3. **Carreras:** dos acciones simultáneas, una acción y un temporizador que vencen a la vez, un jugador que reconecta justo cuando vence su plazo: el resultado es el mismo que en serie y `seq` no se salta.
4. **Recuperación:** reiniciar a mitad de turno, de conquista pendiente, de defensa pendiente y de colocación simultánea deja la partida jugable con el mismo estado y la misma secuencia de dados.
5. **Asientos:** un token no sirve para otra sala ni para otro asiento; una segunda conexión con el mismo token reemplaza a la primera; nadie entra como jugador a una partida empezada sin su token.
6. **`SesionRemota`:** sin doble envío, sin estado a medias (público y privado de la misma `seq`), y con `acciones` idénticas a las de `validActions` del estado completo.

---

### Task 1 (Tarea 1): protocolo, validación y ayudantes del motor (`packages/shared`)

**Archivos:** `packages/shared/src/protocol/{tipos.ts,mensajes.ts,validar.ts,index.ts}`, `packages/shared/src/engine/{sala.ts,mirada.ts,ataque.ts,partida.ts,aplicar.ts,acciones-validas.ts}`, `packages/shared/src/index.ts`, pruebas en `packages/shared/test/{mensajes.test.ts,sala.test.ts,mirada.test.ts}`, historial de SPEC-ARQ-002.

**Interfaces producidas:**
- Tipos `MensajeCliente`, `MensajeServidor`, `PrivateSnapshot`, `Rol`, y las constantes `MAX_NOMBRE = 20`, `MAX_PAYLOAD_BYTES = 8192`.
- `validarMensaje(x: unknown): { ok: true; mensaje: MensajeCliente } | { ok: false; error: ErrorCode }`: comprueba tipo de mensaje, `ref` entero ≥ 0 y ≤ 2³¹, cada variante de `Action` campo por campo (cadenas ≤ 64 caracteres, enteros con `Number.isInteger`, `config` solo claves conocidas y profundidad ≤ 3, sin `__proto__`/`constructor`), y rechaza objetos con claves de más.
- `normalizarNombre(x: unknown): string | null` (recorta, NFC, quita caracteres de control, 1 a `MAX_NOMBRE`).
- Motor: `joinLobby(state, id, nombre, isBot?)` (asigna el primer color libre; `GAME_FULL` si ya hay `maxPlayers`; solo `LOBBY`), `leaveLobby(state, id)` (el anfitrión pasa al siguiente humano; si no queda ninguno, al primer bot), `setConnection(state, id, status)`, `setSpectators(state, n)`, acciones `ADD_BOT` (nombre «Bot n», listo) y `REMOVE_PLAYER` en `applyAction`.
- `snapshotPrivado(state, p): PrivateSnapshot` y `estadoDeMirada(publico, snapshot | null, yo | null): GameState` (reconstruye un `GameState` con solo lo visible: mazo vacío, `seed` 0, `rngState` en ceros, manos y misiones solo de `yo`); con `null` produce la mirada de un espectador.
- `BATTLE_RESOLVED` incluye `attacker` y `defender`.

- [ ] **Pruebas de `validarMensaje` (valores exactos):** acepta `{type:"action", ref:0, action:{type:"PLACE", territory:"t1", count:3}}`; rechaza con `INVALID_ACTION`: `count: 1.5`, `count: "3"`, `territory` de 65 caracteres, clave extra `{..., admin: true}`, `ref: -1`, `ref: 2147483649`, `action: null`, tipo desconocido `{type:"CHAT"}` (D16), `config` con `__proto__`, cuerpos que no son objeto (`null`, `[]`, cadena, número). Una prueba de propiedades con `fast-check` genera JSON arbitrario: `validarMensaje` nunca lanza.
- [ ] **Pruebas de lobby:** `joinLobby` en una partida de `maxPlayers: 3`: cuarto jugador → `GAME_FULL`; colores distintos para los 3 primeros; `leaveLobby` del anfitrión con un humano y un bot pasa la anfitrionía al humano; `ADD_BOT` por un no anfitrión → `NOT_HOST`; en `IN_TURN` → `WRONG_PHASE`; `ADD_BOT` con el cupo lleno → `GAME_FULL`; `REMOVE_PLAYER` del propio anfitrión → `INVALID_ACTION`; un `UPDATE_CONFIG` con `maxPlayers` menor que los jugadores sigue rechazándose.
- [ ] **Prueba de equivalencia (el corazón de la tarea):** para 4 semillas × 2 presets × 4 modos × 2–6 jugadores, a lo largo de una partida completa de bots, tras cada acción y para cada jugador `p`: `validActions(estadoDeMirada(toPublicState(s), snapshotPrivado(s,p), p), p)` es igual (`toEqual`) a `validActions(s, p)`; lo mismo para `colocacionPendiente`, `missionProgress`, `suggestTrade`, `suggestReinforcements`, `suggestAttackDice`, `suggestConquestMove` y `suggestFortifyCount`. Con `snapshot = null` (espectador) ninguna función lanza.
- [ ] **Prueba de privacidad:** `JSON.stringify` de `toPublicState(s)` y de `snapshotPrivado(s, p)` no contiene la mano ni la misión de otro jugador, ni `deck`, ni `seed`, ni `rngState`, ni `hidden` de otro, ni `pendingHqChoices` de otro (comparando con el estado completo en cada paso de una partida).
- [ ] `BATTLE_RESOLVED`: las pruebas de ataque comprueban `attacker`/`defender` con valores concretos (también cuando el defensor es `"neutral"`). Las pruebas existentes siguen en verde.
- [ ] Commit.

### Task 2 (Tarea 2): servidor, sala mínima y entrada de jugadores

**Archivos:** `apps/server/{package.json,tsconfig.json,README.md,.env.example}`, `apps/server/src/{index.ts,config.ts}`, `apps/server/src/http/{app.ts,salas.ts}`, `apps/server/src/rooms/{GameRoom.ts,NucleoSala.ts,codigo.ts,reloj.ts,tipos.ts}`, `eslint.config.js`, `package.json` raíz (`dev:server`), pruebas en `apps/server/test/`.

**Interfaces:**
- `Reloj { ahora(): number; programar(ms: number, fn: () => void): () => void }` con `relojReal` y `RelojFalso` (en `test/`) que avanza a mano.
- `Salida { enviar(conn: ConexionId, m: MensajeServidor): void; difundir(m: MensajeServidor): void; expulsar(conn: ConexionId, codigo: number, motivo: string): void }`.
- `NucleoSala` (sin Colyseus): constructor `{ codigo, config, semilla, reloj, salida, repo? }`; `unirse(conn, { nombre, token?, rol? }): { ok: true; token: string; rol; player: PlayerId | null } | { ok: false; error: ErrorCode }`; `salir(conn, consentido: boolean)`; `recibir(conn, crudo: unknown)`; `instantanea(): { seq, estado: PublicGameState }`. El `GameState` completo es privado de la clase (solo lo lee el repositorio).
- `GameRoom` registra la sala `partida`, traduce `onAuth/onJoin/onLeave/onMessage` al núcleo y expone `salida` sobre los clientes de Colyseus. `generarCodigo(existe)` (D5).
- HTTP: `POST /api/salas` → `{ codigo }` (crea la sala en `LOBBY` con la configuración por defecto: `mundo`, preset recomendado, modo conquista mundial, `maxPlayers: 6`, `allowSpectators: true`, semilla de `crypto.randomBytes`); `GET /api/salas/:codigo` → `{ roomId, fase: "lobby" | "en-curso" | "terminada", jugadores: number, maxPlayers, admiteEspectadores }` o 404 sin revelar nada más.

- [ ] **Verificación previa (30 min máx.):** fijar versiones de Colyseus/`colyseus.js`/Express; comprobar que `matchMaker.createRoom` acepta opciones propias y que un cliente `colyseus.js` de Node se une con `joinById`. Si la API difiere de lo escrito aquí, el implementador lo anota y adapta solo `GameRoom` (el núcleo no cambia).
- [ ] El primer jugador que se une crea el asiento `j1` (anfitrión) con un `token` de 128 bits (`crypto.randomBytes(16)` en hex); el servidor guarda solo `sha256(token)`. Cada entrada devuelve al cliente el `token` (solo la primera vez) y envía `sync` con `you`. Cada acción aceptada incrementa `seq` en 1 y se difunde un `events` con `seq` correlativo; un rechazo responde `error` con `actionRef = ref` solo al emisor y no toca `seq`.
- [ ] El motor se invoca con `restoreRng(state.rngState)` y `now = reloj.ahora()`; la llamada va en `try/catch` (restricciones globales). `GAME_OVER` deja la sala viva pero sin aceptar acciones (`INVALID_ACTION`).
- [ ] Pruebas del núcleo con `RelojFalso` y `Salida` espía: (a) entra el anfitrión y recibe `sync` con `you = { role: "player", player: "j1" }`; (b) dos entradas más → `j2`, `j3`; la cuarta con `maxPlayers: 3` → `GAME_FULL`; (c) `seq` correlativo tras 3 acciones (`SET_READY`, `PICK_COLOR`, `UPDATE_CONFIG`) y sin saltos tras un rechazo; (d) una acción con `player` falso dentro del mensaje se ignora (el asiento sale de la conexión); (e) `try/catch`: un motor que lanza (inyectado con un `Motor` falso solo en la prueba) deja el estado y el RNG igual y la sala sigue respondiendo.
- [ ] Prueba de red (un servidor real en puerto efímero y dos `colyseus.js`): crear sala por HTTP, resolver el código, unirse con dos clientes y recibir ambos el mismo `seq`; `GET /api/salas/ZZZZZZ` → 404. Los códigos: 1000 generados son únicos y solo usan el alfabeto de D5.
- [ ] Commit.

### Task 3 (Tarea 3): el lobby, configuración y anfitrión

**Archivos:** ampliaciones de `apps/server/src/rooms/NucleoSala.ts`, `apps/server/test/lobby.test.ts`, SPEC-UX-001 §8 (detalle del lobby).

**Interfaces:** consume las acciones del lobby del motor (`SET_READY`, `PICK_COLOR`, `UPDATE_CONFIG`, `START_GAME`, `ADD_BOT`, `REMOVE_PLAYER`). Produce el comportamiento del lobby: salida voluntaria y por desconexión, traspaso de anfitrión, arranque, y la lista de bots del servidor (`asientos[].bot`, solo en memoria y persistidos en la Tarea 6).

- [ ] **Salir del lobby:** salida consentida → `leaveLobby` y `events` con el estado nuevo (no hay evento de juego; el cliente lee `players`). Desconexión no consentida → `reconnecting` (Tarea 5 añade el vencimiento). Si el anfitrión sale y quedan humanos, hereda el primero por orden de asiento; si solo quedan bots, la sala se elimina a los 30 min (D14).
- [ ] **Empezar:** `START_GAME` lo envía el anfitrión; el núcleo comprueba con `validateConfig(config, n)` y, si todo va bien, difunde `events` (con `GAME_STARTED` y los eventos de preparación) y pasa a la fase de preparación. Se fija el plazo de preparación (D8) cuando la Tarea 5 lo implementa; aquí solo se deja el gancho `plazoPreparacion(estado)` devolviendo `null`.
- [ ] **Bots del servidor:** `ADD_BOT` añade el asiento (`isBot: true`); `REMOVE_PLAYER` quita a un bot o a un humano. La acción de un bot nunca llega por red (un cliente que envíe una acción «como bot» no es posible porque el asiento sale de la conexión). Los bots solo se mueven en la Tarea 5.
- [ ] **Pruebas (valores exactos):** (a) 3 humanos, todos listos y el anfitrión empieza con `mundo` → `status` pasa a `SETUP_CLAIM` o `SETUP_PLACE` según la configuración y llegan los 3 `events` con el mismo `seq`; (b) `START_GAME` de un no anfitrión → `NOT_HOST`; con alguien sin marcar listo → `PLAYERS_NOT_READY`; con `secret-missions` y 2 jugadores → `INVALID_CONFIG`; (c) `UPDATE_CONFIG` quita el «listo» a todos; (d) el anfitrión sale en el lobby: `j2` pasa a anfitrión y su `isHost` es `true` en el estado difundido; (e) `COLOR_TAKEN` al pedir un color ocupado; (f) con `maxPlayers: 4` y 3 humanos + `ADD_BOT`, un quinto → `GAME_FULL`; (g) una acción de lobby una vez empezada → `WRONG_PHASE`; (h) el cliente no puede forzar `isHost` ni `isBot` por `UPDATE_CONFIG` (claves extra rechazadas por `validarMensaje`).
- [ ] Commit.

### Task 4 (Tarea 4): privacidad, espectadores y límite de tasa

**Archivos:** `apps/server/src/rooms/{NucleoSala.ts,limite.ts}`, `apps/server/src/http/limiteHttp.ts`, `apps/server/test/{privacidad.test.ts,espectadores.test.ts,limite.test.ts,hostil.test.ts}`.

**Interfaces:** consume `snapshotPrivado` (Tarea 1). Produce el canal `private` (a cada jugador, antes que el `events` público de la misma `seq`), el rol espectador (`unirse(conn, { rol: "spectator" })` si `allowSpectators`; máximo 20; `setSpectators` actualiza `spectators` y se difunde), `resync` (responde `sync` con la `seq` actual solo al solicitante) y `limiteTasa(reloj, { capacidad: 20, porSegundo: 20 })`.

- [ ] Un espectador recibe `sync` y `events` públicos, **nunca** `private`; si pide acciones, `INVALID_ACTION`. Entrar como jugador a una partida empezada sin token → entra como espectador si se permite, o `GAME_FULL` con `allowSpectators: false` (un mensaje de error, nunca un asiento libre).
- [ ] `private` incluye el snapshot completo del jugador en cada `seq` (aunque no cambie su mano) y sus `PrivateEvent`; así el cliente nunca arma su vista con datos de otra `seq`.
- [ ] **Límite de tasa (D13):** las 20 primeras llamadas en el mismo instante pasan y la 21.ª recibe `RATE_LIMITED` (un solo aviso por segundo); tras 100 ms con `RelojFalso` entran 2 más; 201 descartados en 10 s expulsan con código 4008. HTTP: el 11.º `POST /api/salas` en 10 min desde la misma IP → 429. Mensajes de más de 8 KB se cortan en el transporte (`maxPayload`).
- [ ] **Pruebas de privacidad (SPEC-ARQ-002 CA-2, SPEC-ARQ-001 CA-4, PRD CA-2):** partida de 4 jugadores + 1 espectador con bots, semillas fijas y modo `secret-missions`; en cada acción se serializan todos los mensajes recibidos por cada cliente y se comprueba que la mano y la misión de A no aparecen en lo recibido por B ni por el espectador (se busca el `id` de cada carta de A y de la misión de A), que el espectador no recibió ningún `private`, que nadie recibe `seed`/`rngState`/`deck`, y que `hidden` de la colocación simultánea de otro jugador no aparece hasta la revelación. Un espectador que entra a mitad de partida recibe un `sync` cuyo `state` es igual (`toEqual`) al de un jugador en ese `seq` (PRD CA-2).
- [ ] **Pruebas hostiles (SPEC-ARQ-001 CA-2, PRD CA-4):** un cliente envía en secuencia 40 mensajes malos (`ATTACK` fuera de turno, de un asiento ajeno, con `from` inexistente, `count: -1`, `{type:"PLACE"}` sin campos, `__proto__`, JSON de 20 KB, un `ref` repetido, acciones tras `GAME_OVER`): ninguno cambia `estado`, `seq` ni `rngState` (se compara el `GameState` completo antes y después), y cada rechazo vuelve solo al emisor con un código de SPEC-ARQ-002 §5. Una prueba de propiedades con `fast-check` envía mensajes arbitrarios: el núcleo nunca lanza y el estado solo cambia con acciones que el motor acepta.
- [ ] Commit.

### Task 5 (Tarea 5): reconexión, temporizador, bots y auto-jugada

**Archivos:** `apps/server/src/rooms/{NucleoSala.ts,plazos.ts,asientos.ts,bots.ts}`, `apps/server/test/{reconexion.test.ts,temporizador.test.ts,bots.test.ts}`.

**Interfaces:** consume `applyTimeout`, `botAction`, `nextActors`, `setConnection`, `Reloj`. Produce `plazoPreparacion(estado): number | null` (D8), el planificador de plazos del núcleo (un único temporizador activo por sala, invalidado por `seq`), el estado de conexión de cada asiento y los eventos `PLAYER_CONNECTION` y `TURN_TIMED_OUT`.

- [ ] **Reconexión (`RECONNECT_SECONDS`, 120 por defecto):** desconexión no consentida → `reconnecting` + `PLAYER_CONNECTION`; si vuelve con su `token` dentro del plazo → `connected` (recibe `sync`, `private` y la `seq` actual); si vence → `away`. Una segunda conexión con el mismo token expulsa a la primera con el código 4009 «sesión abierta en otro lugar». Un token de otro asiento o de otra sala → `INVALID_ACTION`. Un `away` que vuelve recupera el asiento.
- [ ] **Temporizador:** tras cada cambio de estado el núcleo programa en el `Reloj` el plazo más cercano entre `turnDeadline` y `pendingDefense.deadline` (D8 para la preparación); al vencer, si la `seq` no cambió, aplica `applyTimeout(estado, restoreRng(rngState), reloj.ahora())`, difunde los eventos (incluido `TURN_TIMED_OUT`) y reprograma. Vencer y recibir una acción en el mismo instante se resuelve por orden de cola, sin duplicar efectos.
- [ ] **Ausentes (D9):** si quien decide está `away`, se resuelve con `applyTimeout` a los 5 s (cancelable si vuelve); `reconnecting` espera su plazo normal.
- [ ] **Bots (D7):** el núcleo mueve a los bots con `botAction` y un RNG propio `createRng(seed ^ 0x9e3779b9)` (como `playGame`), con pausa de 700 ms entre jugadas en el `Reloj`; su estado se guarda en la Tarea 6. Una acción de bot rechazada es un error de programación: se registra y se aplica `applyTimeout` en su lugar para no atascar la partida.
- [ ] **Pruebas con `RelojFalso` (valores exactos):** (a) `turnTimerSeconds: 30`, turno que empieza en t=0: a t=29 999 ms no pasa nada, a t=30 000 ms llega un `events` con `TURN_TIMED_OUT` y empieza el turno siguiente; (b) acción en t=29 999 ms y vencimiento en t=30 000 ms: el vencimiento de la `seq` vieja se ignora; (c) defensa pendiente con plazo: `applyTimeout` hace `DEFEND` con el máximo; (d) preparación simultánea con `turnTimerSeconds: 120` vence a los 360 s y deja a todos confirmados; (e) desconexión en t=0 con `RECONNECT_SECONDS: 120`: `reconnecting`; a t=120 000 ms `away`; vuelve a t=60 000 → sin `away`; (f) un ausente sin límite de tiempo resuelve su turno 5 s después de que le toque; (g) 3 bots + 0 humanos con semilla fija llegan a `GAME_OVER` por el núcleo (partida completa, mismo ganador que `playGame` no se exige, solo que termina); (h) mensajes duplicados tras `GAME_OVER` no programan temporizadores.
- [ ] Commit.

### Task 6 (Tarea 6): persistencia con SQLite y Drizzle

**Archivos:** `apps/server/drizzle.config.ts`, `apps/server/drizzle/*.sql` (migraciones generadas), `apps/server/src/persistence/{esquema.ts,db.ts,repositorio.ts,recuperar.ts}`, integración en `NucleoSala`/`GameRoom`/`index.ts`, `.env.example` (`DATABASE_URL`), `apps/server/test/persistencia.test.ts`.

**Interfaces:**
- `Repositorio`: `crearPartida(p)`, `guardarEstado(id, seq, estado: GameState, extras: { rngBots; asientos; bots })`, `registrarAccion(id, seq, jugador, accion, eventos, ts)`, `cargarActivas(): PartidaGuardada[]`, `marcarTerminada(id)`, `purgar(antesDe: number)`. `crearRepositorioSqlite(url: string)` (acepta `file:./data/dev.sqlite` y `:memory:`; aplica las migraciones al abrir). Interfaz independiente del dialecto para la futura migración a PostgreSQL (ADR-0008, ADR-0027).
- Tablas: `partidas` (`id`, `codigo` único, `estado`: `lobby|curso|terminada|abandonada`, `seq`, `estado_json`, `rng_bots`, `creada`, `actualizada`), `asientos` (`partida_id`, `player_id`, `nombre`, `token_hash`, `es_bot`), `acciones` (`partida_id`, `seq`, `jugador`, `accion`, `eventos`, `ts`; registro para repeticiones, Fase 4).

- [ ] **Verificación previa:** `corepack pnpm install` con `@libsql/client` y `drizzle-orm` en Windows sin scripts de compilación y con `file:` y `:memory:`. Si falla, usar `better-sqlite3` y anotarlo en ADR-0027 (solo cambia `db.ts`).
- [ ] Se guarda antes de transmitir (restricción de orden): acción aceptada → `guardarEstado` + `registrarAccion` (una transacción) → difusión. Si guardar falla, la acción se revierte en memoria, el emisor recibe `error` genérico y se registra; la sala no queda con estado distinto del guardado.
- [ ] **Recuperación al arrancar (`recuperar.ts`):** por cada partida `lobby` o `curso` reciente (D14) crea su sala con el mismo código y estado, los asientos humanos en `reconnecting` (D10), los bots restaurados con su RNG, el plazo vigente alargado a al menos `RECONNECT_SECONDS` desde el arranque y el temporizador reprogramado. Las `terminada`/`abandonada` no se cargan (`GET /api/salas/:codigo` de una terminada devuelve `fase: "terminada"`). Además se purgan las de más de 7 días.
- [ ] **Pruebas (SPEC-ARQ-001 CA-3):** (a) guardar y cargar devuelve un estado `toEqual` al original, incluido `rngState`; (b) una partida de 3 jugadores con bots se corta tras N acciones elegidas por semilla (en turno, con conquista pendiente, con defensa pendiente, en colocación simultánea, en elección de cuartel), se «reinicia» (se descarta el núcleo y se recupera de la base) y sigue: el resto de la partida produce **los mismos eventos y el mismo ganador** que la misma partida sin interrupción; (c) tras recuperar, el token de un jugador sigue siendo válido y uno inventado no; (d) plazo ya vencido al reiniciar → no se resuelve de inmediato, se alarga (D10); (e) una migración vacía aplicada dos veces no falla; (f) la base no contiene el token en claro (se busca la cadena del token en el archivo).
- [ ] Commit.

### Task 7 (Tarea 7): `SesionRemota` y la capa de red del cliente

**Archivos:** `apps/client/src/net/{url.ts,api.ts,conexion.ts,identidad.ts}`, `apps/client/src/sesion/comun/{vista.ts,ayudas.ts}` (movidos desde `sesion/local/`), `apps/client/src/sesion/remota/{SesionRemota.ts,espejo.ts}`, `apps/client/src/ui/AvisoRed.tsx`, `apps/client/src/estado/app.ts`, `eslint.config.js`, `apps/client/package.json` (`colyseus.js`), pruebas en `apps/client/test/{net,sesion,ui}/`, SPEC-ARQ-005 (§2, §3, CA-7).

**Interfaces:**
- `urlServidor(env, loc): string` (D17), `crearSala()`, `consultarSala(codigo)`, `guardarAsiento(codigo, { token, nombre })`, `leerAsiento(codigo)` (clave `territorios:asiento:<codigo>`, `localStorage`).
- `Espejo` (puro, sin red): `aplicar(msg: MensajeServidor) → { espejo, resync: boolean }`; guarda el último par consistente (`events` de `seq` n con `private` de `seq` n); un salto de `seq` (llega n+2 sin n+1) pide `resync`; ignora mensajes viejos.
- `SesionRemota implements Sesion`: `vista(para)` = `construirVista(estadoDeMirada(publico, snapshot, yo), yo, canjeTurno)`; para un espectador (`yo` = `""`) una vista sin mano, sin misión, `acciones: []` y ayudas que devuelven `null`/0; `enviar` valida con la `Vista` (la misma lista `acciones`), envía `{ ref, action }` y devuelve `{ ok: true, eventos: [] }` (D12) con un cerrojo hasta la siguiente `seq` o `error`; `quienDecide()` = `nextActors` del estado de mirada; `eventos()` = últimos 50 públicos. Extras opcionales fuera de `Sesion`: `conexion(): "conectando" | "conectada" | "reconectando" | "caida"`, `yo()`, `rol()`, `plazo(): { restante: number } | null` (usa `t` para corregir el reloj), `ultimoError()`.
- `sesion/comun`: `construirVista` y `crearAyudas` se mueven tal cual desde `sesion/local`; `SesionLocal` los importa de ahí. La regla de ESLint pasa de `sesion/local/**` a `sesion/**` para los valores del motor (SPEC-ARQ-005 CA-1 se reformula: «solo `sesion/**` importa el motor»).
- `DatosPartida` gana `local?: PlayerId` (modo remoto). `Partida` lo usa solo para elegir `visor`, `humano` y desactivar el relevo (tres líneas); paneles, flujo y mapa no se tocan.

- [ ] **SPEC-ARQ-005 CA-7 primero:** `test/ui/PartidaSesionFalsa.test.tsx` monta `Partida` con una `Sesion` falsa escrita a mano (estado fijo con un turno de refuerzo, `enviar` espía): se ve la barra de fase, se pueden colocar ejércitos, `Confirmar` llama a `enviar` con los `PLACE` y `END_PHASE`, nada de `jugarBots`. Pasa con `SesionLocal` y con la falsa. Es la prueba de que `SesionRemota` entra sin tocar la interfaz.
- [ ] **Pruebas del espejo (valores exactos):** `events` seq 5 sin `private` seq 5 no se aplica; seq 5 → 7 pide `resync` y no cambia el espejo; `sync` seq 9 reemplaza todo; un `events` viejo (seq 4 con espejo en 5) se ignora; `private` de otra `seq` nunca se mezcla con `events`.
- [ ] **Servidor falso en memoria** (en `test/`, usa el motor y `snapshotPrivado`, no importa nada de `apps/server`): `SesionRemota` conectada por un puente en memoria. Pruebas: (a) con un «jugador de interfaz» aleatorio (el de `test/flujo`) en las 3 sesiones, partidas completas sobre `prueba` en los dos presets y varios modos con 2–6 jugadores: toda acción es aceptada y la partida termina (SPEC-ARQ-005 CA-2 en remoto); (b) tras cada mensaje, `vista(yo).acciones` es igual a `validActions(estadoCompleto, yo)` y `vista(yo).ayudas` coincide con las de `SesionLocal` sobre el mismo estado; (c) doble `enviar` seguido: el segundo se descarta hasta la respuesta (cerrojo); (d) un `error` del servidor llega a `ultimoError()` y a `AvisoRed`, no a `Partida`; (e) caída de la conexión → `reconectando`, y al volver con el token se pide `sync`; (f) un espectador no puede producir ninguna acción y `private` nunca llega.
- [ ] Commit.

### Task 8 (Tarea 8): pantallas en línea, lobby y pendientes de la Fase 1

**Archivos:** `apps/client/src/ui/{Inicio.tsx,Unirse.tsx,Lobby.tsx,Resultados.tsx,Preparar.tsx,AvisoRed.tsx}`, `apps/client/src/ui/configuracion/ConfiguracionPartida.tsx` (extraída de `Preparar`), `apps/client/src/ui/partida/{Registro.tsx,resumen.ts,Plazo.tsx}`, `apps/client/src/estado/app.ts`, `apps/client/src/App.tsx`, pruebas en `apps/client/test/ui/`, SPEC-UX-001 §8 y CA-8, `specs/planes/2026-12-05-fase-1-pendientes.md`.

**Interfaces:** consume `SesionRemota` y `net/` (Tarea 7). Produce las pantallas `unirse` y `sala` del enrutado (`Pantalla` gana `"unirse" | "sala"`), el enlace de invitación `?sala=CODIGO` (SPEC-UX-001 CA-8) y `usarSalaEnLinea(codigo)` en el store.

- [ ] **Inicio** gana «Jugar en línea» con apodo (se recuerda en `localStorage`), «Crear sala» y «Unirse con código». **Unirse:** código de 6 caracteres (mayúsculas, sin ambiguos; pegar y escribir minúsculas funciona), mensajes de error en español («No encontramos esa sala», «La sala está llena», «La partida ya empezó: puedes mirar como espectador»). Abrir `?sala=ABC234` lleva directo a Unirse con el código escrito (si hay token guardado de esa sala, reentra sola: PRD CA-3).
- [ ] **Lobby:** lista de asientos con color y emblema, «Anfitrión», listo/no listo, conexión (`reconnecting`/`away` con texto, no solo color), bots con etiqueta «Bot»; botones «Copiar enlace» y «Compartir» (`navigator.share` si existe), «Listo»/«No estoy listo», «Salir»; solo el anfitrión ve y puede usar la configuración (`ConfiguracionPartida`, la misma que `Preparar`, con los motivos de `validateConfig` para las opciones deshabilitadas), «Añadir bot», «Quitar» (bots y humanos) y «Empezar» (deshabilitado con el motivo: «Falta que Ana esté lista», «Mínimo 2 jugadores»); los demás ven la configuración en lectura. Contador de espectadores. La URL se actualiza a `?sala=…` para que recargar reentre.
- [ ] **Partida remota:** sin pantalla de relevo (por construcción, `local` definido); `Mis cartas` y `Misión` solo del asiento propio; un espectador ve el mapa y el registro con la etiqueta «Mirando como espectador» y sin panel de acciones; el jugador sin turno ve todo con el panel en «Espera a Ana» y el plazo restante (`Plazo`, cuenta atrás corregida con `t`); aviso de red («Reconectando…», «Estás en otra pestaña») fuera del mapa, sin tapar el panel de acciones. **Resultados** en línea: «Revancha» crea una sala nueva con el mismo grupo desde el anfitrión (la sala termina; se avisa a todos con un enlace nuevo); «Volver al inicio» sale de la sala.
- [ ] **Pendientes de la Fase 1 (D11):** `Registro` dice «Ana atacó a Beto: 6 – 2» con `attacker`/`defender` de `BATTLE_RESOLVED` (también en el registro local); el aviso «Robaste una carta» sale solo al dueño de la mano y a los demás les sale «Beto robó una carta» en el registro (se prueba con 3 sesiones remotas falsas: sin duplicados al reconectar); recargar con colocaciones sin confirmar las descarta con el aviso existente.
- [ ] **Pruebas de componentes** (con `SesionRemota` sobre el servidor falso y con `Sesion` falsa): Unirse rechaza códigos mal formados sin llamar a la red; el lobby de un no anfitrión no tiene controles de configuración (`queryByRole`); «Empezar» solo se habilita con todos listos; el texto de cada error; `?sala=` abre Unirse con el código; el DOM de un espectador no contiene cartas ni misión; ninguna pantalla desborda a 360 px (se mide en la Tarea 10).
- [ ] Commit.

### Task 9 (Tarea 9): un solo puerto, scripts de arranque y túnel

**Archivos:** `apps/server/src/http/estaticos.ts`, `apps/server/src/index.ts`, `package.json` raíz y de `apps/server` (`dev`, `build`, `start`), `apps/client/vite.config.ts`, `.env.example`, `README.md`, `apps/server/README.md`, `specs/arquitectura/despliegue.md` (§2.2 con el procedimiento comprobado), `apps/server/test/{estaticos.test.ts,arranque.test.ts}`.

**Interfaces:** `iniciarServidor({ port, databaseUrl, publicUrl, carpetaCliente, reloj? }): Promise<{ puerto: number; cerrar(): Promise<void> }>` (la usan `index.ts` y la prueba de punta a punta); scripts raíz: `corepack pnpm dev` (servidor con `tsx watch` en 2567 y Vite en 5173 en paralelo; D17), `build` (compila el cliente y comprueba tipos del servidor), `start` (`tsx apps/server/src/index.ts`, sirve `apps/client/dist` y el WebSocket en un solo puerto; SPEC-ARQ-004 CA-1).

- [ ] Express sirve los estáticos con `Cache-Control` largo para los archivos con hash y `no-cache` para `index.html`; las rutas desconocidas que no empiezan por `/api` ni por las de Colyseus devuelven `index.html` (para `?sala=…`); cabeceras `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Content-Security-Policy` con `connect-src 'self'` y `frame-ancestors 'none'`; `trust proxy` activado para la IP real tras el túnel. Arranque ordenado: abrir la base, migrar, recuperar partidas (Tarea 6), escuchar. Cierre ordenado con `SIGINT`/`SIGTERM`: deja de aceptar, guarda y cierra.
- [ ] `PUBLIC_URL` se usa para el enlace de invitación del lobby (si falta, `location.origin`); el cliente no contiene ninguna URL fija (SPEC-ARQ-004 CA-3, probado leyendo el bundle de `dist/` en busca de `localhost`/`2567`).
- [ ] **Guía del túnel** en `README.md` y `despliegue.md`: `corepack pnpm build && corepack pnpm start`, luego `cloudflared tunnel --url http://localhost:2567` (U3); limitación documentada: reiniciar el servidor conserva el origen y los asientos, pero **reiniciar `cloudflared` cambia la URL**, y el token vive en `localStorage` del origen anterior; en una partida ya empezada los jugadores entrarían solo como espectadores. Por eso se recomienda no cerrar el túnel durante la partida; la solución completa es una URL fija (U2) y un «reclamar asiento» aprobado por el anfitrión, que queda anotado en `fase-2-pendientes.md`.
- [ ] **Pruebas:** `GET /` devuelve el `index.html` compilado; `GET /sala-inexistente` también; `GET /api/salas/ABCDEF` → 404 JSON; las cabeceras de seguridad están; un cliente `colyseus.js` se une por el **mismo puerto** que sirve los estáticos; cerrar y volver a abrir `iniciarServidor` sobre el mismo archivo SQLite conserva una partida en curso (SPEC-ARQ-001 CA-3 a nivel de proceso); `SIGTERM` simulado cierra sin pérdida.
- [ ] Commit.

### Task 10 (Tarea 10): prueba de punta a punta con varios clientes, specs y cierre

**Archivos:** `apps/client/e2e/{multijugador.e2e.ts,ayudasRed.ts}` (reutiliza `ayudas.ts`), scripts `e2e` y `e2e:multi` en `apps/client/package.json` y en la raíz, `specs/arquitectura/{arquitectura-general.md,despliegue.md,protocolo-red.md,cliente.md}`, `specs/experiencia/interfaz.md`, `specs/producto/roadmap.md`, `specs/planes/2026-12-07-fase-2-pendientes.md`, `README.md`.

- [ ] **Prueba con `playwright-core`** (Chrome local, sin descargar nada): arranca el servidor **real** como proceso (`corepack pnpm start` con puerto efímero y un SQLite en una carpeta temporal) y, con contextos de navegador independientes (almacenamiento separado), (1) el anfitrión (390×844) crea la sala con apodo, lee el código de la pantalla y elige `clasico`, modo `turn-limit` con 2 rondas, plazo de turno de 20 s y 1 bot; (2) dos invitados (1280×800 y 360×740) entran **abriendo el enlace de invitación** (SPEC-UX-001 CA-8); (3) todos se marcan listos y el anfitrión empieza; (4) cada humano juega **solo con toques** su primer turno completo con el ayudante de la Fase 1 (reutilizado vía `ayudasRed.ts`); (5) un cuarto contexto entra como **espectador** a mitad de partida y se comprueba que ve el mismo estado y que su DOM no contiene cartas ni misión; (6) a mitad de partida un invitado **recarga la página** y vuelve a su asiento sin pulsar nada (PRD CA-3); (7) se **detiene y se vuelve a levantar el servidor** (mismo archivo y mismo puerto) y los tres clientes reconectan solos y siguen (ARQ-001 CA-3); (8) en la segunda ronda los humanos no tocan nada y el temporizador juega por ellos hasta `GAME_OVER` (turno-límite); (9) un cliente `colyseus.js` de Node envía acciones basura y fuera de turno y el estado no cambia (PRD CA-4); (10) en toda la prueba: sin `console.error` ni `pageerror`, sin desbordes (`scrollWidth ≤ clientWidth`) en 360, 390 y 1280, y capturas en `apps/client/e2e/capturas/` (ignoradas por git).
- [ ] **Comprobación de privacidad en red:** el script registra los fotogramas WebSocket de cada contexto (`page.on("websocket")`) y falla si el de un jugador contiene la mano o la misión de otro (se conocen por el estado del servidor de prueba) o si el espectador recibe un mensaje `private`.
- [ ] **Specs:** SPEC-ARQ-001 (diagrama y §5/§6 con las notas de ADR-0027, CA-1 a CA-4 marcados con su prueba), SPEC-ARQ-002 (mensajes nuevos y `PrivateSnapshot`, CA-1 a CA-3 marcados), SPEC-ARQ-004 (CA-1 y CA-3 marcados; CA-2 queda pendiente de la sesión real con túnel hasta que el usuario lo confirme), SPEC-ARQ-005 (CA-7 y regla de importaciones), SPEC-UX-001 (§8 detallado, CA-8 marcado), roadmap (Fase 2 «implementada; pendiente de la noche de prueba con amigos»), y `fase-2-pendientes.md` con lo que quede (incluido el paso manual de U3 con la lista de comprobación de SPEC-PRD-001 CA-1 a CA-4).
- [ ] **Revisión final única** de toda la rama con Sonnet; `corepack pnpm lint && typecheck && test && build` en verde y `corepack pnpm e2e && corepack pnpm e2e:multi` en verde (se anota el resultado).
- [ ] Commit.

---

## Cobertura de criterios de aceptación

| Criterio | Tarea / prueba |
|---|---|
| SPEC-PRD-001 CA-1 (3 amigos completan una partida) | Tarea 10 (automatizada con 3 humanos + bot) y sesión real (U3) |
| SPEC-PRD-001 CA-2 (espectador a mitad de partida) | Tareas 4 y 10 |
| SPEC-PRD-001 CA-3 (recargar en el turno) | Tareas 5, 8 y 10 |
| SPEC-PRD-001 CA-4 (acción inválida a mano) | Tareas 1, 4 y 10 |
| SPEC-ARQ-001 CA-1 (motor sin dependencias) | Ya cumplido; la regla de ESLint se mantiene (Tarea 2) |
| SPEC-ARQ-001 CA-2, CA-3, CA-4 | Tareas 4, 6/9/10 y 4 |
| SPEC-ARQ-002 CA-1, CA-2, CA-3 | Tareas 1/2, 4 y 7 |
| SPEC-ARQ-004 CA-1, CA-3 (y CA-2 con el usuario) | Tareas 9, 10 y U3 |
| SPEC-ARQ-005 CA-7 | Tarea 7 |
| SPEC-UX-001 CA-8 | Tareas 8 y 10 |

## Fuera de alcance (para la Fase 3 o después)
Chat (D16), animaciones y vista cinemática, audio, bots que sustituyen a ausentes, repeticiones, inicio de sesión, PostgreSQL, varios procesos de servidor, niebla de guerra, expulsión de humanos fuera del lobby, partidas asíncronas.
