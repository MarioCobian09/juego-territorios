# Pendientes que deja la Fase 2

Lo que quedó fuera de la Fase 2 (multijugador en línea sobre un solo puerto), con la fase en la que conviene resolverlo. Se guarda aquí porque el registro de trabajo de los subagentes no se versiona.

## Paso manual pendiente: la noche de prueba con amigos (U3)

Lo único que la Fase 2 deja sin comprobar, porque necesita a otras personas y `cloudflared` instalado por el usuario (la prueba automática, `corepack pnpm e2e:multi`, ya cubre lo demás con navegadores locales). Cuando se haga, marcar los criterios en sus specs.

Preparación: `corepack pnpm build && corepack pnpm start:tunel`, y en otra terminal `cloudflared tunnel --url http://localhost:2567` (procedimiento y límites del túnel rápido en [SPEC-ARQ-004](../arquitectura/despliegue.md) §2.2). Pasar la URL `https://….trycloudflare.com` a 2–5 amigos y **no cerrar el túnel durante la partida** (cambiaría la URL y los asientos).

- [ ] **SPEC-ARQ-004 CA-2:** un amigo en otra red abre la URL del túnel, se une a una sala (por código y por enlace) y juega.
- [ ] **SPEC-PRD-001 CA-1:** 3 amigos en computadoras distintas completan una partida de principio a fin en el mapa pequeño (`clasico`), con dispositivos mezclados (celular y computadora).
- [ ] **SPEC-PRD-001 CA-2:** alguien entra como espectador con la partida empezada y ve el estado actual correcto (las animaciones siguientes llegan en la Fase 3; hoy se ve el mapa y el registro al día).
- [ ] **SPEC-PRD-001 CA-3:** un jugador recarga la página (o cierra y reabre la pestaña) durante su turno y vuelve a su mismo asiento sin pulsar nada; probar también con el celular bloqueado un minuto.
- [ ] **SPEC-PRD-001 CA-4:** desde la consola del navegador de un amigo, enviar acciones inválidas o fuera de turno (por ejemplo `room.send("action", …)`) no cambia el estado de nadie.
- [ ] Anotar lo que molestó (latencia por el túnel, avisos confusos, plazos) para decidir el pulido de la Fase 3.

## Avisos para la noche de prueba (revisión final de la Fase 2)

- **WhatsApp, iOS y navegadores internos:** abrir el enlace desde WhatsApp u otras apps abre un navegador interno con **otro almacenamiento** que Safari o Chrome: el token del asiento queda en ese navegador y, si luego se abre en otro, se entra como espectador. Las pantallas Unirse y Lobby avisan: «Abre el enlace en Safari o Chrome y no cambies de navegador durante la partida». Hay que decírselo a los amigos.
- **Pestañas dormidas:** el celular suspende el WebSocket con la pestaña en segundo plano. Al volver (`visibilitychange`, `online`, `pageshow`) el cliente pide `resync` y, si en ~4 s no llega `sync`, cierra y se une de nuevo con el token. Comprobado con un SDK falso; **sin probar en dispositivos reales**.
- **CSP y Safari antiguo:** la CSP usa `connect-src 'self'`; Safari antiguo podría no tratar `ws(s)` del mismo host como `'self'`. Probado en Chrome y Firefox, no en Safari.
- **`pendingAttack` en `private`:** se envía a todos los jugadores (no solo al atacante); es inocuo (lo conoce todo el que ve el registro del ataque), pero conviene acotarlo en la Fase 3.
- **IPv6 /64:** los límites por IP cuentan cada dirección IPv6 por separado; un cliente con un /64 entero puede esquivarlos. Agrupar por /64 en la Fase 3.
- **`fogOfWar`:** existe en `GameConfig` (siempre `false`) pero **no está implementado** y la interfaz no lo ofrece; no ofrecerlo hasta la Fase 4.
- **Sin probar en dispositivos reales:** celulares y computadoras de verdad por el túnel de Cloudflare, Safari/iOS, navegadores internos de apps, latencia real y suspensión de pestañas. Todo lo automático se probó con Chrome local y contextos de 390×844, 360×740 y 1280×800.
- **Partidas pausadas:** tras 30 min sin humanos conectados la sala sale de memoria; el enlace sigue valiendo hasta la purga (7 días sin cambios).

## Lo que la prueba automática multijugador no cubre

