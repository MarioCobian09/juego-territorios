# ADR-0049: Lugares especiales al azar y tres nuevos

Estado: aceptada (2026-12-25). Pedido por el usuario. Sustituye las reglas de ADR-0043.

Opción «Lugares especiales» (Ninguno / Al azar). Cuántos, cuáles y dónde se sortea en cada partida (según el tamaño del mapa, entre 3 y 10), sin dos pegados si se puede. Todo es público. No aplica en Reinos.

| Lugar | Qué hace |
|---|---|
| Arsenal (hasta 4) | Misil: quita la mitad a un enemigo vecino a tu tierra con 2 o más. Un turno sí y otro no; si no lo usas, lo guardas. |
| Fortaleza (hasta 2) | Protege un territorio tuyo: nadie puede atacarlo ni lanzarle misiles hasta tu próximo turno. Un turno sí y otro no. |
| Puerto (hasta 2) | Ataca cualquier costa; una distinta por turno. Solo en la costa. |
| Fábrica (hasta 2) | +2 ejércitos al empezar el turno de su dueño. |
| Aeropuerto (hasta 2) | Al mover tropas, desde él llegan a cualquier territorio propio y desde cualquiera llegan a él. |
| Antimisiles (1) | Ahí y en sus vecinos del mismo dueño no caen misiles. Si no hay arsenal, se cambia por uno. |

Al conquistar un lugar queda sin usar hasta el próximo turno del nuevo dueño; si era una fortaleza, lo que protegía deja de estarlo. Las partidas guardadas con la forma anterior se convierten solas (`actualizarEstado`). Antes el blindaje salía de tener una zona completa y solo sumaba 1 a los dados: no se notaba.
