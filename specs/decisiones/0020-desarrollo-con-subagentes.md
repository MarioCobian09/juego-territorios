# ADR-0020: Desarrollo con subagentes Sonnet y pruebas exhaustivas

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-ARQ-003 (herramientas), ADR-0011 (estrategia de pruebas) |

## Contexto
El usuario quiere que el desarrollo lo hagan **subagentes con el modelo Sonnet** y que todo se **pruebe a fondo**. Hace falta un flujo repetible que no dependa de la memoria de una conversación.

## Decisión
Cada bloque de trabajo sigue este flujo, coordinado por la sesión principal:

1. **Plan:** se escribe un plan con tareas pequeñas. Cada tarea tiene requisitos exactos y un criterio de hecho medible (pruebas que deben pasar). Las restricciones globales van en un archivo aparte.
2. **Pruebas primero:** la primera tarea de cada bloque escribe o amplía las pruebas que fijan el contrato. Esas pruebas fallan en rojo antes de implementar.
3. **Por cada tarea:**
   - un agente `implementador` (Sonnet) la implementa y corre las pruebas;
   - un agente `revisor` (Sonnet) la revisa con el diff y da dos veredictos: cumplimiento de la spec y calidad;
   - si hay problemas, se reanuda al mismo implementador para corregirlos.
4. **Al final:**
   - un agente `probador` (Sonnet) corre toda la suite varias veces, revisa capturas y hace pruebas exploratorias, y reporta hallazgos sin arreglar nada;
   - la sesión principal hace la revisión visual final.
5. **Registro:** un registro de progreso (ledger) anota cada tarea, cada decisión y cada hallazgo aparcado.

Las definiciones de los agentes están en `.claude/agents/` (`implementador.md`, `revisor.md`, `probador.md`, todas con `model: sonnet`).

**Pruebas del mapa** (`tools/mapas/pruebas/`, `npm test`), con `node:test` y `playwright-core` sobre el Chrome local (sin descargar navegadores):
- **estáticas** (`mapa.test.mjs`): estructura del SVG, grafo, fronteras compartidas, segmentos espurios, anclas, presupuesto de tamaño, estilo, bordes y montañas;
- **de navegador** (`vista.test.mjs`): carga sin errores, reposo sin resaltados, hover discreto, selección única con línea blanca, batalla completa y capturas para revisión humana.

## Alternativas consideradas
| Opción | A favor | En contra |
|---|---|---|
| Hacer todo en la sesión principal | Menos coordinación | Más caro; sin revisión independiente |
| Subagentes sin revisión | Rápido | Los errores llegan al usuario |
| Implementador + revisor + probador (elegida) | Revisión independiente por tarea; pruebas como contrato | Más pasos por tarea |

## Consecuencias
- **Positivas:** cada cambio llega probado y revisado; las capturas permiten juzgar el arte.
- **Negativas:** sin repositorio git, los diffs se obtienen con instantáneas de las carpetas. Cuando el usuario quiera, conviene inicializar git y usar commits por tarea.
