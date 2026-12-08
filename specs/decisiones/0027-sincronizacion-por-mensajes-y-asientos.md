# ADR-0027: Sincronización por mensajes, asientos con token y persistencia de último estado

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-07 |
| Specs afectadas | SPEC-ARQ-001 §1, §5, §6; SPEC-ARQ-002 §1; SPEC-ARQ-004 |
| Matiza | ADR-0003 (Colyseus), ADR-0008 (persistencia) |

## Contexto
Al planear la Fase 2 (`specs/planes/2026-12-07-fase-2-multijugador.md`) aparecen tres choques entre lo escrito en ADR-0003/ADR-0008 y lo que el proyecto ya tiene:

1. **Esquema de Colyseus.** ADR-0003 cuenta con la sincronización por diferencias de `@colyseus/schema` y con `StateView`. Pero los tipos del protocolo (`PublicGameState`, `GameEvent`) viven en `packages/shared` y SPEC-ARQ-002 CA-1 exige usarlos «tal cual» en cliente y servidor. Mantener además una copia en clases `Schema` duplica los tipos y obliga a traducir en cada acción. Y el cliente necesita el estado público *y* los eventos de la misma acción de forma atómica (para animar), cosa que dos canales independientes no garantizan.
2. **Reconexión.** `allowReconnection` de Colyseus reserva el asiento solo mientras el proceso sigue vivo y con el mismo token de conexión. No sobrevive a recargar la página con la pestaña cerrada ni a un reinicio del servidor, que SPEC-ARQ-001 CA-3 exige recuperar.
3. **Persistencia.** SPEC-ARQ-001 §5 pide una copia al final de cada turno más el registro de acciones y reproducirlo para recuperar. Eso obliga a reproducir acciones con el mismo `now` y RNG, y a que cada cambio fuera del motor (conexiones, bots, plazos fijados por el servidor) también se registre. Además, ADR-0008 dice que pasar a PostgreSQL es «de configuración»; en Drizzle los esquemas de SQLite y de PostgreSQL son archivos distintos.

## Decisión
1. **Colyseus se usa como transporte de salas, no como sincronizador de estado.** No se usa `@colyseus/schema`. Cada acción aceptada produce un mensaje `events` `{ seq, t, events, state }` con el `PublicGameState` completo (unos 2–6 KB) más los eventos, enviado a toda la sala; `sync` (mismo cuerpo sin eventos) al entrar y al pedir `resync`. Lo privado va por `private` `{ seq, snapshot, events }` solo a su dueño. Las salas, el emparejamiento por `roomId`, los clientes y los espectadores siguen siendo de Colyseus.
2. **Asientos con token propio.** Cada jugador recibe al unirse un `token` secreto (128 bits); el servidor guarda solo su hash. Volver a la sala (recarga, reinicio del servidor, otro dispositivo) es unirse con ese token. Colyseus `allowReconnection` **no se usa**: un temporizador propio pasa al jugador a `reconnecting` y, tras `RECONNECT_SECONDS`, a `away`. El token vive en `localStorage` (no `sessionStorage`) para sobrevivir a que el navegador del celular descarte la pestaña.
3. **Persistencia write-through del último estado.** Tras cada acción aceptada y antes de transmitirla se guarda el `GameState` completo (una fila por partida, se sobrescribe) y se añade una fila al registro de acciones (para repeticiones, Fase 4). La recuperación carga el último estado; no reproduce acciones. Así la recuperación es exacta (incluido el RNG) y «el último turno completo o más reciente» (ARQ-001 CA-3) se cumple con margen.
4. **Driver SQLite: libsql** (`@libsql/client`, con `drizzle-orm/libsql`), por tener binarios precompilados sin script de instalación (el repositorio bloquea scripts de compilación con `allowBuilds`) y por aceptar URLs `file:./data/dev.sqlite` como las de SPEC-ARQ-004 §3. La Tarea 1 del plan lo verifica; si falla en Windows se cambia a `better-sqlite3` sin tocar el resto.
5. **PostgreSQL más adelante** exige un segundo archivo de esquema (`pg-core`) y un segundo repositorio; todo el acceso pasa por la interfaz `Repositorio`, así que el cambio queda en `persistence/`.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Mantener `@colyseus/schema` con `StateView` (ADR-0003 original) | Diferencias mínimas por la red; filtrado por cliente nativo | Duplica los tipos del protocolo; estado y eventos no llegan juntos; los datos privados no encajan bien con la reproducción de animaciones; curva de aprendizaje |
| `allowReconnection` de Colyseus | Ya hecho | No sobrevive a recarga con pestaña cerrada ni a reinicios |
| Copia por turno + reproducción de acciones (ARQ-001 §5 original) | Menos escritura | Reproducir exige guardar `now`, RNG de bots y cada cambio del servidor; más código y más riesgos |
| Una copia por acción (historial completo de estados) | Repeticiones triviales | Decenas de MB por partida; la semilla + acciones ya sirven para repetir |
| `better-sqlite3` | Muy usado | Necesita compilar o descargar binario en la instalación (bloqueado por `allowBuilds`) |
| `node:sqlite` | Sin dependencia | Drizzle no lo soporta oficialmente a la fecha de escribir esto |

