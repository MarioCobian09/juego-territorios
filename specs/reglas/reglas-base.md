# SPEC-REG-001: Reglas base

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-REG-002 (configuración y presets), SPEC-REG-003 (modos de victoria), SPEC-UX-003 (asistencia), SPEC-ARQ-002, ADR-0005, ADR-0007, ADR-0012 |
| Referencia | [Reglamento 2016](../referencias/reglamento-2016.md): **única base de reglas** (ADR-0017) |

> Los valores marcados con ⚙️ son **comodidades para jugar en línea** que se pueden activar o desactivar por sala; nunca cambian las reglas del reglamento 2016. Sus valores en cada preset ("Recomendado" y "Oficial 2016") están en SPEC-REG-002.
> **Principio:** el sistema calcula, valida y ejecuta todo lo mecánico; el jugador **solo toma decisiones** (SPEC-UX-003).

## 1. Conceptos

| Término | Definición |
|---|---|
| **Territorio** | Región del mapa. Durante la partida siempre tiene un dueño y al menos 1 ejército. |
| **Adyacencia** | Frontera compartida o ruta marítima definida en el mapa. Es simétrica. |
| **Continente / región** | Grupo de territorios que da un bono a quien los controla todos. |
| **Ejércitos** | Unidades indistinguibles; no hay límite por territorio. |
| **Carta** | Un territorio + un símbolo (Infantería, Caballería o Artillería), o un **comodín** (los tres símbolos, sin territorio). |
| **Neutral** | Ejército sin turno de partidas de 2 jugadores (§9): no ataca ni recibe refuerzos. |
| **Canje global** | Contador de canjes hechos por **todos** los jugadores en la partida; determina el valor del siguiente canje. |

## 2. Máquina de estados

```
LOBBY → SETUP_CLAIM → SETUP_PLACE → [SETUP_HQ] → TURN(REINFORCE → ATTACK ⟲ → FORTIFY) → … → GAME_OVER
```

- `SETUP_HQ` solo existe en el modo Cuartel General (SPEC-REG-003 §4).
- `GAME_OVER` se alcanza cuando se cumple la condición de victoria del modo elegido (SPEC-REG-003).

## 3. Preparación

### 3.1 Orden de turnos
El sistema lo sortea; equivale a la "tirada de dado inicial" del reglamento. El primero en el orden es quien reclama primero y quien juega el primer turno.

### 3.2 Reparto de territorios ⚙️
- **Aleatorio:** el sistema reparte todos los territorios de forma equitativa y coloca 1 ejército en cada uno.
- **Draft (como en el modo clásico de 2016):** por turnos, cada jugador elige un territorio libre y coloca 1 ejército en él. El sistema resalta los libres y sugiere uno (SPEC-UX-003).

### 3.3 Ejércitos iniciales
Total por jugador, contando los de §3.2:

| Jugadores | 2 (+neutral) | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| Ejércitos | 40 | 35 | 30 | 25 | 25 |

Un mapa puede redefinir la tabla (SPEC-MAP-001 §3.1).

### 3.4 Colocación inicial ⚙️
- **Uno por uno (reglamento 2016):** en orden de turno, un ejército a la vez.
- **Simultánea:** todos colocan sus ejércitos restantes al mismo tiempo y confirman. Cuando todos confirmaron, o al acabar el tiempo, se revelan a la vez.
- Si se acaba el tiempo, el sistema coloca lo pendiente (§7).

## 4. Fase de refuerzo

### 4.1 Cálculo (lo hace el sistema y muestra el desglose)
```
refuerzos = max(3, floor(territorios_propios / 3)) + Σ bonos de continentes completos + canjes
```

### 4.2 Canje de cartas
- **Grupos válidos:** 3 del mismo símbolo, 3 de símbolos distintos, o 2 cartas cualesquiera + 1 comodín.
- **Valor** (escalonado): según el canje global, 4, 6, 8, 10, 12, 15 y después +5 cada uno (20, 25, …).
- **Bono de territorio:** si una carta canjeada muestra un territorio propio, se colocan +2 ejércitos en él (+2 por cada canje; máximo un bono por canje). Si hay varios candidatos, elige el jugador; si no elige, el sistema toma el más amenazado.
- **Obligatorio:** con 5 o más cartas al iniciar el refuerzo, hay que canjear hasta quedar con 4 o menos. El sistema propone el mejor grupo y el jugador solo confirma o cambia.
- **Opcional:** con 3 o 4 cartas, el jugador decide si canjea o guarda.
- Las cartas canjeadas vuelven al mazo y se baraja.

### 4.3 Colocación
Todos los refuerzos deben colocarse en territorios propios antes de pasar al ataque. El botón "Terminar fase" se activa solo cuando no queda nada por colocar.

## 5. Fase de ataque (opcional y repetible)

