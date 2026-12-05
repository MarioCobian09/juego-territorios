# SPEC-UX-001: Interfaz y flujo de pantallas

| Campo | Valor |
|---|---|
| Estado | Borrador |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-UX-002, SPEC-ARQ-002 |

## 1. Flujo de pantallas

```
Inicio ──► Crear sala ──► Lobby ──► Partida ──► Resultados
   │                        ▲
   └──► Unirse con código ──┘   (o "Ver como espectador")
```

| Pantalla | Contenido |
|---|---|
| **Inicio** | Campo de apodo, botones "Crear sala" y "Unirse con código". |
| **Lobby** | Código y enlace para copiar, lista de jugadores (color, listo, anfitrión), configuración (solo la edita el anfitrión), chat, botón "Iniciar". |
| **Partida** | Tablero a pantalla completa + HUD (§2). |
| **Resultados** | Ganador, estadísticas básicas (territorios en el tiempo, batallas ganadas), "Revancha" (misma sala y configuración). |

## 2. HUD de la partida

```
┌─────────────────────────────────────────────────────────────────┐
│ [Turno 7] Jugador activo: ● Rojo   Fase: ATAQUE   ⏱ 01:24        │ barra superior
├───────────┬───────────────────────────────────────────┬─────────┤
│ Jugadores │                                           │  Chat / │
│ ● Rojo  14│              TABLERO (PixiJS)              │ registro│
│ ● Azul  11│                                           │   de    │
│ ● Verde  9│                                           │ eventos │
│ (cartas)  │                                           │         │
├───────────┴───────────────────────────────────────────┴─────────┤
│ Acciones de la fase:  [Dados: 1 2 3] [Atacar] [Auto] [Terminar] │ barra inferior
│ Mis cartas: 🂠 🂠 🂠  [Canjear]                                     │
└─────────────────────────────────────────────────────────────────┘
```

### 2.1 Elementos clave del HUD
- **Banner de fase** arriba al centro: las fases del turno como pestañas (Refuerzo · Ataque · Fortificar), la actual resaltada, y un **botón grande para terminar la fase**.
- **Barra de selección** abajo: `[Origen] ──► [Destino]` con los nombres de los territorios elegidos.
- **Burbuja de ayuda** contextual (SPEC-UX-003 §7).
- **Botones laterales:** estadísticas, vista general 🌐 y objetivo/cartas.
- **Placa del jugador activo** (nombre, color, emblema) arriba a la izquierda.
- Durante una batalla, el HUD cambia a la vista cinemática (SPEC-UX-004 §3).

## 3. Interacción con el tablero

| Fase | Interacción |
|---|---|
| Refuerzo | Clic en un territorio propio = +1 ejército. Shift+clic = +5. Clic derecho = deshacer (antes de confirmar). Botón "Confirmar colocación". |
| Ataque | Clic en el origen (se resaltan los destinos válidos), clic en el destino, elegir dados, "Atacar" o "Auto". También se puede arrastrar del origen al destino. |
| Conquista | Control deslizante entre el mínimo y el máximo de ejércitos a mover y botón "Mover". |
| Fortificación | Origen → destino (se resaltan los conectados), deslizante de cantidad y "Mover", o "Terminar turno". |
| Todas | Pasar el cursor sobre un territorio muestra su nombre, dueño, ejércitos y continente. Zoom con la rueda del ratón y desplazamiento arrastrando el fondo. |

- Las acciones inválidas no se pueden ni elegir: el cliente usa el motor de reglas compartido para resaltar solo lo que es válido.
- El jugador que **no** tiene el turno ve todo igual, pero sin controles activos.

## 4. Espectadores
- Ven lo mismo que un jugador sin turno, sin cartas de nadie.
- Opción "Seguir la acción": la cámara se mueve automáticamente a cada batalla.

## 5. Accesibilidad
- Los colores de los jugadores se distinguen también para daltonismo: la paleta se elige con ese criterio y cada jugador tiene además un patrón o emblema.
- Todo el texto tiene buen contraste. El tamaño de la interfaz es escalable.

## 6. Criterios de aceptación
- [ ] CA-1: En la fase de ataque, al seleccionar un origen se resaltan solo los destinos válidos.
- [ ] CA-2: Un jugador sin turno no puede activar ningún control de acción.
- [ ] CA-3: El enlace de invitación del lobby lleva directamente a la sala.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | §2.1: elementos clave del HUD (banner de fase, barra origen → destino, ayudas, botones laterales). |