## Consecuencias
- **Positivas:** un solo juego de tipos; estado y eventos atómicos; recuperación y reconexión que sobreviven a reinicios; la `GameRoom` y su núcleo se prueban sin red.
- **Negativas / riesgos:** se envía el estado público completo en cada acción (con 6 clientes y 45 territorios, del orden de decenas de KB por acción: despreciable en un juego por turnos); si algún día hay mapas de cientos de territorios habrá que calcular diferencias; el token en `localStorage` permite entrar a quien tenga acceso al navegador del jugador (aceptable para amigos; ver SPEC-ARQ-001 §7).
- **Qué habría que hacer si se revierte:** reescribir `apps/server/src/rooms` y `apps/client/src/net` (como ya preveía ADR-0003); el núcleo de la sala y el motor no cambian.

## Verificación y notas de implementación (Fase 2, Tarea 6)
- **libsql verificado en Windows:** `@libsql/client` 0.18.0 y `drizzle-orm` 0.45.4 se instalan con `corepack pnpm` sin scripts de compilación (el binario nativo `@libsql/win32-x64-msvc` viene precompilado) y abren `file:` y `:memory:`. No hizo falta `better-sqlite3`. Detalles: `:memory:` admite una sola conexión, así que el repositorio usa `db.batch` (una transacción atómica) en lugar de `db.transaction`; en Windows el archivo SQLite no se libera hasta que el recolector de basura recoge el cliente cerrado (las pruebas lo fuerzan con `--expose-gc`).
- **El acceso es asíncrono.** El cliente libsql no tiene API síncrona y Drizzle no ofrece un driver síncrono sin `better-sqlite3`. El núcleo de la sala sigue siendo síncrono sin base de datos; con un `RepositorioSala` que devuelve una promesa, el núcleo se marca `ocupado`, encola (una sola cola por sala) todo lo que llega hasta que se cumple el guardado, y solo entonces transmite. Si guardar falla, las decisiones del juego (acciones, jugadas de bots, plazos) se revierten en memoria; los cambios de conexión, espectadores y lobby, que ya ocurrieron, se transmiten igualmente y el siguiente guardado los recoge.
- **Esquema:** `partidas`, `asientos` (solo el hash del token) y `acciones`; las migraciones se generan con `corepack pnpm --filter @territorios/server db:generar` y se aplican al abrir la base.
- **Recuperación:** al arrancar se purgan las partidas sin cambios en 7 días (D14), se cargan las `lobby` y `curso` y se recrean sus salas (`NucleoSala.reanudar()`): humanos `reconnecting`, sin espectadores, plazo vigente alargado a al menos `RECONNECT_SECONDS`, RNG de los bots restaurado y temporizadores reprogramados. Una sala eliminada (lobby vacío o partida terminada sin nadie 30 min) borra su fila.
- **Partidas terminadas y repeticiones (Fase 4):** al eliminar de memoria una partida terminada sin nadie conectado (30 min) se conserva su fila y su registro `acciones` hasta `purgar` (7 días); `GET /api/salas/:codigo` consulta la base cuando la sala no está en memoria y responde `fase: "terminada"` (`roomId` vacío). Las repeticiones de la Fase 4 viven en `acciones` hasta esa purga. El registro guarda las acciones de jugadores y bots y las resoluciones por plazo; las entradas, salidas y cambios de conexión (solo públicos) no escriben fila.
- **Versión del estado:** `partidas.version_estado` (`ESQUEMA_ESTADO`, hoy 2, a subir junto con `ESQUEMA_MOTOR` del cliente) evita reanudar un estado de otra forma; al recuperar se omiten con aviso (sin datos) las filas de otra versión, de forma inesperada o con asientos que no cuadran con `players`.
- **Registros sin datos:** los errores de la base salen sin consulta ni parámetros (Drizzle los adjunta y contendrían el estado y `token_hash`).