### 5.1 Requisitos
- El origen es propio y tiene ≥ 2 ejércitos.
- El destino es adyacente y ajeno (de un rival o neutral).

### 5.2 Dados
- **Atacante:** de 1 a `min(3, ejércitos_origen − 1)`. El sistema preselecciona el máximo.
- **Defensor** ⚙️: de 1 a `min(2, ejércitos_destino)`.
  - `auto-max`: el sistema tira siempre el máximo (más fluido).
  - `defender-chooses` (reglamento 2016): el defensor elige en una ventana breve (5 s) que se le muestra en su pantalla. Si no responde, se usa el máximo.
  - El neutral siempre tira el máximo.

### 5.3 Resolución
1. Se ordenan los dados de cada bando de mayor a menor.
2. Se comparan por pares: el mayor con el mayor y el segundo con el segundo.
3. En cada par, el más alto gana; **en caso de empate gana el defensor**.
4. Cada par perdido quita 1 ejército al bando perdedor. El atacante pierde como máximo 2 por tirada.

### 5.4 Ataque automático (blitz)
El jugador elige "atacar hasta conquistar o hasta quedarme con N". El servidor resuelve las tiradas sucesivas con dados máximos y emite un evento por tirada, para animarlas de forma acelerada. Antes de lanzar, el sistema muestra la **probabilidad de conquista** (SPEC-UX-003 §4).

### 5.5 Conquista
- Si el destino queda en 0, el atacante lo conquista de inmediato.
- Debe mover entre un **mínimo** y `ejércitos_origen − 1`. El mínimo es **1** (ADR-0029, 2026-12-10: el jugador decide cuántas tropas deja atrás; antes eran los atacantes supervivientes de la última tirada).
- El sistema propone una cantidad (SPEC-UX-003) y el jugador ajusta.
- Mientras ese movimiento no se haga, no se permite otra acción. Si se acaba el tiempo, se mueve el mínimo.

### 5.6 Eliminación de un jugador
- Quien elimina recibe todas las cartas del eliminado.
- Si con ellas tiene 6 o más, debe canjear de inmediato hasta quedar con 4 o menos y colocar esos ejércitos antes de seguir atacando.

### 5.7 Carta del turno
Si conquistó al menos 1 territorio en el turno, al terminarlo roba **1 carta** (nunca más). Si el mazo está vacío, no roba.

## 6. Fase de fortificación (opcional)
- **Un único movimiento** por turno: N ejércitos de un territorio propio a otro, dejando ≥ 1 en el origen.
- Alcance: cualquier territorio propio **conectado** por una cadena de territorios propios (no se cruzan territorios ajenos).
- Al fortificar (o saltar la fase) termina el turno.

## 7. Tiempo y automatización por inactividad
- Temporizador de turno ⚙️ (por defecto 120 s, o sin límite). Si hay límite, es un número entero de segundos entre 1 y 3600; fuera de ese rango la configuración se rechaza con `INVALID_CONFIG`.
- Al agotarse el tiempo:
  - refuerzos pendientes → el sistema los coloca en los territorios fronterizos más amenazados;
  - canje obligatorio pendiente → el sistema canjea el mejor grupo;
  - movimiento de conquista pendiente → se mueve el mínimo;
  - ataque → se pasa a fortificación;
  - fortificación → termina el turno.
- Un jugador desconectado conserva su lugar (SPEC-ARQ-001 §6); su turno corre con el temporizador normal.

## 8. Victoria
La define el **modo de juego** elegido en la sala (SPEC-REG-003): Conquista mundial, Objetivos secretos, Cuartel General o Límite de turnos. En **todos** los modos, controlar todos los territorios (o eliminar a todos los rivales) también da la victoria.

## 9. Partidas de 2 jugadores (neutral)
- Se agrega un jugador **neutral** con 40 ejércitos. Los territorios se reparten en 3 partes iguales (dos jugadores y el neutral) y cada parte recibe 1 ejército por territorio.
- **Colocación inicial:** en cada ronda, cada jugador coloca **2 propios** (en uno o dos de sus territorios) **+ 1 neutral** en cualquier territorio neutral, hasta agotar los ejércitos.
- Los neutrales no atacan ni reciben refuerzos, y defienden con el máximo de dados.
- **Victoria:** basta eliminar al rival; no hace falta eliminar al neutral.
- Los comodines se excluyen durante el reparto y luego se agregan al mazo.

## 10. Mazo de cartas
- Una carta por territorio del mapa, con los símbolos indicados en el mapa (o asignados de forma equilibrada, rotando Infantería → Caballería → Artillería) + 2 comodines.
- Se baraja con el PRNG del servidor (ADR-0007).
- En el modo Cuartel General, las cartas de los cuarteles se retiran del mazo (SPEC-REG-003 §4).

