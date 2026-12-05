# ADR-0004: React para la interfaz y PixiJS + GSAP para el tablero

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-UX-001, SPEC-UX-002 |

## Contexto
El juego tiene dos tipos de interfaz muy distintos: menús y paneles (formularios, listas, chat) y un tablero con muchas animaciones (dados, tropas, partículas, cámara).

## Decisión
- **React + Vite** para la interfaz "de aplicación": lobby, HUD, paneles y chat.
- **PixiJS v8** para el tablero, montado en un `<canvas>` debajo del HUD.
- **GSAP** para las líneas de tiempo de las animaciones.
- React y Pixi se comunican mediante un *store* (Zustand) y la cola de animaciones, no compartiendo componentes.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Tablero en SVG + Framer Motion | Clics sobre las formas gratis; más simple | Rendimiento limitado con muchas partículas y efectos; es menos "juego" |
| Phaser | Motor de juego completo | Su sistema de escenas y su interfaz chocan con React; mucho de lo que trae no se necesita |
| Three.js (3D) | Muy vistoso | Mucho más complejo; innecesario para un tablero |
| Todo en Pixi (también la interfaz) | Un solo sistema | Hacer formularios, chat y texto en canvas es muy laborioso |

## Consecuencias
- **Positivas:** cada herramienta hace lo que mejor sabe; animaciones fluidas a 60 fps.
- **Negativas:** dos modelos mentales (DOM y escena Pixi). La detección de clics sobre los territorios se hace con los polígonos del SVG convertidos a `Graphics` de Pixi.
