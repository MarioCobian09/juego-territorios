# ADR-0014: El sistema automatiza todo lo que no es una decisión

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-UX-003, SPEC-REG-001 §7 |

## Contexto
El grupo quiere que, como en los juegos digitales de conquista, el jugador solo decida: nada de contar ejércitos, recordar reglas ni calcular canjes.

## Decisión
- El motor compartido expone, además de `applyAction`:
  - `validActions(state, player)`: qué se puede hacer ahora;
  - `attackOdds(...)`: probabilidad exacta de conquista;
  - `suggest*(...)`: valores propuestos (canje, movimiento, bono, cuartel, territorio en el draft);
  - `missionProgress(...)`: progreso de la misión.
- La interfaz solo muestra opciones de `validActions` y preselecciona las sugerencias.
- Lo obligatorio o sin decisión lo ejecuta el sistema, con posibilidad de deshacer antes de confirmar cuando aplica.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Ayudas calculadas solo en la interfaz | Rápido de hacer | La lógica se duplicaría y divergiría del motor |
| Interfaz "de mesa" (el jugador hace todo) | Fiel al juego físico | Lento y con errores; justo lo que el grupo no quiere |

## Consecuencias
- **Positivas:** curva de aprendizaje mínima; las mismas funciones servirán para el bot de la Fase 4.
- **Negativas:** el motor crece (más funciones puras que probar).
