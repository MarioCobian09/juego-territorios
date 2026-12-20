# SPEC-REG-003: Modos de juego y condiciones de victoria

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-REG-001 §8, SPEC-REG-002, SPEC-MAP-001, SPEC-UX-003 §6, ADR-0013 |

## 1. Resumen

| Modo | Jugadores | Objetivo | Duración | Origen |
|---|---|---|---|---|
| **Conquista mundial** | 2–6 | Controlar todos los territorios | Larga | 2016 ("Clásico" y "2 jugadores") |
| **Objetivos secretos** | 3–6 | Cumplir una misión oculta | Media | 2016 ("Misión secreta"); **misiones de diseño propio** |
| **Cuartel General** | 3–10 | Capturar cuarteles enemigos conservando el propio | Corta | 2016 ("Capital") |
| **Límite de rondas** | 2–6 | Tener más territorios al final de la ronda R | Fija | Propio |

**Regla común:** en todos los modos, quien controle todos los territorios (en partidas de 2, quien elimine al rival) gana de inmediato.

**Momento de la comprobación:** la victoria se evalúa para **todos los jugadores** tras cada acción aceptada, no solo para el jugador activo: una misión de eliminar puede cumplirse en el turno de otro (§3.3). Si se cumple, la partida termina en ese instante (`GAME_OVER`), aunque queden fases del turno. Si dos jugadores cumplen a la vez, gana el jugador activo. Si queda un movimiento de conquista pendiente, la victoria se evalúa sobre el tablero con el mínimo ya movido (el tablero con el que terminaría la partida).

## 2. Conquista mundial
- Gana quien controla el 100 % de los territorios.
- Con 2 jugadores, gana quien elimina al rival (los neutrales no cuentan; SPEC-REG-001 §9).

## 3. Objetivos secretos

### 3.1 Reparto
- Al terminar la preparación, el sistema reparte **una misión secreta** a cada jugador, elegida al azar entre las misiones del mapa (`MapDefinition.missions`, SPEC-MAP-001).
- Nunca se asigna a un jugador una misión de "eliminar" contra sí mismo ni contra un color que no está en la partida.
- La misión solo la ve su dueño (canal `private`). Los espectadores no la ven. Al terminar la partida se revelan todas.

### 3.2 Tipos de misión (parametrizados por mapa)

| Tipo | Parámetros | Se cumple cuando… |
|---|---|---|
| `conquer-continents` | `continents: string[]`, `plusAny?: number` | Controlas por completo esos continentes (y `plusAny` continentes más, a tu elección). |
| `occupy-territories` | `count: number` | Controlas al menos `count` territorios. |
| `occupy-fortified` | `count: number`, `minArmies: number` | Controlas al menos `count` territorios con `minArmies` o más ejércitos en cada uno. |
| `eliminate-player` | `target: PlayerId` | El objetivo queda eliminado, **lo elimine quien lo elimine** (§3.3). |

Recomendaciones de escala para un mapa de N territorios (el mapa define los valores finales):
- `occupy-territories`: ≈ 57 % de N (24 en un mapa de 42).
- `occupy-fortified`: ≈ 43 % de N con 2 ejércitos (18 en un mapa de 42).

### 3.3 Reglas especiales de "eliminar" (como en 2016)
- Si **otro jugador** elimina a tu objetivo, te ayudó sin querer: **tú ganas** en ese momento, aunque no sea tu turno.
- `target` se refiere a un **jugador concreto de la partida** (asignado al repartir). Como nunca se te asigna a ti mismo, no hace falta la regla del reglamento para ese caso.
- Si el objetivo **abandona** la partida (no es eliminado en el tablero), tu misión se convierte en `occupy-territories` con el valor por defecto del mapa, y se te avisa en privado.

### 3.4 Progreso visible
El sistema muestra al dueño el progreso de su misión (por ejemplo, "Continente Norte ✔ · Continente Sur 5/9" o "Territorios 19/24"). Ver SPEC-UX-003 §6.

## 4. Cuartel General

