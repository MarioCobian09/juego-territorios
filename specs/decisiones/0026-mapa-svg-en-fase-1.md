# ADR-0026: Mapa como SVG en el navegador durante la Fase 1

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-005, SPEC-UX-004 |
| Revisa | ADR-0004 (PixiJS para el tablero), solo en cuanto al momento |

## Contexto
ADR-0004 eligió PixiJS para el tablero pensando en animaciones con muchas partículas. Esas animaciones llegan en la Fase 3. La Fase 1 solo necesita jugar una partida completa con claridad. Los mapas ya son SVG con un `<path>` por territorio, y el navegador da gratis los toques y clics sobre cada forma, incluso en pantallas táctiles.

## Decisión
- En la Fase 1 el cliente (React + Vite + TypeScript) dibuja el mapa **como SVG en el DOM**, sin PixiJS. Cámara: transformación CSS/SVG (zoom con rueda y pellizco, desplazamiento arrastrando).
- La vista del mapa es un componente con una interfaz estrecha (`MapView`: datos del mapa, estado público, resaltados y eventos de toque). Cambiar a PixiJS en la Fase 3 reemplaza solo ese componente.
- GSAP y PixiJS se incorporan en la Fase 3 junto con la vista cinemática (ADR-0015).

## Alternativas descartadas
- **PixiJS desde la Fase 1:** hay que convertir los polígonos para detectar toques y mantener dos modelos mentales antes de necesitarlo.
- **Quedarse con SVG para siempre:** el rendimiento con muchas partículas y efectos sería limitado (el motivo original de ADR-0004).

## Consecuencias
- **Positivas:** menos código y menos riesgo en la Fase 1; toques y accesibilidad del DOM sin trabajo extra.
- **Negativas:** migrar `MapView` a PixiJS en la Fase 3 (acotado por la interfaz del componente).
