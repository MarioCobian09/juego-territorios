# SPEC-UX-003: Asistencia al jugador: "el sistema hace todo, el jugador solo decide"

| Campo | Valor |
|---|---|
| Estado | Aceptada |
| Creada | 2026-12-05 |
| Última revisión | 2026-12-05 |
| Relacionadas | SPEC-REG-001, SPEC-REG-003, SPEC-UX-001, SPEC-UX-004, ADR-0014 |

## 1. Principio

El jugador **nunca** cuenta, calcula, recuerda reglas ni mueve fichas a mano. El sistema:
1. **Calcula** todo (refuerzos, bonos, valor de canje, probabilidades, progreso de la misión).
2. **Filtra**: solo deja elegir opciones válidas.
3. **Propone** un valor por defecto razonable en cada decisión, que el jugador puede aceptar con un clic.
4. **Ejecuta** lo obligatorio y lo mecánico (dados, bajas, movimiento de fichas, robar carta, pasar de fase cuando no hay nada que decidir).
5. **Explica** con mensajes breves qué está pasando y qué se espera del jugador.

### 1.1 Qué es decisión del jugador y qué hace el sistema

| Momento | Decide el jugador | Hace el sistema |
|---|---|---|
| Inicio del turno | — | Calcula los refuerzos y muestra el desglose (territorios, continentes, cartas) |
| Canje de cartas | Si canjea (cuando es opcional) y qué grupo | Detecta grupos válidos, propone el de mayor valor, aplica el bono de territorio, obliga a canjear con 5 o más cartas |
| Colocar refuerzos | Dónde | Suma, impide terminar con ejércitos pendientes, ofrece "colocar en fronteras" automático |
| Atacar | Desde dónde, hacia dónde, cuántos dados, cuándo parar | Resalta orígenes y destinos válidos, preselecciona el máximo de dados, tira los dados, aplica las bajas, muestra la probabilidad |
| Conquista | Cuántos ejércitos mover (deslizante) | Calcula el mínimo y el máximo, propone un valor, mueve las fichas |
| Fortificar | Origen, destino y cantidad | Resalta los destinos alcanzables, calcula la ruta y mueve las fichas |
| Fin del turno | Cuándo terminar | Roba la carta, pasa el turno y avisa al siguiente jugador |
| Defensa | Cuántos dados (solo con `defender-chooses`) | Ventana de 5 s con el máximo preseleccionado |

## 2. Fases automáticas
- **Saltar lo que no tiene decisión:** si no hay ningún ataque posible (ningún territorio propio con ≥ 2 ejércitos y vecino enemigo), el sistema lo indica y ofrece pasar directamente a fortificar. Si tampoco hay movimientos posibles, ofrece terminar el turno.
- **Paso automático tras colocar:** al colocar el último refuerzo, el sistema pasa a la fase de ataque (con opción de deshacer la colocación mientras no se haya atacado).
- **Canje obligatorio:** con 5 o más cartas, el panel de cartas se abre solo con el mejor grupo preseleccionado; basta con "Canjear".
- **Eliminación:** al recibir cartas de un eliminado y tener 6 o más, el sistema abre el canje obligatorio y luego la colocación inmediata.

## 3. Resaltados y guía visual
- Los territorios **seleccionables** brillan; los demás se atenúan.
- Al elegir el origen de un ataque, los destinos válidos se marcan con la **probabilidad de conquista** encima (§4).
- Al fortificar, se dibuja la **ruta** de territorios propios hasta el destino.
- Una barra inferior muestra la selección actual: **[Origen] → [Destino]** (SPEC-UX-001 §2).
- Un indicador muestra los **continentes cerca de completarse**, propios y ajenos (por ejemplo, "Te falta 1 territorio para Continente Sur" o "⚠ Azul está a 1 de completar Continente Este").

## 4. Probabilidades de batalla
- El motor compartido expone `attackOdds(ejércitosOrigen, ejércitosDestino, stopAt = 1)` (el origen incluye el ejército que se queda; se tira mientras el origen tenga más de `stopAt`, igual que el ataque automático; el defensor tira siempre el máximo). Calcula de forma **exacta** (programación dinámica sobre los estados de la batalla, no por simulación):
  - la probabilidad de conquistar si se ataca hasta el final;
  - las bajas esperadas de cada bando.
