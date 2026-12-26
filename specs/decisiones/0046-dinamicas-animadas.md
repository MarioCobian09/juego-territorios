# ADR-0046: Las dinámicas de mapa se ven en el mapa

Estado: aceptada (2026-12-24). Cambia cómo se muestran las del ADR-0043; las reglas no cambian.

**Por qué:** eran tres emojis sobre los números y todo pasaba de golpe: la bomba solo restaba ejércitos. El usuario preguntó si estaban animadas y pidió hacerlo; la primera versión era plana y pidió que fueran en 3D, como las bases.

- **Arsenal y puerto** son construcciones 3D como las capitales (ADR-0045): misil en su plataforma con almacén, y faro con muelle. Azotea del color de quien los tiene. El puerto busca la orilla. Mismo tamaño proporcional, con un mínimo algo mayor (22 px): hay uno de cada y todos los buscan. Si coinciden con una capital, no se pisan.
- **Bomba recibida:** el misil se levanta del arsenal entre vapor, gira y vuelve a su sitio.
- **Bomba:** el misil despega en vertical del arsenal (o, si ya se perdió, de la tierra propia más cercana), sube hacia quien mira, da la vuelta y cae. Su sombra corre por el terreno. Al caer: bola de fuego que se vuelve humo, polvo y cascotes que saltan. El número de la víctima no baja hasta el impacto.
- **Blindaje:** un panal recorre el territorio una vez y una placa de acero cae girando, rebota y queda bajo el número. Brilla con cada golpe y salta en pedazos si conquistan el territorio. Nada de bordes encendidos.
- **Ataque desde el puerto:** en vez de flecha, un barco del color del atacante navega hasta la costa sin cruzar tierra (`mapa/rutaMar.ts` busca el camino por el agua) y espera allí, mecido por las olas, mientras dura la batalla. Si no hay agua cerca, sale la flecha de siempre.
- **3D de verdad, solo cuando pasa algo** (`mapa/tres/`): los mismos modelos, sol y contorno que las bases (`modelos.ts`, `taller.ts`), en un lienzo sobre el plano del mapa (`teatro.ts`) que se mueve, gira y se inclina con él. El lienzo ocupa solo el trozo donde pasa algo, tiene un tope de puntos y, en reposo, no se pinta. Cada acto (`actos.ts`) sabe pintarse en un instante dado, así que se puede probar sin pantalla. Se descarga aparte y solo en partidas con dinámicas.
- **Si el equipo no puede** (sin 3D, o tan lento que baja de unas 14 imágenes por segundo) quedan los dibujos planos de `mapa/efectos.ts` y `mapa/barco.ts`.
- **Cuándo:** nada se muestra tapado; espera a que pasen el aviso de turno, los dados o la vista de zonas. Los bots hacen una pausa mayor antes y después de su bomba (`esperaBomba`), aquí y en el servidor.
- **Sonido:** cuatro efectos sintetizados (carga, misil, plancha de acero y bocina); la explosión es la de siempre.
- Con movimiento reducido no hay vuelo ni explosión: el número cambia y suena.
- Todo se deduce del registro público (`ui/partida/dinamicasMapa.ts`); el mapa lo recibe en `escena.dinamica`. Lo que ocurre en el suelo (marca de la explosión, panal, ruta del barco) va dibujado bajo los números en los dos casos.

**Cambio (ADR-0048, ADR-0049):** hay más lugares, y los misiles y escudos se usan desde una barra o tocando el mapa.
