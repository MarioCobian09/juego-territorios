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

Fase 0: motor de reglas. El mapa `mundo` ya se genera y tiene vista previa animada (`cd tools/mapas && npm run vista`). Ya existe el monorepo pnpm (TypeScript, Vitest y ESLint) con el paquete `packages/shared`, donde se construye el motor; ver [`specs/producto/roadmap.md`](specs/producto/roadmap.md).

Comandos (pnpm vía corepack):

```
corepack pnpm install       # instala las dependencias de desarrollo
corepack pnpm -r test       # pruebas (Vitest)
corepack pnpm lint          # ESLint
corepack pnpm -r typecheck  # comprobación de tipos (tsc --noEmit)
```