- Se muestra al pasar el cursor sobre un destino y en el botón "Auto". Con `showOdds = false` se oculta.

## 5. Valores propuestos por defecto
| Decisión | Valor propuesto |
|---|---|
| Dados del atacante | El máximo permitido |
| Movimiento tras conquista | Todos menos 1 si el origen ya no tiene fronteras enemigas; si no, el mínimo + la mitad del resto |
| Ejércitos en fortificación | Todos menos 1 |
| Territorio del bono de cartas | El más amenazado (más ejércitos enemigos adyacentes) |
| Territorio sugerido en el draft | El que más acerca a completar un continente |
| Cuartel General | El más defendible (SPEC-REG-003 §4.1) |

Las propuestas se calculan con funciones puras del motor (`suggest*`), así se pueden probar y en el futuro las reutilizará el bot.

## 6. Panel de objetivo
- En el modo Objetivos secretos, un panel privado muestra la misión y su **progreso** (por ejemplo, "Territorios 19/24" o "Continente Norte ✔ · Continente Sur 5/9").
- En el modo Cuartel General, se muestra qué cuarteles controlas y cuáles te faltan.
- En Conquista mundial, se muestra el porcentaje del mapa que controlas.

## 7. Mensajes de ayuda
- Una frase corta y contextual en cada momento ("Coloca 5 ejércitos", "Elige desde dónde atacar", "Haz clic en Terminar para acabar tu turno").
- Tutorial en el turno propio de quien aún no sabe jugar: oscurece la pantalla, ilumina qué tocar y lo explica; se puede saltar y volver a ver desde Ajustes (ADR-0034).
- El registro de eventos usa lenguaje natural: "Ana atacó a Beto: 6, 4 – 5, 1 (bajas: 1 y 1)" (dados de cada lado de mayor a menor y bajas del atacante y del defensor).

## 8. Nivel de asistencia (preferencia del jugador)
| Nivel | Qué cambia |
|---|---|
| **Completa** (por defecto) | Todo lo descrito arriba |
| **Mínima** | Sin probabilidades, sugerencias ni avisos de amenaza; el filtrado de opciones válidas y la automatización obligatoria se mantienen |

## 9. Criterios de aceptación
- [ ] CA-1: Un jugador nuevo completa su primer turno sin leer reglas, solo siguiendo los resaltados y mensajes.
- [x] CA-2: `attackOdds(3, 1)` coincide con el valor exacto calculado a mano (prueba con tolerancia de 1e-9).
- [x] CA-3: Con 5 cartas al iniciar el turno, el panel de canje se abre con el mejor grupo preseleccionado.
- [x] CA-4: Si no existe ningún ataque válido, el sistema lo indica y ofrece pasar a fortificar.
- [x] CA-5: Ninguna propuesta automática es una acción inválida (prueba de propiedades sobre estados aleatorios).

## 10. Preguntas abiertas
- [ ] ¿Las probabilidades son visibles para todos (incluidos los espectadores) o solo para el atacante? Se asume que para todos.

## Historial
| Fecha | Cambio |
|---|---|
| 2026-12-05 | Creación |
| 2026-12-05 | **Aceptada** para la Fase 0. `attackOdds(ejércitosOrigen, ejércitosDestino, stopAt = 1)`: el origen incluye el ejército que se queda; el defensor tira siempre el máximo. |
| 2026-12-05 | Cierre de la Fase 0: CA-2 a CA-5 en verde con pruebas del motor. CA-1 es una prueba de usabilidad de la interfaz: queda para la Fase 1. |
| 2026-12-15 | Mensajes de ayuda de §7: una pista por fase la primera vez, guía inicial y aviso de zonas a las que les falta un territorio (ADR-0033). |
| 2026-12-15 | §7: el tutorial en el turno sustituye a las pistas y a la guía inicial (ADR-0034). |