## 11. Criterios de aceptación
- [x] CA-1: Con 11 territorios y sin continentes, los refuerzos son 3; con 12, 4; con 14, 4; con 17, 5.
- [x] CA-2: Atacante [6,4,2] contra defensor [5,5] → atacante −1, defensor −1.
- [x] CA-3: Atacante [3] contra defensor [3] → el atacante pierde 1 (empate gana el defensor).
- [x] CA-4: No se puede atacar desde un territorio con 1 ejército ni hacia uno propio o no adyacente.
- [x] CA-5: Tras conquistar con 3 dados se puede mover desde 1 (mover 0 se rechaza).
- [x] CA-6: Con 5 cartas al inicio del refuerzo, colocar sin canjear antes se rechaza.
- [x] CA-7: Los valores escalonados son 4, 6, 8, 10, 12, 15, 20, 25… y el contador es global de la partida.
- [x] CA-8: Solo se roba 1 carta por turno aunque se conquisten varios territorios.
- [x] CA-9: Fortificar hacia un territorio propio sin una cadena de territorios propios que lo una con el origen se rechaza.
- [x] CA-10: Al eliminar a un rival con 3 cartas teniendo 4 propias, se exige canjear antes de continuar.
- [x] CA-11: Canjear 2 grupos en el mismo turno, cada uno con un territorio propio, da +4 de bono en total.
- [x] CA-15: Tras conquistar, el mínimo a mover es 1 sean cuantos sean los dados.
- [x] CA-12: En una partida de 2 jugadores, eliminar al rival termina la partida aunque queden territorios neutrales.
- [x] CA-13: El neutral nunca tiene turno ni recibe refuerzos.
- [x] CA-14: Al agotarse el tiempo con refuerzos pendientes, todos quedan colocados en territorios propios.

## 12. Diferencias con el reglamento 2016

Las reglas son las del reglamento 2016. Solo cambian, de forma configurable, algunas cosas de **ritmo en línea**:

| Tema | Reglamento 2016 | Preset "Recomendado" | ¿Por qué? |
|---|---|---|---|
| Reparto inicial | Al azar (misiones) / draft (clásico) | Aleatorio | Arranque inmediato |
| Colocación inicial | Uno a la vez por turnos | Simultánea | Con 6 jugadores en línea, la versión por turnos tarda mucho |
| Dados del defensor | Elige 1 o 2 | Máximo automático | Evita esperar al defensor en cada tirada; casi siempre conviene el máximo |
| Ataque automático | — | Disponible | Comodidad digital; no cambia las probabilidades |
| Temporizador | — | 120 s | Ritmo en línea |
| Misiones secretas | 13 cartas del tablero oficial | Misiones propias por mapa | Mapas propios (ADR-0010, ADR-0013) |

El preset **"Oficial 2016"** desactiva todas las comodidades y juega exactamente como en la mesa (SPEC-REG-002 §3).

## 13. Preguntas abiertas
- [ ] ¿El preset por defecto en el lobby es "Recomendado" u "Oficial 2016"? (Se asume "Recomendado".)

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | Comparación con el reglamento de 1980: reglas de 2 jugadores con colocación neutral; el defensor puede elegir dados; presets; §12 de diferencias; automatización por inactividad. |
| 2026-12-05 | Comparación con el reglamento de 2016: tabla de ejércitos configurable, `territoryBonusLimit`, `conquestMinMove`; §12 con tres columnas. |
| 2026-12-05 | **Solo reglamento 2016** (ADR-0017): se eliminan las opciones del reglamento 1980; tabla de ejércitos 2016, bono +2 por canje, mínimo = atacantes supervivientes, fortificación conectada; §12 compara solo con 2016. |
| 2026-12-05 | **Aceptada** para la Fase 0. §9: con 2 jugadores el reparto siempre es aleatorio en 3 partes; si N no es múltiplo de 3, el resto va al neutral. Colocación simultánea: cada jugador coloca también la mitad de los neutrales pendientes (el primero, la mitad hacia arriba). Uno por uno: cada ronda `min(2, propios)` + 1 neutral; los neutrales sobrantes los reparte el sistema. El paso de refuerzo a ataque es explícito (`END_PHASE`); el automático lo hace la interfaz. |
| 2026-12-10 | Mínimo tras conquistar = 1 (ADR-0029): CA-5 y CA-15 reescritos. La sugerencia del bot avanza con el máximo menos un tercio del margen. |
| 2026-12-05 | CA-15 corregido: en la tirada que conquista el atacante nunca pierde ejércitos, así que el mínimo a mover es igual a los dados de esa tirada. |
| 2026-12-05 | Cierre de la Fase 0: §7, `turnTimerSeconds` tiene un tope de 3600 s (una hora); más se rechaza con `INVALID_CONFIG`. |
| 2026-12-05 | Cierre de la Fase 0: CA-1 a CA-15 en verde con pruebas del motor (`packages/shared/test`, buscar el ID del CA). |
