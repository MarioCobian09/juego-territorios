# SPEC-REG-004: Modo «Reinos» (Europa medieval)

| Campo | Valor |
|---|---|
| Estado | Implementada (2026-12-15) |
| Creada | 2026-12-15 |
| Relacionadas | SPEC-REG-001, SPEC-MAP-006, SPEC-UX-003, ADR-0010, ADR-0033, ADR-0034, ADR-0035, ADR-0037 |

## 1. Propósito
Un juego distinto sobre el mapa `europa`, inspirado en las reglas de Risk Europa (edición 2016) que aportó el usuario. El mapa `europa` con las reglas normales **se conserva**; «Reinos» se elige como modo. Las reglas están contadas con palabras propias; nombres comerciales, arte y tablero del original no se usan (ADR-0010).

## 2. En qué se diferencia del modo normal

| | Modo normal | Reinos |
|---|---|---|
| Ganar | Conquistar el mundo, misión, cuartel o rondas | Tener **7 coronas** al acabar una ronda (8 con 3 jugadores, 10 con 2) |
| Turno | Refuerzo → ataque → mover | Cada ronda eliges **2 cartas de orden en secreto**; se revelan por turnos, una y luego la otra |
| Ejércitos | Todos iguales | 4 unidades: lacayo, arquero, caballería y arma de asedio |
| Refuerzos | Gratis cada turno | Se **compran con monedas**, que se cobran con la orden Tributo |
| Territorios vacíos | No hay | Casi todo el mapa empieza sin dueño |
| Ataque | Los dados se tiran en el momento | Entras al territorio y queda **en disputa**; las batallas se resuelven al final de la ronda |
| Dados | 3 contra 2 | Por rangos: asedio, arqueros, caballería y ataque general (este sí, 3 contra 2) |
| Zonas con bono | Sí | No: hay **ciudades** con valor y 8 con una ventaja propia |
| Castillos | No | Solo se atacan llevando un arma de asedio; quien defiende repite dados |

Se reutiliza: mapa, cámara, insignias, flechas, dados 3D, franja y encuadre de combate, transición de turno, selector − / + / ✓, chat, sala, reconexión, plazos, bots (con otra estrategia), tutorial.

## 3. Especificación

### 3.1 Piezas
| Unidad | Precio | Tope por jugador | Dados | Acierta con |
|---|---|---|---|---|
| Lacayo | 1 | 35 | — | solo en el ataque general |
| Arquero | 2 | 12 | 1 | 5+ |
| Caballería | 3 | 12 | 1 | 3+ |
| Arma de asedio | 10 | 4 | 2 | 3+ |

Castillo: 12 monedas (8 en toda la partida, uno por territorio, no en disputa). Carta de corona: 10 monedas (8 en toda la partida; una por jugador y ronda).

### 3.2 Ciudades
Van sobre los territorios del mapa `europa`. «Mayor» = corona dorada: da ventaja y es donde se puede empezar.

| Ciudad | Territorio (`id` en `europa.json`) | Valor | Mayor | Ventaja |
|---|---|---|---|---|
| Londres | Inglaterra | 3 | sí | Al cobrar tributo con ella: +2 arqueros en Londres |
| París | Francia | 3 | sí | Al cobrar: +1 caballería y +1 lacayo en París |
| Madrid | León y Castilla | 3 | sí | Al cobrar: +4 lacayos en Madrid |
| Roma | Roma | 4 | sí | Vale 2 coronas |
| Berlín | Sajonia | 4 | sí | Tras expandirte, una maniobra gratis; los castillos cuestan 3 menos |
| Estocolmo | Suecia | 3 | sí | +4 monedas por cada batalla ganada atacando (no por asalto de asedio) |
| Constantinopla | Constantinopla | 3 | sí | Cada arma de asedio comprada trae 4 lacayos |
| Kiev | Rutenia | 2 | sí | Puedes reclutar en territorios sin ciudad conectados a Kiev |
| Dublín | Irlanda | 2 | no | |
| Zúrich | Suabia | 2 | no | |
| Buda | Hungría | 3 | no | |
| Varsovia | Polonia | 2 | no | |
| Atenas | Grecia | 2 | no | |
| Nóvgorod | Nóvgorod | 4 | no | |
| Bugía | Argelia | 3 | no | |

