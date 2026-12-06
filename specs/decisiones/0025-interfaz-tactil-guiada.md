# ADR-0025: Interfaz táctil, guiada y con números

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Fecha | 2026-12-05 |
| Specs afectadas | SPEC-UX-001, SPEC-PRD-001 (visión), SPEC-PRD-002 (roadmap) |
| Revisa | La decisión de la visión de dejar el móvil para después |

## Contexto
El grupo jugará con dispositivos mezclados: unos desde computadora y otros desde celular. La interfaz planeada dependía del mouse y del teclado (Shift+clic, clic derecho, pasar el cursor) y no funciona con el dedo. Además, el grupo no quiere manejar piezas de distinto valor (infantería, caballería, artillería): prefiere ver y ajustar **números**.

## Decisión
1. **Táctil primero, escritorio también.** Toda acción se puede hacer con un clic o un toque. Ninguna acción exige teclas, clic derecho, Shift ni pasar el cursor. Existen unos pocos atajos de teclado complementarios (SPEC-UX-001 §5.1), pero nunca son la única vía y no se agregan más sin pedirlo el grupo.
2. **La interfaz se adapta al tamaño de pantalla** (ancha: paneles laterales; angosta: panel inferior sobre el mapa). Objetivos táctiles de al menos 44 px.
3. **Números, no fichas.** Cada territorio muestra una insignia con el color del dueño y la cantidad de ejércitos. Colocar, atacar y mover consiste en subir o bajar números con botones `[−] n [+]` que aparecen junto al territorio.
4. **El juego guía el turno.** Una barra de fase siempre visible muestra el paso actual y el siguiente, y un panel de acciones pregunta «¿qué quieres hacer?» con botones grandes. El orden es el del reglamento 2016: refuerzo → ataque → mover tropas (fortificar) → fin del turno.
5. **Cada decisión es una pregunta con botones.** Las sugerencias y los atajos (`Todos aquí`, `Mínimo`, `La mitad`, `Hasta ganar`) sustituyen a las combinaciones de teclas.

## Alternativas descartadas
- **Escritorio primero y adaptar después:** rehacer los controles cuesta más que diseñarlos bien desde el principio.
- **Aplicación aparte para móvil:** doble trabajo; la interfaz adaptable lo cubre.
- **Fichas de distinto valor:** añade complejidad que el grupo no quiere y no aporta a las reglas.

## Consecuencias
- **Positivas:** una sola interfaz para todos los dispositivos; el primer turno se entiende sin leer reglas (SPEC-UX-003 CA-1).
- **Negativas:** algo menos de velocidad para jugadores expertos con teclado (se compensa con atajos opcionales); la prueba de la interfaz debe cubrir tamaños de móvil y de escritorio.