- **Túnel real y red de internet:** la prueba usa `127.0.0.1` con Chrome local (no hay WebSocket por `trycloudflare.com`, ni latencia, ni dispositivos reales; los celulares son contextos de 390×844 y 360×740 con toque, no teléfonos).
- **Plazo de turno de 20 s:** la lista de la interfaz arranca en 30 s (`ConfiguracionPartida`), así que la prueba usa 30 s; los 20 s no se pueden elegir sin cambiar la interfaz.
- **El servidor se detiene de golpe** (`kill`, como una caída), no con Ctrl+C: el cierre ordenado con guardado final lo cubre `apps/server/test/arranque.test.ts`.
- **Privacidad en red:** la comprobación busca en los fotogramas las cartas de cada jugador (ids `c-<territorio>`) y campos internos; en la partida de prueba solo se roban unas pocas cartas, por lo que la parte de cartas es una muestra pequeña (la cobertura amplia está en `privacidad.test.ts`). Las misiones no se comprueban en red (la prueba usa el modo límite de rondas, sin misiones).
- **Un solo mapa y un solo modo:** `clasico` con `turn-limit` de 2 rondas. Los demás modos y `mundo` los cubren las pruebas del motor, del servidor (`NucleoSala` con bots) y del cliente.

## Para la Fase 3 (pulido y juego con amigos)
- **Reclamar asiento con URL fija (U2).** Con el túnel rápido de Cloudflare, reiniciar `cloudflared` cambia el origen y el token del asiento queda en el `localStorage` del origen anterior: en una partida empezada los jugadores entran como espectadores. Solución completa: URL fija (túnel con nombre y dominio propio, `PUBLIC_URL`) y un «reclamar asiento» que el anfitrión aprueba (el espectador pide un asiento ocupado por alguien desconectado; el anfitrión acepta y el servidor emite un token nuevo). Mientras tanto: no cerrar el túnel durante la partida.
- **Revancha con aviso `rematch`.** Hoy solo el anfitrión ve el enlace a la sala nueva y debe pasarlo al grupo (el texto de Resultados lo dice). Añadir un mensaje `rematch` del servidor a todos los de la sala terminada, con el código de la sala nueva.
- **`GAME_OVER` al reconectar.** El `sync` tras reconectar no reenvía el evento `GAME_OVER`: quien vuelve después del final no ve el aviso de victoria con el detalle (ganador y motivo). Incluirlo en el `sync` de una sala terminada.
- **Bots que sustituyan a los ausentes.** Hoy un jugador `away` resuelve su turno por plazo (D9) y sigue ocupando el asiento; que un bot pueda tomar su lugar hasta que vuelva. **Hecho (2026-12-13, ADR-0031):** lo deciden los demás por votación.
- **Chat** en la sala y en la partida.
- **Aviso de carta ganada durante una caída** (M6 de la Tarea 8), **cerrojo de envíos en el lobby** (M4) y **confirmar «Salir»** de una partida en línea (M8); ver `fase-1-pendientes.md`.
- **Texto de la misión durante la preparación** (diferido de la Tarea 8).
- Diferidos menores de las revisiones: IPv6 /64 en `limiteHttp` (hoy cada IPv6 cuenta por separado), `503` por exceso de salas consume cupo del límite por IP, `RATE_LIMITED` sin `actionRef` (el cliente lo trata como descarte global), las entradas/salidas de espectadores amplifican tráfico.
- **Cabeceras de Colyseus:** el servidor de Colyseus añade `Access-Control-Allow-Origin: *` y `X-Powered-By: Express` a sus respuestas; no hace falta CORS (mismo origen), conviene quitarlo o acotarlo.

## Para la Fase 4 (publicación)
- **Migración a PostgreSQL** (la capa de `Repositorio` ya es independiente del dialecto, ADR-0008/ADR-0027): `DATABASE_URL=postgres://…` y migraciones equivalentes.
- **Hosting definitivo (U1)** (VPS, Oracle Always Free, Railway/Fly…) si la PC no puede estar encendida en las noches de juego; revisar entonces `TRUST_PROXY` según los proxies reales.
- **Usuarios con Discord** (identidad persistente, amigos, historial); sustituiría al token de asiento anónimo.

## Para decidir tras jugar con gente
- Prueba real con 2–5 amigos por el túnel (U3; SPEC-PRD-001 CA-1 a CA-4, SPEC-ARQ-004 CA-2): es el paso manual de la Tarea 10, que necesita `cloudflared` instalado por el usuario.
- Nombre definitivo del juego (U4).
