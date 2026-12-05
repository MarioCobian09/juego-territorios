# ADR-0016: El mapa mundial es el primero; después los regionales

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-002, SPEC-PRD-002 |
| Complementa | ADR-0010 |

## Contexto
El roadmap inicial proponía un mapa pequeño de islas como primer mapa jugable. El grupo prefiere empezar por el **mapa mundial** y luego agregar mapas regionales (Europa, …).

## Decisión
- El primer mapa jugable es `mundo`: geografía real, con **división en territorios, rutas y bonos propios** (no la división oficial de 42 territorios).
- Se mantiene un mapa `prueba` mínimo, sin arte, solo para las pruebas del motor.
- `europa` es el segundo mapa. Para los demás, el formato (ADR-0006) garantiza que agregarlos no requiera programar.

## Consecuencias
- **Positivas:** el primer mapa es el que el grupo quiere jugar.
- **Negativas:** diseñar y equilibrar un mapa de unos 44 territorios es más trabajo que uno de 20. Se hace en un documento de diseño (`mapas/mundo.md`) antes de dibujarlo.
