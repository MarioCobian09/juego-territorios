# @territorios/server

Servidor autoritativo: Node.js + Colyseus (solo como transporte de salas, ADR-0027) y Express para la API HTTP. Un solo puerto para ambos.

- Specs: [SPEC-ARQ-001](../../specs/arquitectura/arquitectura-general.md), [SPEC-ARQ-002](../../specs/arquitectura/protocolo-red.md), [SPEC-ARQ-004](../../specs/arquitectura/despliegue.md)
- Decisiones: [ADR-0002](../../specs/decisiones/0002-servidor-autoritativo.md), [ADR-0003](../../specs/decisiones/0003-colyseus.md), [ADR-0008](../../specs/decisiones/0008-persistencia.md), [ADR-0027](../../specs/decisiones/0027-sincronizacion-por-mensajes-y-asientos.md)

## Comandos

```
corepack pnpm dev           # desde la raíz: este servidor (tsx watch, 2567, solo API y WebSocket) y Vite (5173)
corepack pnpm dev:server    # solo el servidor, con recarga
corepack pnpm build && corepack pnpm start   # un solo puerto: sirve apps/client/dist, la API y el WebSocket
corepack pnpm start:tunel   # igual con TRUST_PROXY=1 (detrás de cloudflared)
corepack pnpm --filter @territorios/server test
```

Variables de entorno (ver `.env.example`): `PORT` (2567), `MAX_SALAS` (50), `RECONNECT_SECONDS` (120), `DATA_DIR` (`./data`), `DATABASE_URL` (`file:./data/dev.sqlite`; también `:memory:`), `PUBLIC_URL` (opcional; se inyecta en `index.html` como `<meta name="public-url">` y el cliente la usa para el enlace de invitación, si falta usa `location.origin`), `HOST` (dirección donde escuchar; por defecto todas; `start:tunel` fija 127.0.0.1), `TRUST_PROXY` (0 a 10 saltos de proxy de confianza; 0 por defecto, 1 con `start:tunel`).

## Versiones fijadas (verificación previa de la Tarea 2)

| Paquete                  | Versión | Nota                                                                                                                     |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------ |
| `@colyseus/core`         | 0.18.30 | `Server`, `Room`, `matchMaker`                                                                                           |
| `@colyseus/ws-transport` | 0.18.5  | `maxPayload` = `MAX_PAYLOAD_BYTES` (8 KB)                                                                                |
| `@colyseus/sdk`          | 0.18.10 | Cliente para Node (pruebas) y navegador. **Sustituye a `colyseus.js`**: `colyseus.js` 0.16 es la línea del servidor 0.16 |
| `express`                | 5.3.0   | API HTTP                                                                                                                 |

`matchMaker.createRoom(nombre, opciones)` acepta opciones propias (llegan a `onCreate`); un cliente se une con `client.joinById(roomId, opciones)` (llegan a `onAuth` y `onJoin`). `msgpackr-extract` (aceleración opcional de Colyseus) tiene script de instalación: se deja bloqueado en `allowBuilds`.

## Arquitectura

- `src/rooms/NucleoSala.ts`: toda la lógica de una sala, sin red ni Colyseus, con `Reloj` y `Salida` inyectables y el motor de `@territorios/shared`. El `GameState` completo es privado de la clase.
- `src/rooms/GameRoom.ts`: capa delgada de Colyseus (sala `partida`) que traduce `onAuth`/`onJoin`/`onLeave`/`onMessage` al núcleo.
- `src/http/`: `POST /api/salas` y `GET /api/salas/:codigo`; `salas.ts` crea las salas de Colyseus.
- Las salas solo se crean por `POST /api/salas`: `GameRoom.onCreate` exige un secreto del proceso, así que el endpoint de emparejamiento de Colyseus no sirve para saltarse el límite de salas.

## Un solo puerto (Tarea 9)

- `src/http/estaticos.ts`: sirve `apps/client/dist` (si no existe, el arranque falla pidiendo `corepack pnpm build`; `--sin-cliente` lo omite, lo usa `dev`). Archivos de `assets/` (con hash): `Cache-Control: public, max-age=31536000, immutable`; `index.html`: `no-cache`. Una ruta sin extensión que no sea `/api`, `/matchmake` ni `/__healthcheck` devuelve `index.html` (así funciona `?sala=…`); una con extensión que no existe da 404.
- Cabeceras en todas las respuestas: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y una `Content-Security-Policy` con `default-src 'self'`, `connect-src 'self'` (API y WebSocket del mismo origen) y `frame-ancestors 'none'`. Se permiten estilos en línea (React y los SVG de los mapas los necesitan).
- **`trust proxy`**: `TRUST_PROXY` = saltos de proxy de confianza. Con `N`, `req.ip` es la IP de `X-Forwarded-For` que queda tras saltar los `N` últimos saltos; con 0 el encabezado se ignora y cuenta la IP del socket. El límite de `POST /api/salas` (10 cada 10 minutos por IP) usa `req.ip`. Detrás del túnel de Cloudflare hay exactamente un proxy local (`cloudflared`, que conecta desde 127.0.0.1) y Cloudflare añade a la derecha la IP real: por eso `start:tunel` usa 1. Con un valor mayor al real alguien podría falsear su IP; con 0 detrás del túnel todos comparten la IP 127.0.0.1 y el cupo de 10 altas es de todos. Pruebas: `test/proxy.test.ts`.
- Cierre ordenado: `senales: true` instala los manejadores de SIGINT/SIGTERM de Colyseus: dejan de aceptarse conexiones, se cierran las salas (esperando su guardado) y por último se cierra la base. La prueba llama a `cerrar()`, que es lo que ejecutan esos manejadores (emitir la señal dentro de Vitest mataría el proceso de pruebas, y en Windows `SIGTERM` no ejecuta manejadores).
- Arranque ordenado: abrir la base y migrar, escuchar, recuperar las partidas (Tarea 6).

