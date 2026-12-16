# ADR-0035: «Reinos» con aspecto antiguo, contado con animaciones

Estado: aceptada (2026-12-15). Pedido del usuario: que el modo de Europa funcione, sin apenas texto ni botones y con aire antiguo solo en ese modo; el resto del juego conserva su estilo.

## Dónde vive
- Las reglas, en `packages/shared/src/reinos/`. El estado va dentro de `GameState.reinos`, con una sola acción (`REINOS`, con su jugada) y un solo evento (`REINOS`, con su suceso). Así sala, reconexión, plazos, guardado, ausentes y bots son los de siempre.
- La pantalla, en `apps/client/src/ui/reinos/`. Todo su estilo cuelga de `.reinos`. Elegir el modo pone el mapa de Europa, que con las reglas normales sigue igual que antes.

## Contar lo que pasa
- El motor resuelve de golpe toda una jugada, incluidas las batallas. El cliente pone los sucesos en una cola (`cola.ts`) y los repite uno a uno sobre el tablero anterior (`avanzarReinos`). Una prueba comprueba que el tablero repetido acaba igual que el del motor.
- `espera` dice cuánto tarda en verse la última jugada: los plazos, los bots y los ausentes esperan ese tiempo.

## Cómo se toca
- Se toca el mapa y el sello de lacre confirma. El cuerno termina la carta; si aún quedaba algo por hacer pide un segundo toque, y si hay una orden lista la envía.
- Lo elegido sin confirmar es un `Plan` que solo cambian funciones puras (`flujo.ts`).

## Reglas simplificadas para jugar en línea
- De 2 a 6 jugadores. Con 5 y 6 hay más castillos.
- Con 2 o 3, los mercenarios son guarniciones quietas (6 lacayos, 2 arqueros y 1 caballería; castillo en la primera), sin pujas por dirigirlas.
- Las bajas son siempre las más baratas, el castillo repite los dados solo y las batallas van en orden automático: nadie espera a nadie a mitad de una batalla.
- «Yo, el rey» surte efecto al revelarse.
- Si caen los dos bandos, el castillo desaparece.
