# SPEC-ARQ-004: Despliegue y entornos

| Campo | Valor |
|---|---|
| Estado | Aceptada (Fase 2) |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-07 |
| Relacionadas | ADR-0009, ADR-0008 |

## 1. Requisito clave

El servidor mantiene **conexiones WebSocket abiertas** durante toda la partida y guarda las partidas activas en memoria. Por eso necesita un **proceso que esté siempre encendido**. Las plataformas *serverless* (funciones que se ejecutan por petición, como las de Vercel o Netlify) **no sirven para el servidor del juego**. Sí sirven para alojar el cliente estático.

Para simplificar, en producción **el mismo servidor sirve el cliente compilado y el WebSocket en un solo puerto**. Así hay una sola URL que compartir y un solo servicio que exponer.

## 2. Entornos

### 2.1 Desarrollo (tu PC)
- `corepack pnpm dev` → cliente (Vite) en `http://localhost:5173` y servidor con recarga en `http://localhost:2567` (solo API y WebSocket); en desarrollo el cliente apunta al mismo host con el puerto 2567.
- Base de datos SQLite en un archivo local.
- Para probar varios jugadores, abre varias pestañas o ventanas de incógnito.

### 2.2 Jugar con amigos desde tu PC (recomendado para empezar)
- `corepack pnpm build && corepack pnpm start` → todo queda servido en `http://localhost:2567` (cliente de `apps/client/dist`, API y WebSocket en un solo puerto).
- Se expone con un túnel, así tus amigos entran por una URL HTTPS pública **sin abrir puertos del router**.

**Procedimiento comprobado (túnel rápido de Cloudflare):**
1. `corepack pnpm build && corepack pnpm start:tunel` (`start:tunel` = `start` con `TRUST_PROXY=1`).
2. En otra terminal: `cloudflared tunnel --url http://127.0.0.1:2567` (con `127.0.0.1`, no `localhost`: `start:tunel` escucha solo en IPv4 y en Windows `localhost` puede resolverse a `::1`); imprime la URL `https://….trycloudflare.com` (U3: la instala el usuario; el servidor y el cliente se comprobaron en `localhost:2567`, el túnel real queda para la prueba con amigos de la Tarea 10).
3. Comparte esa URL o el enlace de invitación de la sala (`?sala=CÓDIGO`). Si se define `PUBLIC_URL`, el enlace de invitación del lobby se construye sobre ella; si no, sobre `location.origin`.

**`TRUST_PROXY`.** Delante del servidor hay un proxy (`cloudflared`, que conecta desde la propia PC; Cloudflare pone a la derecha de `X-Forwarded-For` la IP real). Con 1 salto de confianza el límite de altas de sala por IP cuenta por la IP real; con 0 (valor por defecto del servidor) el encabezado se ignora, para que en una PC sin túnel nadie pueda falsearlo. Por eso `start:tunel` lo fija en 1 y `start` no. No subas el valor por encima de los proxies propios que de verdad haya.

**`HOST`.** `start:tunel` escucha solo en `127.0.0.1` (`HOST`; por defecto, todas las interfaces): `cloudflared` conecta desde la propia PC y así el servidor no queda expuesto a la red local ni se puede falsear `X-Forwarded-For` entrando directo. Con `start` (sin túnel) sigue en todas las interfaces, útil para probar desde el celular en la misma red.

**Limitaciones del túnel rápido (documentadas, no resueltas en la Fase 2):**
- Reiniciar el **servidor** conserva el origen, las partidas y los asientos (SQLite; SPEC-ARQ-001 CA-3).
- Reiniciar **`cloudflared`** cambia la URL, y el token de cada asiento vive en el `localStorage` del origen anterior: en una partida ya empezada los jugadores entrarían solo como espectadores. **No cierres el túnel durante la partida.**
- La solución completa es una URL fija (U2) y un «reclamar asiento» aprobado por el anfitrión; está anotada en [`fase-2-pendientes.md`](../planes/2026-12-07-fase-2-pendientes.md).

| Opción | Cómo | Ventajas | Inconvenientes |
|---|---|---|---|
| **Cloudflare Tunnel (rápido)** ⭐ | `cloudflared tunnel --url http://127.0.0.1:2567` | Gratis y sin cuenta. HTTPS/WSS automático. Funciona aunque tu proveedor de internet use CGNAT. | La URL `*.trycloudflare.com` cambia cada vez que lo arrancas. Sin garantía de disponibilidad. |
| Cloudflare Tunnel (con nombre) | Cuenta gratuita + un dominio propio en Cloudflare | URL fija (por ejemplo, `juego.tudominio.com`). | Requiere un dominio (~10 USD/año). |
| ngrok | `ngrok http 2567` | Muy fácil; el plan gratuito incluye un dominio fijo. | El plan gratuito muestra una página de aviso a los visitantes y tiene límites de uso. |
| Tailscale | Red privada entre tú y tus amigos | Privado y seguro. | Cada amigo debe instalar Tailscale. |
| Abrir un puerto del router | Redirigir el puerto 2567 a tu PC | Sin intermediarios. | Expone tu IP, no funciona con CGNAT y tendrías que configurar HTTPS tú mismo. **No se recomienda.** |