### 4.1 Elección (`SETUP_HQ`)
- Tras la colocación inicial, cada jugador elige **en secreto y a la vez** uno de sus territorios como cuartel general.
- El sistema sugiere el más defendible (más ejércitos y menos fronteras enemigas). Si se acaba el tiempo, se usa la sugerencia.
- Cuando todos eligieron, se revelan simultáneamente con una animación. Las cartas de esos territorios se retiran del mazo.

### 4.1 bis Refuerzos por capitales (ADR-0042)
- Cada capital revelada que controlas al empezar tu turno, la tuya o una ajena, da **2 ejércitos extra**.

### 4.2 Objetivo

| Jugadores | Normal (por defecto) | Corto (`short: true`) |
|---|---|---|
| 3 | 2 (todos) | 2 |
| 4 | 3 (todos) | 2 |
| 5–6 | todos | 3 |

…**mientras controlas tu propio cuartel**. (En el reglamento 2016, el objetivo corto es opcional).

### 4.3 Reglas
- Un cuartel cuenta como capturado por **quien controla ese territorio en ese momento**. Equivale a "la carta del cuartel pasa a quien lo conquista" del reglamento 2016: si lo pierdes, deja de contar para ti; y puedes recuperar el tuyo reconquistándolo.
- Perder tu propio cuartel **no te elimina**, pero no puedes ganar hasta recuperarlo.
- Los cuarteles se marcan en el mapa con un emblema visible para todos.
- El cuartel de un jugador eliminado sigue contando para quien controle ese territorio (si no, el objetivo de 5–6 jugadores sería inalcanzable tras la primera eliminación).

## 5. Límite de rondas
- Tras `rounds` rondas completas (todos jugaron `rounds` turnos), gana quien controla más territorios.
- `rounds` es un entero entre 1 y 500; fuera de ese rango la configuración se rechaza con `INVALID_CONFIG` (sin tope, el modo dejaría de ser un límite real).
- Desempates: más ejércitos en total; después, mayor suma de bonos de los continentes que controla; después, quien jugó antes en el orden.

## 6. Criterios de aceptación
- [x] CA-1: Con misión `occupy-territories: 24`, al conquistar el territorio número 24 la partida termina en ese momento.
- [x] CA-2: Si B elimina a C durante su turno y la misión de A es "eliminar a C", A gana en ese momento.
- [x] CA-3: Ningún jugador recibe una misión para eliminarse a sí mismo.
- [x] CA-4: Un espectador nunca recibe información de las misiones antes de `GAME_OVER`.
- [x] CA-5: En Cuartel General corto con 4 jugadores, controlar 2 cuarteles enemigos sin el propio **no** da la victoria.
- [x] CA-6: Recuperar tu propio cuartel con 2 enemigos ya controlados (modo corto, 4 jugadores) da la victoria de inmediato.
- [x] CA-7: En límite de rondas, el empate en territorios se resuelve por el total de ejércitos.
- [x] CA-8: Los modos Objetivos secretos y Cuartel General no se pueden elegir con 2 jugadores.

## 7. Preguntas abiertas
- [ ] ¿Agregamos tipos de misión propios? Por ejemplo, "controlar N territorios costeros" o "mantener un continente durante 2 turnos seguidos".

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | Ajuste al reglamento 2016: eliminar por terceros cumple la misión; modos de 3–6 jugadores; Cuartel General normal o corto; la comprobación de victoria es para todos los jugadores. |
| 2026-12-05 | **Aceptada** para la Fase 0. Mazo de misiones de la partida = misiones del mapa + un `eliminate-player` por jugador, repartido sin reemplazo. El abandono del objetivo (§3.3) se implementa en la Fase 2, con las salas. |
| 2026-12-05 | Precisiones de la Fase 0: cuarteles de eliminados cuentan; el desempate usa la suma de bonos; la victoria se evalúa con el mínimo de conquista movido. |
| 2026-12-05 | Cierre de la Fase 0: §5, `rounds` tiene un tope de 500; más se rechaza con `INVALID_CONFIG`. |
| 2026-12-05 | Cierre de la Fase 0: CA-1 a CA-8 en verde con pruebas del motor (`packages/shared/test`, buscar el ID del CA). |
