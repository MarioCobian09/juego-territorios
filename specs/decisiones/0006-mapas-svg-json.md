# ADR-0006: Mapas como SVG + JSON de datos

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-MAP-001 |

## Contexto
Uno de los objetivos es ofrecer varios mapas. Si los mapas están escritos en el código, cada mapa nuevo requiere programar.

## Decisión
Cada mapa es un **SVG** (forma de los territorios, editable en Inkscape o Figma) más un **JSON** (territorios, adyacencias, continentes y bonos), con un validador automático.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Mapas por casillas (hexágonos) generados por código | Mapas aleatorios fáciles | Se pierde el encanto de un mapa ilustrado |
| Imagen PNG + máscaras de color para los clics | Arte libre | Escalar y hacer zoom pierde calidad; es difícil colorear los territorios |
| Todo en JSON (polígonos dentro del JSON) | Un solo archivo | Muy incómodo de editar a mano |

## Consecuencias
- **Positivas:** mapas nítidos con cualquier zoom; los territorios se pueden colorear al vuelo; agregar un mapa no requiere programar.
- **Negativas:** hay que mantener sincronizados los IDs del SVG y del JSON (lo cubre el validador).
