# ADR-0012: Presets de reglas basados en los reglamentos oficiales

| Campo | Valor |
|---|---|
| Estado | **Reemplazada por [ADR-0017](0017-solo-reglamento-2016.md)** |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-REG-001, SPEC-REG-002 |

## Contexto
Se compararon nuestras reglas con dos reglamentos oficiales (1980, cuyo resumen se eliminó con ADR-0017, y [2016](../referencias/reglamento-2016.md)). Difieren en detalles: el alcance de la fortificación, el mínimo a mover al conquistar, el límite del bono de territorio y los ejércitos con 6 jugadores. Además, algunas reglas de mesa (el defensor elige dados, la colocación uno por uno) son lentas en línea.

## Decisión
Cada diferencia es una **opción de `GameConfig`**, y se ofrecen tres presets:
- **Recomendado** (por defecto): reglamento 2016 + comodidades en línea (reparto aleatorio, colocación simultánea, defensor automático, temporizador).
- **Moderno 2016**: fiel al reglamento 2016.
- **Clásico 1980**: fiel al reglamento 1980.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Implementar solo un reglamento | Menos código | Discusiones en el grupo ("en mi casa se jugaba así") |
| Reglas propias sin referencia | Libertad | Se pierde la familiaridad de quien conoce el juego de mesa |

## Consecuencias
- **Positivas:** cada grupo juega como le gusta; las diferencias están documentadas y probadas.
- **Negativas:** más combinaciones que probar. Se mitiga con pruebas parametrizadas por preset.