## Persistencia (Tarea 6)

- `src/persistence/`: `esquema.ts` (Drizzle: `partidas`, `asientos`, `acciones`), `db.ts` (libsql + migraciones de `drizzle/`), `repositorio.ts` (interfaz `Repositorio` independiente del dialecto y su implementación SQLite) y `recuperar.ts`.
- Cada cambio se guarda **antes** de transmitirse (`NucleoSala`); si guardar falla, la jugada se revierte y el emisor recibe un `error` genérico. Las salas recuperadas dejan a los humanos `reconnecting` (D10).
- Migraciones: `corepack pnpm --filter @territorios/server db:generar` tras cambiar `esquema.ts`; se aplican solas al abrir la base.
- Permisos: la carpeta de la base se crea con modo 0o700 y el archivo se deja en 0o600 (en Windows se ignora). La base contiene estados completos de partida (con mazos y misiones) y los hashes de los tokens: no se versiona (`data/`, `*.sqlite*` en `.gitignore`) ni se comparte.
- Un archivo de base ilegible aborta el arranque con un mensaje claro y no se modifica.
- Si `iniciarServidor` no recibe `base`, las salas viven solo en memoria (las pruebas de red lo usan así).

## API HTTP

| Ruta                     | Respuesta                                                                                                                                                                                     |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/salas`        | `201 { codigo }`; `503` si se alcanzó `MAX_SALAS`                                                                                                                                             |
| `GET /api/salas/:codigo` | `200 { roomId, fase: "lobby" \| "en-curso" \| "terminada", jugadores, maxPlayers, admiteEspectadores }`; `404 { error }` si el código no existe o no tiene el formato de D5 (sin más detalle) |

## Protocolo sobre Colyseus

- Unirse: `client.joinById(roomId, { nombre, token?, rol? })`. Con `token` (de un asiento de esa sala) se recupera el asiento; sin él, solo se entra como jugador en el lobby o como `rol: "spectator"` si la sala lo permite. Si no se puede, `joinById` falla con un error cuyo mensaje es el `ErrorCode` (`GAME_FULL`, `WRONG_PHASE`, `INVALID_ACTION`).
- Cliente → servidor: cualquier tipo de mensaje de Colyseus; el cuerpo es un `MensajeCliente` (`{ type: "action", ref, action }` o `{ type: "resync" }`). Se recomienda `room.send("action", cuerpo)`.
- Servidor → cliente: el tipo de Colyseus es el `type` del `MensajeServidor` (`sync`, `events`, `private`, `error`) y el cuerpo es el mensaje completo. Además `token` `{ type: "token", token, role, player }`, solo al cliente que acaba de crear un asiento (el token no se vuelve a enviar) o, si mandó un token desconocido y queda de espectador, con `token: ""` (debe borrar el suyo).
- `seq`: sube en 1 con cada cambio del estado público (acción aceptada, entrada, salida o cambio de conexión de alguien); un rechazo no lo toca. Cada cambio se difunde como `events` (`events: []` si no hay eventos del juego). El que entra recibe `sync` (y, si es jugador, `private`) en lugar de `events`. `private` llega antes del `events` de su `seq`, salvo en los cambios que no tocan nada privado (nº de espectadores, conexión de un jugador): ahí solo hay `events` y el cliente conserva su último `private`.
- Plazos (núcleo, `Reloj` inyectable): `turnDeadline` (también en la preparación, D8) y `pendingDefense.deadline` se resuelven con `applyTimeout` y `TURN_TIMED_OUT`; un jugador `away` (tras `RECONNECT_SECONDS` sin volver; en el lobby se libera el asiento) resuelve a los 5 s (D9); los bots juegan con 700 ms de pausa (D7).
- Cierres con código propio: 4009 (asiento abierto en otro dispositivo; 4001 es de Colyseus: apagado del servidor), 4002 (quitado por el anfitrión), 4003 (rechazado al entrar).
