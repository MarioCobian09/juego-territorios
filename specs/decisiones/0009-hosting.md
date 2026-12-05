# ADR-0009: Hosting: PC propia + túnel al inicio, servidor en la nube después

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-004 |

## Contexto
El juego necesita un proceso siempre encendido con WebSockets (ADR-0002, ADR-0003). El grupo es pequeño (un grupo de amigos), se juega en sesiones programadas y el presupuesto es cercano a cero. Vercel se consideró, pero sus funciones *serverless* no mantienen conexiones WebSocket abiertas.

## Decisión
1. **Fases 0–3:** el servidor corre en la **PC del desarrollador**. Se expone con **Cloudflare Tunnel** (`cloudflared tunnel --url …`), que no requiere abrir puertos y da HTTPS/WSS gratis.
2. **Cuando el juego esté estable:** migrar a un servidor siempre encendido, por ejemplo un **VPS económico (~5 USD/mes)** u **Oracle Cloud Always Free**.
3. En producción, **un solo proceso sirve el cliente y el WebSocket** (un puerto, una URL).

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Vercel / Netlify | Gratis, despliegue fácil | No alojan servidores WebSocket persistentes; solo sirven para el cliente |
| Render gratis | Gratis y con WebSockets | Se duerme tras ~15 min sin tráfico; la partida se cortaría |
| Abrir un puerto del router | Sin intermediarios | Expone la IP; no funciona con CGNAT; HTTPS manual |
| VPS desde el día 1 | Siempre disponible | Costo y administración antes de tener nada que jugar |

## Consecuencias
- **Positivas:** costo cero mientras se desarrolla; se juega con amigos desde la primera versión multijugador.
- **Negativas:** la PC debe estar encendida durante las partidas; la URL del túnel rápido cambia en cada arranque (se soluciona con un dominio propio o al migrar a un VPS).
- **Requisito derivado:** el cliente debe conectarse al mismo origen desde el que se cargó, sin URLs fijas en el código, para que funcione igual en local, en el túnel y en el VPS.
