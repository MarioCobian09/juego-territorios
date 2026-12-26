# ADR-0051: «Reinos» se explica mientras se juega

Estado: aceptada (2026-12-26). Pedido por el usuario al probar el modo: no se entendía la fase, las cartas, los soldados, las monedas, lo que hacían los rivales ni la batalla.

- **Al empezar:** cinco escenas animadas (`Presentacion.tsx`): coronas, soldados, dados, ronda y cómo se lee una carta. Se pueden saltar.
- **Mientras se aprende:** una lección antes de cada decisión y otra la primera vez que pasa algo (cofres, tributo, asalto, disputa, batalla…), con la escena detenida; en línea, 20 s como mucho. El tutorial de Reinos se recuerda aparte del normal.
- **Consejo:** mientras se aprende, un botón propone una jugada en el mapa y dice por qué; no la confirma. Usa la lógica de los bots y solo lo público.
- **Siempre:** el letrero dice de quién es la jugada y qué hizo, con cantidades y lugares; «Qué pasó» guarda las últimas; el botón del libro abre las reglas, los precios y consejos.
- **Batalla:** cada tirada dice quién tira, con qué se acierta y cuántos caen; al final, quién se queda la tierra. Solo se salta con su botón.
- **Regla corregida:** una tierra sin ciudad ni castillo que se vacía al maniobrar deja de ser de su dueño. Los bots dejan siempre a alguien.
- **Aspecto:** letras mayores en el teléfono, tropas que crecen al acercarse, cuerno redibujado y botones con dibujos del modo.
- **Música:** ocho danzas propias de aire medieval, compuestas y tocadas por `apps/client/scripts/musica` (`node scripts/musica/generar.mjs`) y guardadas en AAC. En los dos modos cada tramo da dos vueltas antes de cambiar, aunque cambie quién va ganando: sustituye al fundido inmediato de los ADR-0038 y 0044.

Los textos de reglas y precios salen de `saber.ts` y del motor, para que no se contradigan.