En el mapa, cada ciudad es una maqueta 3D con su monumento, amurallada si tiene castillo (ADR-0047), y lleva al pie su corona (dorada las mayores, negra las demás) con su valor dentro.

La ventaja de una ciudad ganada vale **desde la ronda siguiente**.

### 3.3 Preparación (4 jugadores)
1. Cada uno recibe 5 monedas, 1 corona y 1 castillo.
2. Puja secreta: quien más ofrece paga y es **primer jugador**; los demás conservan sus monedas. Empate: dados.
3. Por turnos, cada uno elige una ciudad mayor libre: pone corona y castillo, cobra su valor y reparte 10 lacayos entre la ciudad y **un** territorio vecino sin ciudad (al menos 1 en la ciudad).

### 3.4 Ronda
1. Todos eligen en secreto 2 cartas de su mano y su orden.
2. Desde el primer jugador: cada uno revela la 1.ª y hace **una** de sus dos órdenes, más la acción extra si la carta la tiene (antes o después). Luego, igual con la 2.ª.
3. Se resuelven las batallas, en un orden automático.
4. Se miran las coronas. Si nadie gana, las cartas jugadas se descartan. Sin cartas en la mano se recuperan las 8 (cada 4 rondas).

No hacer nada con una carta está permitido. Si el primer jugador cambia a mitad de ronda, afecta a la siguiente.

### 3.5 Baraja (8 cartas, igual para todos)
El reglamento muestra 5 cartas distintas pero no cuántas hay de cada una. Reparto propuesto, configurable en una constante:

| Copias | Acción extra | Órdenes (se elige una) |
|---|---|---|
| 2 | Fortificar | Expansión / Maniobra |
| 1 | Asalto de asedio | Expansión / Maniobra |
| 2 | — | Doble expansión / Maniobra |
| 2 | — | Tributo / Gasto |
| 1 | Yo, el rey | Tributo / Gasto |

### 3.6 Órdenes
- **Expansión:** de un territorio tuyo a **un** vecino vacío o enemigo, dejando al menos 1 unidad. Vacío: es tuyo ya; si tiene ciudad ganas su corona y cobras su valor. Enemigo: queda en disputa. Con castillo enemigo hace falta llevar un arma de asedio. No se entra en un territorio ya en disputa ni en uno propio.
- **Doble expansión:** lo mismo hacia hasta dos vecinos del mismo origen.
- **Maniobra:** mueve unidades de un territorio tuyo a otro a 1 o 2 pasos, por territorios tuyos, que sea tuyo o esté en disputa contigo (ahí se detienen). Donde hay ciudad o castillo queda al menos 1; los demás se pueden dejar vacíos, y entonces quedan sin dueño (ADR-0051). No se sale de un territorio en disputa.
- **Tributo:** eliges una ciudad tuya y cobras el valor de todas las ciudades conectadas a ella por territorios tuyos, y 1 por cada territorio sin ciudad. Los que están en disputa ni cuentan ni conectan.
- **Gasto:** compras unidades, castillos y una carta de corona. Las unidades van a ciudades o castillos tuyos que no estén en disputa.
- El defensor de un territorio en disputa puede expandirse desde él si deja tantas unidades como tenga el atacante.

### 3.7 Acciones extra
- **Fortificar:** 3 lacayos en una ciudad tuya, o 4 en un castillo tuyo. Se puede en disputa si defiendes.
- **Asalto de asedio:** desde un territorio con armas de asedio a un vecino por tierra (no por mar, ni desde o hacia disputas): 2 dados por arma, cada 3+ quita una unidad que elige el dueño. No hay dados de defensa. Puede vaciar el territorio, que queda sin dueño.
- **Yo, el rey:** tomas la ficha de primer jugador al revelar la carta.

### 3.8 Batalla
Se repite hasta que quede un solo bando: **asedio → arqueros → caballería → ataque general**.
- En los tres primeros los dos tiran a la vez y los aciertos no se pueden evitar; las bajas se quitan antes del rango siguiente. Quien no tiene esa unidad no tira.
- Ataque general: atacante 1–3 dados y defensor 1–2 según sus unidades; se comparan de mayor a menor y el empate es del defensor.
- **Adaptación en línea:** las bajas son siempre las unidades más baratas; nadie tiene que elegirlas a mitad de la batalla.
- Castillo: el defensor repite todos los dados de **un** rango por vuelta; lo hace solo cuando le conviene.
- Si caen los dos, el territorio queda sin dueño y su corona vuelve a la reserva; el castillo sigue en pie.
- Quien gana se queda territorio, ciudad, corona y castillo. No se cobra el valor de la ciudad.

