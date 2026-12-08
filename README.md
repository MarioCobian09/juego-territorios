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

Fase 0 (motor de reglas, en `packages/shared`) y Fase 1 (cliente web con juego local) terminadas. Siguiente: Fase 2, multijugador; ver [`specs/producto/roadmap.md`](specs/producto/roadmap.md) y los pendientes en [`specs/planes/2026-12-05-fase-1-pendientes.md`](specs/planes/2026-12-05-fase-1-pendientes.md).

## Cómo jugar

En tu computadora:

```
corepack pnpm install
corepack pnpm dev        # abre http://localhost:5173
```

Elige «Nueva partida», el mapa (`mundo` o `clasico`), los jugadores (humanos o bots) y las reglas. La partida se guarda sola en el navegador; «Continuar partida» la recupera. Con varios humanos en el mismo dispositivo, una pantalla de relevo tapa las cartas y la misión al pasar el turno.

En el celular, en la misma red Wi-Fi: `corepack pnpm --filter @territorios/client dev --host`, y abre en el celular la dirección «Network» que imprime Vite (por ejemplo `http://192.168.1.20:5173`). Si no abre, permite Node en el cortafuegos de tu computadora.

### Ayuda de desarrollo `?auto=1`

Solo para probar: funciona con `corepack pnpm dev` o en una compilación hecha con `VITE_PERMITIR_AUTO=1` (la que usa `corepack pnpm e2e`, en `apps/client/dist-e2e/`); en `corepack pnpm build` el parámetro se ignora. Sin él la partida es la normal. El humano pasado a bot no se guarda (al recargar vuelve a ser humano). Con `http://localhost:5173/?auto=1` los bots juegan sin pausa y aparece el botón «Auto (desarrollo)», que pasa al humano que tiene el turno a bot para que la partida siga sola hasta el final. Con `&semilla=N` las partidas nuevas usan esa semilla (reproducibles).

## Comandos (pnpm vía corepack)

```
corepack pnpm install       # instala las dependencias de desarrollo
corepack pnpm dev           # cliente en modo desarrollo
corepack pnpm build         # compila el cliente
corepack pnpm test          # pruebas (Vitest): motor y cliente
corepack pnpm lint          # ESLint
corepack pnpm typecheck     # comprobación de tipos (tsc --noEmit)
corepack pnpm e2e           # prueba de punta a punta (compila, abre Chrome local con playwright-core)
```

La prueba de punta a punta necesita Chrome instalado, juega partidas completas en 390×844 y 1280×800 (`mundo` y `clasico`) y deja capturas en `apps/client/e2e/capturas/` (no se versionan). `E2E_FILTRO=mundo-movil` ejecuta solo una combinación.
