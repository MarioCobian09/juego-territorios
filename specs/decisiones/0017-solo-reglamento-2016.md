# ADR-0017: Solo el reglamento 2016 como base de reglas

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-REG-001, SPEC-REG-002, SPEC-REG-003 |
| Reemplaza a | ADR-0012 |

## Contexto
ADR-0012 ofrecía tres presets (Recomendado, Moderno 2016 y Clásico 1980) para que cada grupo jugara con el reglamento que conocía. El grupo decidió quedarse **solo con el reglamento 2016**.

## Decisión
- Las reglas del juego son las del [reglamento 2016](../referencias/reglamento-2016.md), sin opciones que las cambien: tabla de ejércitos 2016, bono de territorio +2 por canje, mínimo a mover = atacantes supervivientes, fortificación a territorios conectados.
- Solo son configurables las **comodidades para jugar en línea** (reparto aleatorio, colocación simultánea, defensor automático, temporizador, ataque automático, probabilidades).
- Quedan dos presets: **Recomendado** (con comodidades) y **Oficial 2016** (exactamente como en la mesa).
- Se elimina el resumen del reglamento 1980.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Mantener las reglas de 1980 como opción | Variedad | Más combinaciones que programar y probar, sin que nadie del grupo las pida |

## Consecuencias
- **Positivas:** un motor más simple y menos casos de prueba; una sola referencia de reglas.
- **Negativas:** ninguna relevante para el grupo.
