# SPEC-ARQ-003: Estructura del repositorio y herramientas

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | ADR-0001, ADR-0011 |

## 1. Árbol objetivo

```
juego-territorios/
├─ specs/                        especificaciones y ADRs (este directorio)
├─ apps/
│  ├─ client/                    @territorios/client
│  │  ├─ src/
│  │  │  ├─ ui/                  componentes React (lobby, HUD, paneles, chat)
│  │  │  ├─ board/               escena PixiJS: mapa, territorios, ejércitos
│  │  │  ├─ animation/           cola de animaciones y animaciones por evento (GSAP)
│  │  │  ├─ audio/               Howler: efectos y música
│  │  │  ├─ net/                 cliente Colyseus, sincronización y reconexión
│  │  │  └─ main.tsx
│  │  ├─ public/                 mapas compilados, sprites y sonidos servidos
│  │  └─ vite.config.ts
│  └─ server/                    @territorios/server
│     ├─ src/
│     │  ├─ rooms/               LobbyRoom, GameRoom
│     │  ├─ schema/              esquemas Colyseus del estado público
│     │  ├─ persistence/         Drizzle: tablas, repositorios, copias
│     │  ├─ rng/                 PRNG con semilla (ADR-0007)
│     │  └─ index.ts             arranque: Colyseus + Express (sirve el cliente)
│     └─ drizzle.config.ts
├─ packages/
│  └─ shared/                    @territorios/shared
│     ├─ src/
│     │  ├─ engine/              reglas puras (applyAction, batallas, refuerzos…)
│     │  ├─ protocol/            Action, GameEvent, GameState, GameConfig
│     │  └─ maps/                cargador y validador de mapas
│     ├─ maps/                   *.json de cada mapa
│     └─ test/                   pruebas de reglas (Vitest)
├─ tools/
│  └─ mapas/                     generador de mapas desde Natural Earth (ADR-0018)
│     ├─ generar.mjs             node generar.mjs <id>  →  assets/mapas/<id>.svg + .datos.json
│     ├─ <id>.def.mjs            definición de cada mapa
│     ├─ servir.mjs              servidor de la vista previa (puerto 5180)
│     └─ vista/                  vista previa animada del tablero
├─ assets/                       fuentes de arte (no se sirven directamente)
│  ├─ mapas/                     SVG y datos de los mapas (generados o dibujados)
│  ├─ audio/
│  └─ sprites/
├─ package.json                  scripts raíz
├─ pnpm-workspace.yaml
└─ tsconfig.base.json
```

## 2. Herramientas

| Herramienta | Uso |
|---|---|
| Node.js 22 LTS o superior | Entorno de ejecución |
| pnpm | Gestor de paquetes y workspaces |
| TypeScript (modo `strict`) | En todos los paquetes |
| Vite | Servidor de desarrollo y compilación del cliente |
| tsx | Ejecutar el servidor en desarrollo con recarga |
| Vitest | Pruebas unitarias y de reglas |
| Playwright | Pruebas de punta a punta (varios navegadores en la misma partida) |
| ESLint + Prettier | Estilo y linting |

## 3. Scripts raíz (objetivo)

| Script | Hace |
|---|---|
| `pnpm dev` | Levanta el servidor (puerto 2567) y el cliente (Vite, puerto 5173) en paralelo |
| `pnpm test` | Corre las pruebas de todos los paquetes |
| `pnpm build` | Compila `shared`, `server` y `client` |
| `pnpm start` | Producción: el servidor sirve el cliente compilado en un solo puerto |
| `pnpm validate:maps` | Valida todos los mapas (SPEC-MAP-001 §4) |

## 4. Reglas de dependencias

- `shared` no depende de `client` ni de `server`.
- `client` y `server` dependen de `shared`, nunca uno del otro.
- `shared/engine` no usa `Math.random`, `Date.now`, `fetch`, `fs` ni el DOM: recibe el azar y el tiempo como parámetros.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | Carpeta `tools/mapas` (generador y vista previa de mapas, ADR-0018). |
| 2026-12-05 | **Aceptada** para la Fase 0. pnpm se usa con `corepack pnpm`. |
