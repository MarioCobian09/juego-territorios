# SPEC-PRD-001: Visión y alcance

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-PRD-002, ADR-0010 |

## 1. Propósito

Un juego de estrategia por turnos de conquista de territorios que se juega en el navegador, pensado para partidas entre amigos. La referencia de sensación es la de los juegos digitales de conquista con estilo de "tablero animado": batallas con dados visibles, tropas que se mueven y un mapa vivo que todos ven cambiar al mismo tiempo.

## 2. Público

- Un grupo de amigos (de 2 a 10 jugadores por partida, según el mapa) más espectadores opcionales.
- Juegan desde el navegador, con dispositivos mezclados: unos desde computadora y otros desde celular. La interfaz es táctil primero y se adapta al tamaño de pantalla (ADR-0025).

## 3. Pilares del producto

1. **Tiempo real compartido.** Todos (jugadores y espectadores) ven cada acción en el momento en que ocurre.
2. **Se siente vivo.** Cada acción importante tiene animación y sonido.
3. **Variedad.** Varios mapas y opciones de reglas configurables por sala.
4. **Justo.** El azar y las reglas se resuelven en el servidor; nadie puede hacer trampa desde el navegador.
5. **Fácil de entrar.** Compartes un código de sala y tus amigos entran sin instalar nada.
6. **El sistema hace todo, el jugador solo decide.** Cálculos, reglas y movimientos mecánicos son automáticos (SPEC-UX-003).
7. **Cámara viva.** Zoom libre y vista cinemática en cada batalla (SPEC-UX-004).

## 4. Alcance

### 4.1 MVP (hasta la Fase 3 del roadmap)
- Reglas base completas del reglamento 2016 (SPEC-REG-001), con los presets Recomendado y Oficial 2016.
- Modos Conquista mundial, Objetivos secretos, Cuartel General y Límite de rondas (SPEC-REG-003).
- Mapa mundial (`mundo`, 45 territorios; SPEC-MAP-003).
- Salas privadas con código, de 2 a 10 jugadores, con espectadores.
- Reconexión tras una desconexión breve.
- Temporizador de turno.
- Animaciones de batalla, conquista, refuerzos y movimiento; sonidos básicos.
- Chat de texto en la sala.

### 4.2 Posterior
- Más mapas (Europa primero) y un editor de mapas.
- Variante de niebla de guerra.
- Bots (IA) para completar partidas o reemplazar a jugadores desconectados.
- Repeticiones de partidas, historial y estadísticas.
- Inicio de sesión con Discord.

### 4.3 Fuera de alcance
- Matchmaking público con desconocidos.
- Monetización.
- Aplicaciones nativas.

## 5. Criterios de aceptación del MVP

- [ ] CA-1: 3 amigos en computadoras distintas completan una partida de principio a fin en el mapa pequeño.
- [ ] CA-2: Un espectador que entra a mitad de partida ve el estado actual correcto y las animaciones siguientes.
- [ ] CA-3: Si un jugador recarga la página durante su turno, vuelve a la partida en su mismo lugar.
- [ ] CA-4: Ninguna acción inválida enviada a mano (por ejemplo, desde la consola) modifica el estado.

## 6. Preguntas abiertas
- [ ] Nombre definitivo del juego.
- [x] Estilo visual: «tablero animado» de diseño propio (ADR-0019).
- [ ] ¿Partidas solo en una sesión (en vivo) o también asíncronas (un turno al día)? El MVP asume en vivo.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | Pilares 6 y 7 (asistencia y cámara); los modos de juego entran al MVP; el mapa mundial es el primero. |
| 2026-12-05 | Estilo visual resuelto: «tablero animado» (ADR-0019). |
| 2026-12-05 | El móvil deja de ser posterior: público con dispositivos mezclados; interfaz táctil primero (ADR-0025). |