**Condiciones:** tu PC debe estar encendida y con el servidor corriendo mientras juegan. La latencia depende de tu subida de internet, pero un juego por turnos necesita muy poco ancho de banda.

### 2.3 Servidor en la nube (cuando el juego esté estable)

**Elegido:** Render con el `Dockerfile` y `render.yaml` del repositorio (ADR-0036). Pasos: [alojamiento.md](alojamiento.md).

| Opción | Costo aproximado | Notas |
|---|---|---|
| Render (Web Service gratuito) | Gratis | Soporta WebSockets, pero **se duerme tras ~15 min sin tráfico** y tarda cerca de 1 min en despertar. Un reinicio borra la memoria, así que depende de las copias del estado (SPEC-ARQ-001 §5). Sirve para pruebas, no es ideal para jugar. |
| Oracle Cloud "Always Free" | Gratis | Una máquina virtual real y potente. Pide verificar una tarjeta, a veces no hay capacidad disponible y la administras tú (Linux, Docker). |
| VPS económico (Hetzner, DigitalOcean, etc.) | ~4–6 USD/mes | Siempre encendido y con control total. Es la opción más estable. |
| Railway / Fly.io | ~5 USD/mes según uso | Desplegar desde GitHub es muy cómodo. Ya no tienen un plan gratuito permanente. |
| Vercel / Netlify / Cloudflare Pages | Gratis | **Solo para el cliente estático**, si se quiere separar del servidor. No pueden alojar el servidor del juego. |

> ⚠️ Las condiciones de los planes gratuitos cambian con frecuencia; hay que verificarlas antes de desplegar.

La producción sigue con SQLite mientras haya un solo proceso (ADR-0036); la capa Drizzle permite pasar a PostgreSQL si hiciera falta (ADR-0008).

## 3. Configuración por variables de entorno

| Variable | Ejemplo | Uso |
|---|---|---|
| `PORT` | `2567` | Puerto del servidor |
| `DATABASE_URL` | `file:./data/dev.sqlite` / `postgres://…` | Conexión a la base de datos |
| `PUBLIC_URL` | `https://juego.ejemplo.com` | Enlaces de invitación |
| `RECONNECT_SECONDS` | `120` | Tiempo de reconexión |
| `TRUST_PROXY` | `1` | Saltos de proxy de confianza (0 a 10; 0 por defecto, 1 detrás del túnel) |
| `MAX_SALAS`, `DATA_DIR` | `50`, `./data` | Salas activas como máximo; carpeta de la base por defecto |

Se versiona un `.env.example`; el `.env` real nunca se sube al repositorio.

## 4. Criterios de aceptación
- [x] CA-1 (`apps/server/test/arranque.test.ts`, a mano en `localhost:2567` y `corepack pnpm e2e:multi`): `pnpm build && pnpm start` deja el juego completo accesible en un solo puerto. La prueba multijugador arranca el servidor real como proceso (`apps/server/src/index.ts`, el mismo punto de entrada que `start`) con un SQLite temporal y cuatro navegadores independientes juegan una partida completa por ese único puerto.
- [ ] CA-2: Con `cloudflared tunnel --url http://127.0.0.1:2567`, un amigo en otra red se une a una sala y juega. _Pendiente: lo comprueba el usuario con `cloudflared` y amigos reales (la prueba automática no usa el túnel); pasos en `specs/planes/2026-12-07-fase-2-pendientes.md`._
- [x] CA-3 (`apps/client/test/bundle.test.ts`): El cliente se conecta al WebSocket del mismo origen desde el que se cargó (sin URLs fijas en el código).

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-08 | Fase 2, Tarea 10: CA-1 se comprueba además con la prueba de punta a punta multijugador (proceso real, reinicio sobre el mismo archivo y puerto). CA-2 sigue pendiente del usuario. |
| 2026-12-08 | Fase 2, Tarea 9: procedimiento comprobado del túnel (§2.2), `TRUST_PROXY` y limitaciones del túnel rápido. |
| 2026-12-05 | Creación |
| 2026-12-07 | **Aceptada** para la Fase 2 (plan `2026-12-07-fase-2-multijugador.md`): un puerto, variables de entorno de §3 más `MAX_SALAS` y `DATA_DIR`, SQLite con libsql (ADR-0027), túnel rápido de Cloudflare como opción por defecto (ADR-0009). Hosting definitivo y dominio siguen abiertos (decisión del usuario). |
