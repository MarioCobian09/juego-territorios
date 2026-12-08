# Pendientes que deja la Fase 2

Lo que quedó fuera de la Fase 2 (multijugador en línea sobre un solo puerto), con la fase en la que conviene resolverlo. Se guarda aquí porque el registro de trabajo de los subagentes no se versiona.

## Para la Fase 3 (pulido y juego con amigos)
- **Reclamar asiento con URL fija (U2).** Con el túnel rápido de Cloudflare, reiniciar `cloudflared` cambia el origen y el token del asiento queda en el `localStorage` del origen anterior: en una partida empezada los jugadores entran como espectadores. Solución completa: URL fija (túnel con nombre y dominio propio, `PUBLIC_URL`) y un «reclamar asiento» que el anfitrión aprueba (el espectador pide un asiento ocupado por alguien desconectado; el anfitrión acepta y el servidor emite un token nuevo). Mientras tanto: no cerrar el túnel durante la partida.
- **Revancha con aviso `rematch`.** Hoy solo el anfitrión ve el enlace a la sala nueva y debe pasarlo al grupo (el texto de Resultados lo dice). Añadir un mensaje `rematch` del servidor a todos los de la sala terminada, con el código de la sala nueva.
- **`GAME_OVER` al reconectar.** El `sync` tras reconectar no reenvía el evento `GAME_OVER`: quien vuelve después del final no ve el aviso de victoria con el detalle (ganador y motivo). Incluirlo en el `sync` de una sala terminada.
- **Bots que sustituyan a los ausentes.** Hoy un jugador `away` resuelve su turno por plazo (D9) y sigue ocupando el asiento; que un bot pueda tomar su lugar hasta que vuelva.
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
