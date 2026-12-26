# ADR-0043: Dinámicas de mapa (arsenal, puerto y fortaleza)

Estado: aceptada (2026-12-20). El usuario pidió las tres.

Opción al crear la partida («Dinámicas de mapa»), apagada por defecto. No aplica en Reinos. Todo es público.

- **Arsenal:** un territorio sorteado en cada partida. Quien lo tiene al empezar su turno recibe una bomba (una guardada como máximo). La bomba se usa en refuerzo o ataque sobre un enemigo (o neutral) vecino a tierras propias con 2 o más ejércitos, y quita la mitad, redondeando hacia abajo. Tras usarla, en el turno siguiente no se recibe otra.
- **Puerto:** otro territorio sorteado, con conexión por mar (si el mapa no tiene mar, cualquiera). Desde él se puede atacar una costa no vecina; un solo destino por turno.
- **Fortaleza:** quien controla una zona completa puede blindar un territorio propio. Hasta que empiece su turno, quien lo defienda suma 1 a cada dado (tope 6). Se pierde si lo conquistan.

Motor en `packages/shared/src/engine/dinamicas.ts`; los bots usan las tres. Cómo se ven en el mapa: ADR-0046. Los botones de bomba y blindaje solo aparecen cuando se pueden usar.

**Sustituido por ADR-0049** (lugares especiales al azar).
