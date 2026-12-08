# Juego de Territorios (nombre provisional)

Juego de estrategia por turnos para el navegador, inspirado en los juegos clásicos de conquista de territorios. Es multijugador en tiempo real, con espectadores, animaciones y varios mapas.

> **Desarrollo guiado por specs.** Antes de escribir código se escribe (o actualiza) la spec, y toda decisión técnica queda registrada en un ADR. Empieza por [`specs/README.md`](specs/README.md).

## Estructura

```
juego-territorios/
├─ specs/                 ← FUENTE DE VERDAD: qué construimos y por qué
│  ├─ producto/           visión, alcance y roadmap
│  ├─ reglas/             reglas del juego y opciones configurables
│  ├─ arquitectura/       sistema, protocolo de red, repo y despliegue
│  ├─ mapas/              formato y validación de mapas
│  ├─ experiencia/        interfaz, animaciones y audio
│  ├─ decisiones/         ADRs (registro de decisiones)
│  ├─ referencias/        resumen del reglamento oficial 2016 (base de las reglas)
│  └─ plantillas/         plantillas para specs y ADRs nuevos
├─ apps/
│  ├─ client/             React + PixiJS (interfaz y tablero)
│  └─ server/             Node.js + Colyseus (salas y autoridad del juego)
├─ packages/
│  └─ shared/             motor de reglas, tipos y datos de mapas (compartido)
├─ tools/mapas/           generador de mapas desde Natural Earth + vista previa animada
└─ assets/                arte fuente: mapas SVG, audio, sprites
```

## Estado

Fase 0 (motor de reglas, en `packages/shared`) y Fase 1 (cliente web con juego local) terminadas. Fase 2 (multijugador en línea) en curso; ver [`specs/producto/roadmap.md`](specs/producto/roadmap.md) y los pendientes en [`specs/planes/2026-12-05-fase-1-pendientes.md`](specs/planes/2026-12-05-fase-1-pendientes.md).

## Cómo jugar

En tu computadora:

```
corepack pnpm install
corepack pnpm dev        # cliente en http://localhost:5173 y servidor en el puerto 2567
```

Elige «Nueva partida», el mapa (`mundo` o `clasico`), los jugadores (humanos o bots) y las reglas. La partida se guarda sola en el navegador; «Continuar partida» la recupera. Con varios humanos en el mismo dispositivo, una pantalla de relevo tapa las cartas y la misión al pasar el turno.

En el celular, en la misma red Wi-Fi: `corepack pnpm --filter @territorios/client dev --host`, y abre en el celular la dirección «Network» que imprime Vite (por ejemplo `http://192.168.1.20:5173`). Si no abre, permite Node en el cortafuegos de tu computadora.

### Jugar en línea con amigos desde tu PC

Un solo puerto sirve el juego completo (cliente, API y WebSocket):

```
corepack pnpm build && corepack pnpm start     # http://localhost:2567
```

Para que entren tus amigos desde otra red, expón ese puerto con un túnel de Cloudflare (sin cuenta ni abrir puertos del router). Instala `cloudflared` tú mismo ([descargas](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)) y, con el servidor en marcha:

```
corepack pnpm start:tunel                      # igual que start, confiando en 1 proxy (ver abajo)
cloudflared tunnel --url http://localhost:2567 # en otra terminal; imprime https://….trycloudflare.com
```

Comparte esa URL: cada uno crea o se une a una sala con el código o con el enlace de invitación (`?sala=CÓDIGO`). `start:tunel` es `start` con `TRUST_PROXY=1` y escuchando solo en 127.0.0.1 (el túnel conecta desde tu propia PC, así nadie de tu red local llega al servidor por fuera del túnel; para probar desde el celular en la red local usa `start`): el servidor lee la IP real del cliente de `X-Forwarded-For`, que es lo que usa el límite de salas por IP. Sin túnel déjalo en el valor por defecto (0), así nadie puede falsear su IP con ese encabezado.

**Limitación importante:** reiniciar el *servidor* conserva la partida y los asientos (se guardan en SQLite), pero reiniciar `cloudflared` **cambia la URL**, y el token de cada asiento vive en el `localStorage` de la URL anterior: en una partida ya empezada los jugadores entrarían solo como espectadores. **No cierres el túnel durante la partida.**

Para apagar el servidor usa **Ctrl+C** en su terminal: guarda las partidas y cierra la base. Cerrar la ventana de la consola mata el proceso sin cierre ordenado (en Windows); las partidas ya guardadas se recuperan igual, pero se pierde lo que estuviera en curso de guardarse. La solución completa (URL fija y «reclamar asiento» aprobado por el anfitrión) queda en [`fase-2-pendientes.md`](specs/planes/2026-12-07-fase-2-pendientes.md). Más detalle en [SPEC-ARQ-004](specs/arquitectura/despliegue.md).

### Ayuda de desarrollo `?auto=1`

Solo para probar: funciona con `corepack pnpm dev` o en una compilación hecha con `VITE_PERMITIR_AUTO=1` (la que usa `corepack pnpm e2e`, en `apps/client/dist-e2e/`); en `corepack pnpm build` el parámetro se ignora. Sin él la partida es la normal. El humano pasado a bot no se guarda (al recargar vuelve a ser humano). Con `http://localhost:5173/?auto=1` los bots juegan sin pausa y aparece el botón «Auto (desarrollo)», que pasa al humano que tiene el turno a bot para que la partida siga sola hasta el final. Con `&semilla=N` las partidas nuevas usan esa semilla (reproducibles).

## Comandos (pnpm vía corepack)

```
corepack pnpm install       # instala las dependencias de desarrollo
corepack pnpm dev           # servidor (2567, con recarga) y cliente (Vite, 5173) en paralelo
corepack pnpm build         # compila el cliente (apps/client/dist) y comprueba los tipos del servidor
corepack pnpm start         # sirve el cliente compilado y el WebSocket en http://localhost:2567
corepack pnpm start:tunel   # igual, para usarlo detrás de cloudflared (TRUST_PROXY=1)
corepack pnpm test          # pruebas (Vitest): motor y cliente
corepack pnpm lint          # ESLint
corepack pnpm typecheck     # comprobación de tipos (tsc --noEmit)
corepack pnpm e2e           # prueba de punta a punta (compila, abre Chrome local con playwright-core)
```

La prueba de punta a punta necesita Chrome instalado, juega partidas completas en 390×844 y 1280×800 (`mundo` y `clasico`) y deja capturas en `apps/client/e2e/capturas/` (no se versionan). `E2E_FILTRO=mundo-movil` ejecuta solo una combinación.
