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
- `pnpm dev` → cliente en `http://localhost:5173` y servidor en `ws://localhost:2567`.
- Base de datos SQLite en un archivo local.
- Para probar varios jugadores, abre varias pestañas o ventanas de incógnito.

### 2.2 Jugar con amigos desde tu PC (recomendado para empezar)
- `pnpm build && pnpm start` → todo queda servido en `http://localhost:2567`.
- Se expone con un túnel, así tus amigos entran por una URL HTTPS pública **sin abrir puertos del router**.

| Opción | Cómo | Ventajas | Inconvenientes |
|---|---|---|---|
| **Cloudflare Tunnel (rápido)** ⭐ | `cloudflared tunnel --url http://localhost:2567` | Gratis y sin cuenta. HTTPS/WSS automático. Funciona aunque tu proveedor de internet use CGNAT. | La URL `*.trycloudflare.com` cambia cada vez que lo arrancas. Sin garantía de disponibilidad. |
| Cloudflare Tunnel (con nombre) | Cuenta gratuita + un dominio propio en Cloudflare | URL fija (por ejemplo, `juego.tudominio.com`). | Requiere un dominio (~10 USD/año). |
| ngrok | `ngrok http 2567` | Muy fácil; el plan gratuito incluye un dominio fijo. | El plan gratuito muestra una página de aviso a los visitantes y tiene límites de uso. |
| Tailscale | Red privada entre tú y tus amigos | Privado y seguro. | Cada amigo debe instalar Tailscale. |
| Abrir un puerto del router | Redirigir el puerto 2567 a tu PC | Sin intermediarios. | Expone tu IP, no funciona con CGNAT y tendrías que configurar HTTPS tú mismo. **No se recomienda.** |

**Condiciones:** tu PC debe estar encendida y con el servidor corriendo mientras juegan. La latencia depende de tu subida de internet, pero un juego por turnos necesita muy poco ancho de banda.

### 2.3 Servidor en la nube (cuando el juego esté estable)

| Opción | Costo aproximado | Notas |
|---|---|---|
| Render (Web Service gratuito) | Gratis | Soporta WebSockets, pero **se duerme tras ~15 min sin tráfico** y tarda cerca de 1 min en despertar. Un reinicio borra la memoria, así que depende de las copias del estado (SPEC-ARQ-001 §5). Sirve para pruebas, no es ideal para jugar. |
| Oracle Cloud "Always Free" | Gratis | Una máquina virtual real y potente. Pide verificar una tarjeta, a veces no hay capacidad disponible y la administras tú (Linux, Docker). |
| VPS económico (Hetzner, DigitalOcean, etc.) | ~4–6 USD/mes | Siempre encendido y con control total. Es la opción más estable. |
| Railway / Fly.io | ~5 USD/mes según uso | Desplegar desde GitHub es muy cómodo. Ya no tienen un plan gratuito permanente. |
| Vercel / Netlify / Cloudflare Pages | Gratis | **Solo para el cliente estático**, si se quiere separar del servidor. No pueden alojar el servidor del juego. |

> ⚠️ Las condiciones de los planes gratuitos cambian con frecuencia; hay que verificarlas antes de desplegar.

La producción usará PostgreSQL (incluido en la plataforma elegida o en un servicio gestionado) en lugar de SQLite. La capa Drizzle es la misma (ADR-0008).

## 3. Configuración por variables de entorno

| Variable | Ejemplo | Uso |
|---|---|---|
| `PORT` | `2567` | Puerto del servidor |
| `DATABASE_URL` | `file:./data/dev.sqlite` / `postgres://…` | Conexión a la base de datos |
| `PUBLIC_URL` | `https://juego.ejemplo.com` | Enlaces de invitación |
| `RECONNECT_SECONDS` | `120` | Tiempo de reconexión |

Se versiona un `.env.example`; el `.env` real nunca se sube al repositorio.

## 4. Criterios de aceptación
- [ ] CA-1: `pnpm build && pnpm start` deja el juego completo accesible en un solo puerto.
- [ ] CA-2: Con `cloudflared tunnel --url http://localhost:2567`, un amigo en otra red se une a una sala y juega.
- [ ] CA-3: El cliente se conecta al WebSocket del mismo origen desde el que se cargó (sin URLs fijas en el código).

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-07 | **Aceptada** para la Fase 2 (plan `2026-12-07-fase-2-multijugador.md`): un puerto, variables de entorno de §3 más `MAX_SALAS` y `DATA_DIR`, SQLite con libsql (ADR-0027), túnel rápido de Cloudflare como opción por defecto (ADR-0009). Hosting definitivo y dominio siguen abiertos (decisión del usuario). |