### 3.9 Final
- Gana quien llega a las coronas necesarias al acabar una ronda. Empate: más territorios; luego, más monedas (la ficha de primer jugador cuenta 10).
- Sin ciudades al acabar una ronda: eliminado, y sus unidades salen del mapa. Si tiene alguna carta de corona, se salva durante una ronda más.

### 3.10 Con 2 o 3 jugadores: mercenarios
Los mercenarios son ejércitos completos: tienen monedas, baraja y ciudades, y no los maneja nadie fijo.

- **Cada ronda**, después de elegir cartas, se puja en secreto por mandar cada ejército. Quien gana paga a los mercenarios y hace su turno como si fuera suyo, con las dos cartas de arriba de su baraja barajada.
- **3 jugadores:** un ejército, en 2 ciudades mayores al azar (10 lacayos en cada una, castillo en la primera, 5 monedas más sus valores). Juega el último. Cada jugador empieza con 2 ciudades y 5 lacayos por ciudad; castillo en la primera. Se gana con 8 coronas.
- **2 jugadores:** dos ejércitos con 1 ciudad cada uno, cada uno con su puja y siempre detrás del mismo jugador. Cada jugador empieza con 3 ciudades (5 lacayos cada una, castillo en las dos primeras). Se gana con 10 coronas.
- Un ejército mercenario que se queda sin ciudades queda eliminado.

### 3.11 Fuera de la primera versión
Misiones del reino (cartas de corona con misión secreta). Con 5 y 6 jugadores se juega como con 4 (una ciudad cada uno, 7 coronas) y con más castillos.

## 4. Diseño técnico
- Motor puro aparte en `packages/shared/src/reinos/`: no mezclar sus reglas en `engine/`. Mismo patrón: estado serializable, `aplicar(estado, acción, rng)` → estado y eventos, vista pública sin secretos (pujas y cartas elegidas), azar solo en el servidor.
- La sala lo elige con `config.mode = { type: "reinos" }`; el servidor y la sesión local delegan en el motor que corresponda.
- Cliente: pantalla propia en `apps/client/src/ui/reinos/` que reutiliza `MapView`, el tutorial y el chat. Batalla, cartas, mercado y puja son propios, con aspecto antiguo (ADR-0035). Mapa, marchas, asaltos y batalla, en 3D con versión plana de respaldo (ADR-0047).

## 5. Orden de entrega
1. Motor y pruebas (reglas, secretos, partidas completas al azar). 2. Bots. 3. Partida local. 4. En línea. 5. Animaciones propias y tutorial.

## 6. Criterios de aceptación
- [x] CA-1 (`packages/shared/test/reinos.test.ts`, 2 a 6 bots): Con semilla fija, una partida de 4 bots acaba con un ganador en las coronas exigidas, también con 2 y 3 jugadores y mercenarios.
- [x] CA-2 (misma prueba y `apps/server/test/reinos.test.ts`): La vista de un jugador nunca contiene pujas, cartas elegidas ni manos de otros antes de revelarse.
- [x] CA-3 (`packages/shared/test/reinos.test.ts`): Atacar un castillo sin arma de asedio se rechaza.
- [x] CA-4 (`packages/shared/test/reinos.test.ts`): Un territorio en disputa corta la conexión al cobrar tributo.
- [x] CA-5 (`packages/shared/test/reinos.test.ts`): Los rangos quitan bajas simultáneas y, si caen los dos, el territorio queda libre.
- [x] CA-6 (`apps/client/e2e/reinos.e2e.ts` y `reinosRed.e2e.ts`): Se juega entera con toques a 844×390 y en 1280×800 en local; en línea, dos rondas con dos navegadores y un bot.

## 7. Preguntas abiertas
- [ ] Composición exacta de la baraja (§3.5): el usuario puede mirarla en su caja del juego.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-24 | Mapa, marchas, asaltos, castillos y batalla en 3D; las marchas largas o por mar duran algo más (ADR-0047) |
| 2026-12-16 | Mercenarios con puja, coronas y figuras en el mapa, 10 territorios más (ADR-0037) |
| 2026-12-15 | Implementada; adaptaciones en ADR-0035 |
| 2026-12-15 | Creación a partir del reglamento aportado por el usuario |
