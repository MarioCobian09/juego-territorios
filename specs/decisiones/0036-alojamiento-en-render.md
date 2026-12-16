# ADR-0036: alojamiento en Render con un contenedor

Estado: aceptada (2026-12-15). Concreta el punto 2 de ADR-0009.

## Decisión
- Un `Dockerfile` con todo (cliente, API y WebSocket en un puerto). Sirve en cualquier servicio que acepte contenedores, así que cambiar de proveedor no toca el juego.
- Primer destino: Render, descrito en `render.yaml`. Una sola cuenta y plan gratuito para empezar.
- `autoDeploy: false`: publicar reinicia el servidor, así que se hace a mano cuando nadie juega.
- Se sigue con SQLite. PostgreSQL no hace falta para un solo proceso.

## Lo que se acepta
- El plan gratuito se duerme a los 15 minutos sin tráfico y su disco se borra al dormirse o reiniciarse: las partidas a medias se pierden. Mientras alguien juega hay tráfico y no se duerme.
- Para conservarlas hace falta un plan de pago con un disco montado en `/datos`.
- `TRUST_PROXY=1` es prudente: en el peor caso varios jugadores comparten el cupo por IP de crear salas, pero nadie puede falsear su IP. Se revisa con el servicio en marcha.
