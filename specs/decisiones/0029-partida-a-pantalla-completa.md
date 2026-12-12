# ADR-0029 — Partida a pantalla completa con HUD flotante

- Estado: aceptada (rama `diseno/inicio-bastion`)
- Contexto: la pantalla de Partida tenía marcos, barra superior, navegación y panel lateral; el mapa quedaba pequeño y la pantalla recargada.

## Decisión
1. El mapa ocupa toda la pantalla; todo lo demás flota encima (HUD).
2. Arriba a la izquierda, pestaña con color, nombre, turno y cartas del **jugador actual** (se tomó la posición de las referencias; invertirla es cambiar `.hud-superior`). Tocarla abre «Mis cartas».
3. Arriba al centro, solo 3 fases: Refuerzo / Ataque / Mover (se quita «Fin»). «Ahora/Después» queda solo para lectores de pantalla.
4. Botones redondos a la derecha (Jugadores, Mis cartas, Misión, Nombres, Salir) con `aria-label`; los paneles se abren como hoja flotante.
5. Los nombres de territorio solo se ven con el botón «Nombres» (ya no dependen del zoom). Bordes de territorios y continentes en negro.
6. No hay tarjeta inferior: siempre se ve el mapa. Los ejércitos por colocar van en la barra de la tarjeta del jugador (el número corre al cambiar; `useContadorAnimado`, respeta «reducir movimiento»).
7. Cálculo animado (`CalculoEjercitos`): al empezar el turno (territorios, continentes, canje) y en la colocación inicial (iniciales − ya puestos) aparecen las filas una a una y el total vuela a la tarjeta. No bloquea el mapa.
8. Refuerzo: `RuedaPais`, un selector horizontal (como los de edad) pegado al círculo del territorio elegido; arrastrar a los lados suma o resta, más rápido si se arrastra rápido; «Todos». Es atajo táctil: el contador del panel (Menos/Más) sigue siendo el control accesible (ADR-0025).
9. Resaltes: sin contorno amarillo; lo que no es del jugador solo se oscurece (color mezclado con negro). En pantallas anchas (≥900 px) el mapa llena la pantalla (recortado) y el arrastre puede pasarse un poco del borde y rebota al soltar.
10. Fases: fase actual grande, «Siguiente: …» en píldora y tres pestañas (la actual en naranja), según la referencia del usuario.

## Consecuencias
Pruebas de BarraFase ajustadas a 3 pasos; la lógica de flujo no cambia.

## Ajuste posterior
- Al colocar (inicial y refuerzo) el menú de acciones va oculto por defecto; el botón ☰ lo abre. La píldora «Siguiente: …» de la barra de fases pasa a ser botón (naranja) cuando ya se repartieron todos los ejércitos y confirma lo colocado (misma acción que «Confirmar»).
- Esquinas redondeadas poco (12 px) en todas las tarjetas, sin cortes en diagonal.
- Tarjetas con corte en diagonal y esquinas redondeadas (fondo en `::before` con `skewX`), alineadas arriba.
- El mapa de la partida muestra solo números (sin emblemas ni bonos de continente); la insignia sube a 28 px y muestra `n (+k)` con lo colocado.
- Con ratón, el selector aparece al pasar el cursor por un territorio propio y la rueda del ratón sobre él suma o resta; sin bordes. En táctil sigue siendo tocar el territorio.
- Mar extra: en pantalla ancha se puede recorrer un 18 % de la vista más allá del borde del mapa (`margenMar`); el estiramiento con rebote va encima.
- La píldora «Siguiente» es botón también en Ataque (si se puede mover: pasa a «Mover tropas») y en la pregunta de mover (termina el turno). Sin ejércitos por colocar, el selector no se abre.
- Controles de zoom abajo del todo (fila centrada en pantallas anchas). Margen de mar extra: 40 % de la vista.
- Las colocaciones pendientes viven solo en el estado de pantalla (`EstadoUI`): salir o recargar a media colocación las descarta, sin guardar nada ni duplicar ejércitos.
- Tarjeta de abajo (centrada): al colocar, color del jugador + territorio bajo el cursor + círculo con ejércitos por colocar (el cálculo animado vuela hacia ella); en el turno de otro, píldora gris «Turno de …»; desaparece al atacar o sin nada por colocar. Arriba, la tarjeta del jugador ya no lleva el número.
- El selector de refuerzo vuelve a mostrarse aunque no queden ejércitos.
- Mar: margen del 30 % de la vista en los cuatro lados (también sin «llenar»), y el mar del SVG se muestra fuera de su marco (`overflow: visible`).
- «Siguiente: …▸» siempre se ve como botón; desactivado dice «Aún no puedes avanzar».
- Con ratón, el selector vive solo mientras el cursor está sobre el círculo (o sobre el propio selector) y se oculta al salir, para abrir el siguiente; en táctil sigue al territorio tocado.
- Con ratón, al colocar no se marca (contorno blanco) el territorio seleccionado ni se usa para el nombre de la tarjeta de abajo: todo sigue al cursor.
- Contador de la tarjeta de abajo: cambios pequeños corren rápido (160 ms+) y cada cambio hace «pulso»; el círculo sigue visible mientras queden neutrales por colocar (partidas de 2 jugadores) y el selector también funciona en territorios neutrales.
- Al repartirlo todo (propios y neutrales) aparece abajo el botón grande «Continuar: …▸» (además del de arriba), para que nunca falte un botón.
- La insignia del mapa muestra solo el total (ejércitos + colocados sin confirmar), sin «(+N)»; si hay colocación pendiente el círculo se pinta en naranja.
- Con bots en la partida, al repartir los propios los neutrales se reparten solos al azar (evento `autoNeutrales`); «Deshacer» lo quita y hay que confirmar igualmente.
- Inicio de turno simplificado: ya no hay panel «Tu turno» ni botón «Empezar» a la vista; tras la animación del cálculo (tarjeta «Refuerzos del turno») el turno pasa solo a Refuerzo y el selector del círculo ya funciona. El panel queda oculto (el botón sigue en el DOM como respaldo).
- Se quita el botón grande de abajo: el avance vive solo en la píldora «Siguiente: …» bajo la fase, que se resalta (borde blanco + brillo naranja) cuando ya se repartió todo.
- Ataque y movimiento: las preguntas y botones (Atacar, Cancelar, Tirar…) van arriba, bajo la tarjeta de fase (`.acciones-arriba`, solo CSS; el DOM no cambia), con pastillas oscuras compactas y sin pistas de teclado. El «Registro» arranca plegado para no tapar el mapa.
- Pendiente (Fase 3): batalla cinematográfica con zoom a los dos territorios, dados 3D de los colores de cada jugador, resultado dado a dado y botón «Saltar».

## Batalla con dados 3D (decidido con el usuario: three.js real, no CSS)
- Al tirar (propio ataque), la cámara del mapa se acerca a los dos territorios (`MapView` prop `batalla`, usa `encuadrar` y restaura la cámara al terminar) y una capa con `three.js` suelta dados 3D del color de cada bando sobre su territorio; al asentarse se comparan de dos en dos (el ganador crece y brilla, el perdedor se apaga; el defensor gana los empates). El resultado lo decide siempre el motor: la animación solo llega a las caras ya obtenidas.
- `Saltar ▸▸` termina al instante. Con `prefers-reduced-motion` los dados aparecen ya asentados. Sin WebGL (pruebas, equipos viejos) no hay batalla y se ve el resultado normal.
- `three` se carga bajo demanda (chunk `dados3d`, ~134 KB gzip): no pesa hasta el primer ataque.
- Menos información en el ataque: la tarjeta de resultado solo dice «Tú −1 · Rival −1» y la conquista; los dados, la probabilidad y los textos largos quedan solo para lectores de pantalla. El panel se oculta mientras ruedan los dados.
- Pendiente: batallas de bots/otros jugadores, sonido, «hasta ganar» con varias tiradas seguidas (hoy se anima la última).
- Selector de refuerzos: se cambia la tira deslizante por «−  +N  +  Todos» encima del círculo. Dice lo que SUMAS aquí (+2, en naranja) y el círculo del mapa el total (en naranja mientras no se confirma); así no se confunden. La rueda del ratón sigue sumando y restando.
- Explicación del cálculo: cada fila se muestra ~1,4 s y sus territorios parpadean en blanco despacio (brillo, sin destellos; con menos movimiento quedan solo aclarados): «Territorios» → todos los tuyos; un continente → los tuyos de ese continente; «Ya en tus territorios» → los tuyos.
- Tarjeta de fase más pequeña y con nombre corto («Preparación» → «Inicio», «Mover tropas» → «Mover»).
- Selector final: sin carrusel ni «+N» ni «Todos». Al pasar el cursor por el círculo (o tocarlo) el círculo se agranda un poco y aparecen «−» y «+» a sus lados, en una sola pastilla oscura pegada a él (no hay hueco: el cursor no «se sale» al ir al botón). Cada «+» sube el número del círculo (naranja mientras no se confirma). «Todos aquí» queda en el menú de acciones.
- Tarjeta de fase: vuelve al tamaño de antes, pero con ancho fijo (260 px; 180 px en celular); el texto largo baja de línea en vez de estirarla. «Preparación» vuelve a escribirse completo.

## Ataque directo y vista 3D
- Círculo del mapa: mantiene el color del dueño aunque haya ejércitos sin confirmar; solo se pinta de amarillo intenso (#ffd400, número oscuro) cuando todos los refuerzos van a un mismo territorio.
- Sin menú «¿Qué quieres hacer?»: en la fase de ataque tocar un territorio propio ya es elegir el origen. La píldora de arriba avanza: «Siguiente: Mover tropas ▸» o, si no se puede mover, «Siguiente: Fin del turno ▸». Los botones Atacar / Mover / Terminar siguen solo para lectores de pantalla (`.oculto-en-mapa`).
- Al elegir origen, el mapa encuadra el origen y sus objetivos y se inclina en 3D (CSS `perspective + rotateX(34deg)`, transición 0,8 s; la cámara también se anima). Al elegir destino, además gira (`rotateZ`) para dejar el atacante a la izquierda y el defensor a la derecha; las insignias se contra-giran para leerse derechas. Cancelar (✕) vuelve a la vista normal. Durante la conquista y la batalla se mantiene la vista.
- Arriba a la derecha aparece la tarjeta del rival (espejo de la del jugador: nombre, color y «Territorio · ejércitos»; «Neutral» en gris).
- Controles del ataque arriba: selector de dados ◁ 🎲🎲🎲 ▷ (cubos ilustrados), «¡Atacar!» (= «Tirar una vez»), «⚔ ∞» (= «Hasta ganar») y «✕» (= «Cancelar»); el título, la probabilidad, los botones 1-2-3 y «Hasta quedarme con…» quedan solo para lectores.
- Los dados 3D de la batalla se colocan midiendo el círculo en pantalla (`getBoundingClientRect`), para que caigan bien también con el mapa inclinado.
- Oscurecer el resto del mapa solo al colocar ejércitos (colocación inicial y refuerzo) y cuando ya se está atacando (opciones de ataque, batalla y conquista). Al elegir origen ya no se oscurece nada.
- Flechas de ataque dentro del SVG (se inclinan con el mapa): al elegir origen, flechas naranjas discontinuas y animadas hacia cada objetivo posible; al elegir destino, una flecha gruesa y una diana que gira sobre el territorio atacado.
- Nitidez: el SVG ya no se amplía con `scale` sino con su ancho y alto reales (solo el desplazamiento va con `translate`), así se ve nítido también en la vista 3D. Animación de acercar/inclinar más lenta (1,3–1,4 s).
- Al atacar, el selector de dados y los botones van a la izquierda, bajo la tarjeta del atacante; la tarjeta del rival, a la derecha.
- Nitidez real del mapa: el SVG mide la vista (×1,6 de margen para la inclinación) y la cámara mueve su `viewBox`; nunca se amplía con `scale`, así se rasteriza a la resolución de la pantalla a cualquier zoom. El acercamiento/alejamiento se anima en JS (zoom logarítmico, 1,3 s) en vez de con transición CSS, que se veía trabada.
- Al elegir a quién atacar: sin contornos blancos; los objetivos posibles se aclaran (`objetivo`), el resto se oscurece y cada objetivo lleva una mira giratoria. La flecha (gruesa y translúcida) solo aparece al pasar el cursor por un objetivo. Inclinación suave (16°) en este paso; 34° al atacar, con flecha más gruesa y diana.
- Tras la tirada no se muestran mensajes («Tú −1…», «¿Desde dónde atacas?»): quedan solo para lectores de pantalla, y si no hubo conquista el mapa vuelve a la vista de antes.
- Dados: caen rebotando sobre su territorio (bajada y tres botes), se alinean por parejas frente a frente; los que no cuentan se retiran y se desvanecen; en cada pareja el ganador embiste al perdedor con una flecha de su color y el perdedor estalla en fragmentos.
- El botón «Registro» va siempre abajo a la izquierda.
- La ficha de un territorio ya no se abre mientras se coloca, ataca o mueve (tapaba la barra de arriba y no se entendía); en el resto de momentos aparece centrada bajo la barra.
- La flecha al pasar el cursor es más opaca (80 %) y termina antes de la mira, sin tocar el círculo.
- Causa real del pixelado: la inclinación 3D (`perspective` + `rotateX`) hace que el navegador pinte el mapa como imagen y la estire. Se quita: el mapa solo gira en 2D (atacante a la izquierda, defendido a la derecha), y así se ve nítido a cualquier zoom. Al cancelar o terminar, vuelve a la cámara de antes del primer enfoque y sin giro.
- Tras conquistar no hay pregunta: pasan todos los ejércitos menos 1 al territorio ganado (el mapa ya muestra el reparto) y se ajusta con − / + sobre él, como en el refuerzo; «Mover» confirma. La tarjeta del rival y las etiquetas desaparecen al conquistar.
- Etiquetas de territorio (origen ➜ objetivo) con el estilo de la tarjeta del jugador; la flecha va entre ellas sin taparlas. El objetivo cambia al pasar el cursor y queda fijo al elegirlo.
- Botones de información abajo a la derecha (escritorio). En móvil: fase arriba, tarjetas del jugador y del rival en una fila debajo, botones en columna a la derecha.
- Explicación del cálculo de refuerzos: el parpadeo es blanco (aclarado fuerte y borde blanco).

### Ajustes tras jugar una partida (2026-12-10)

- Bots: en el juego local reparten los refuerzos por sus fronteras (`botAction(..., { repartir: true })`: coloca la parte que el reparto sugerido da a cada territorio, una PLACE por vez). Las simulaciones del motor (`playGame`) siguen concentrando salvo que se pida `repartir`, porque con tiempo agotado cada 20 acciones repartir corta turnos y algunas partidas no terminan.
- Batalla: tras cada tirada la batalla sigue abierta (mismo par, mismos controles) hasta que el jugador cancela, vuelve a tirar o conquista.
- Selector de dados en píldora redondeada con flechas circulares, y «¡Atacar!», «Hasta ganar» y cancelar en la misma fila, al lado.
- Conquista: el territorio se pinta poco a poco del color del ganador (círculo que crece desde su centro, `mapa/pintura.ts`, 900 ms; sin animación con movimiento reducido). El ✓ que confirma el reparto va junto al − / + del territorio conquistado; «Mover» del panel queda para teclado y lectores.
- Flechas: curva cúbica que llega recta al centro del objetivo, así la punta apunta al territorio. La mira gira sincronizada con el reloj y no se reinicia al redibujar.
- Vuelve la inclinación 3D, pero solo en la cámara de ataque (18° al elegir objetivo, 28° en la batalla) y con la cámara por viewBox, que pinta a la resolución de la pantalla. La cámara de los dados se inclina igual (28°) y proyecta los puntos de pantalla al tablero para que cada bando caiga sobre su territorio.
- Cámara: animaciones de 850 ms que arrancan rápido y frenan suave (la curva simétrica de 1,3 s parecía costarle al empezar).
- Número dorado («todo aquí»): blanco con contorno oscuro sobre dorado degradado.
- Tarjeta inferior más redondeada y con el corte en diagonal de las de arriba. Es el mismo componente que las etiquetas del ataque (`TarjetaInferior` con `enFila`).
- «Todo aquí» (todos los refuerzos en un territorio): ya no es amarillo; el círculo y la insignia del mapa son blancos con el número del color del jugador.
- Barra de fase durante el turno de otro (bot u otro humano): muestra su fase real (Preparación, Refuerzo, Ataque, Mover tropas) en vez de «Turno de otro jugador», que además se desbordaba.
- Rendimiento del zoom: el filtro `#costa` del SVG (dos dilataciones y un desenfoque) se recalculaba en cada cuadro y cuesta más con el zoom (picos de 69 ms). Ahora el resplandor se pinta una vez en una imagen (`mapa/costa.ts`, con URLs data: por la política de seguridad) y el borde claro queda como trazo vectorial; picos de unos 30 ms. Además: aclarado de los objetivos por color y no con `filter`, `.mapa-3d` con capa propia desde el principio (`will-change`) y three.js precargado cuando el navegador está libre.
- Batalla: mientras se animan los dados, el mapa muestra el estado de antes de la tirada (bajas, dueño, tarjeta del rival y etiqueta). La conquista (pintura del territorio y selector) empieza al terminar. Cada bando cae en columna sobre su territorio, con una distancia mínima entre bandos para que no se encimen, y cada impacto sacude un poco la vista.
- El selector − / + / ✓ de la conquista se coloca midiendo dónde quedó el círculo en pantalla (con el mapa girado e inclinado el ancla plana no coincidía).
- Tarjetas de territorio: rectángulo con esquinas redondeadas, sin corte. Con el cursor sobre cualquier territorio sale la misma tarjeta con su nombre, del color de su dueño (salvo al atacar, donde ya están las etiquetas).
- El mínimo de ejércitos a mover tras conquistar sigue siendo el número de dados de la última tirada (regla del juego, en el motor).
- Contornos: los territorios y la costa son polígonos con vértices cada pocas unidades y con mucho zoom (sobre todo en la batalla inclinada) se veían en zigzag, como pixelados. Al cargar el mapa se convierten en curvas que pasan por los mismos vértices (`mapa/suavizar.ts`, Catmull-Rom → Bézier); los vecinos comparten vértices y sus fronteras siguen coincidiendo. Las flechas son casi rectas (arco suave).
- Tarjeta de territorio sin círculo de ejércitos (`sin-numero`): no reserva su hueco y el texto queda centrado.
- Controles del ataque abajo al centro, sobre las etiquetas, en una fila (dos en móvil): no tapan los territorios que la cámara deja en el centro. Se centran sin `transform`, que desplazaba el Registro (fijo) que va dentro.
- Mover tropas como el ataque, sin textos: al elegir el origen, la cámara se acerca a él y sus destinos (sin inclinar: pueden estar lejos), los destinos se aclaran y el resto se oscurece; al pasar el cursor, flecha gris translúcida; al elegir destino, flecha gris fija y sobre el destino el − / + / ✓ (el mismo de refuerzos y conquista), con los números del mapa ya mostrando el reparto. Sin diana ni rojos.
- Mover tropas, ajuste: sin acercamiento de cámara y sin «Cancelar» en pantalla (tocar fuera o Esc deshacen la elección; el botón queda para lectores). Abajo al centro, «Terminar turno» por si el jugador decide no mover: el reductor lo acepta en cualquier paso de mover (envía uno o dos END_PHASE según la fase).
- Nitidez: el mapa ya no se inclina en la batalla (solo se acerca y gira para poner origen y objetivo en horizontal). La perspectiva CSS rasterizaba el SVG y con mucho zoom se veía borroso; supersamplear (SVG al doble y `scale(0.5)` en la capa 3D) lo arreglaba pero cuadruplicaba el coste de pintar. Los dados conservan su cámara inclinada. Sin `will-change` en `.mapa-3d`.
- Velocidad de las animaciones (`estado/velocidad.ts`): «normal» = duración base × 1,3 (más pausado que antes) y «×2» la duplica; botón ×1/×2 en la columna derecha, guardado en el navegador. La siguen la cámara, la pintura de conquista, los dados (su reloj), los contadores de números y la pausa entre jugadas de bots.
- Botón de fase de arriba siempre activo en ataque y mover (también a mitad de elegir origen, objetivo o dados): «Siguiente: Mover tropas» o «Siguiente: Fin del turno». Se quita «Terminar turno» de abajo al mover.
- Conquista: el mínimo a mover es 1 (spec de reglas §5.5, CA-5 y CA-15); el jugador decide cuántas deja atrás. El bot sigue avanzando con la mayor parte.
- «¡Defensor gana!»: aviso grande al terminar la animación de una tirada en la que el atacante pierde más (los empates son del defensor); la batalla se cierra tras él.
- Turnos de bots: sin cámara ni dados; la flecha con la mira del ataque en curso (`ui/partida/ataqueBot.ts`, deducido del registro), los números de las insignias cuentan hasta su nuevo valor (refuerzos y bajas) y una pequeña explosión en la insignia que pierde ejércitos.
- La «tachita» que quedaba arriba tras atacar era el ✕ de cancelar de los pasos «elige origen/objetivo»: se oculta (queda para lectores). Tocar otra vez el territorio elegido deshace la elección (el origen quita todo; el destino, solo él), en ataque y al mover.
- Se quita el aviso «¡Defensor gana!» (no gustó).
- Flechas entre territorios de bordes opuestos (Alaska ↔ Kamchatka): van por el camino corto, saliendo por un borde y entrando por el otro (`tramosFlecha`), en vez de cruzar todo el mapa.
- Lo que hacen los demás se ve para todos: flecha con mira, conteo y explosiones salen para cualquier jugador que no sea quien mira (bots y, en línea, los otros jugadores; los dados 3D solo los ve quien ataca). Donde otro coloca ejércitos aparece un «+n» que sube y un destello de su color.
- Cartas rediseñadas (`ui/partida/cartas/`): rectángulo redondeado oscuro con un filo del color de la unidad (infantería azul, caballería ámbar, artillería roja, comodín violeta), ícono propio arriba, silueta del territorio en el centro (del color del jugador si es suyo: +2 al canjear) y el nombre abajo. «Mis cartas» las muestra en rejilla con la regla del canje y cuántos ejércitos da.
- Canje como bandeja arriba (bajo la tarjeta de fase), sin botones abajo: se tocan las cartas (suben al elegirse), con 3 válidas aparece un botón verde «✓ +N» con un salto; el +2 va marcado en la carta; con varias propias se toca su «+2» para elegir; «Ahora no» es una ✕ en la esquina. Valor del canje desde las ayudas de la sesión (`valorCanje`).
- «Saltar ▸▸» de la batalla no respondía: el mapa capturaba el puntero (`setPointerCapture`) y se quedaba el clic. La capa de la batalla corta la propagación nativa, y un toque en cualquier parte salta la animación.
- Botón «Todos» en la rueda del territorio: coloca todos los refuerzos, mueve el máximo o deja el máximo al conquistar.
- Canje: la bandeja va centrada en pantalla y más grande, sin recortes (el botón de confirmar se cortaba).
- Teléfono: se pide girarlo a horizontal (aviso a pantalla completa en vertical; al primer toque, pantalla completa y bloqueo de orientación si el navegador lo deja). En pantallas bajas (≤ 500 px de alto) el HUD se encoge. El e2e móvil pasa a 844×390.
- Selector de dados compacto: una pila de dados (1 a 3) en vez de la píldora con tres dados; el de delante muestra en su cara cuántos se tiran. Tocar la pila pasa al siguiente (1 → 2 → 3 → 1), con flechitas ◀ ▶ a los lados.
- «Hasta ganar» y «Hasta quedarme con n» (con dados 3D): tirada a tirada, cada una con su animación, y con un botón rojo «Detener» abajo al centro. Se para al conquistar, al llegar al límite o al tocar otra cosa. Sin 3D sigue siendo un `AUTO_ATTACK` de una vez.
- Ataque entre bordes opuestos (Alaska ↔ Siberia Oriental, Cono Sur ↔ Nueva Zelanda): con origen o batalla al otro lado del borde se muestra una copia del terreno (`<use>`) pegada a ese borde, la cámara puede recorrerla (`Geometria.envolver`) y se acerca a los dos como en un mapa continuo. Las insignias del otro lado se corren a la copia, la copia se puede tocar (`territorioEn` con el punto) y la flecha va en un solo tramo. Solo se copia el terreno; el mar, los rótulos de océanos y las capas propias quedan fuera, porque en la copia no les llegan los estilos CSS. Con la copia no se gira la vista.
- Defensor elige sus dados en línea con 2 o más humanos: las salas nacen con `defender-chooses` y al empezar (`START_GAME`) baja a `auto-max` si solo hay un humano (`apps/server/src/rooms/defensa.ts`), para no esperar a nadie. Si el anfitrión aplica un preset en la sala, manda el preset. En local sigue según el preset.
- En línea, la batalla 3D se abre al llegar del servidor los eventos de la tirada, para quien ataca y para quien defiende (`useBatallaRemota`); «Hasta ganar» sigue tirada a tirada también en línea. La defensa usa la misma pila de dados (`PilaDados`).
- Animación por fases (`ui/partida/batalla/useBatalla.ts`): abrir con el mapa de antes → dados → cerrar y pasar al estado real. Es la misma pieza en local (eventos al enviar) y en línea (eventos después); Partida.tsx solo decide cuándo.
- Sin líneas dobles: el suavizado conoce las uniones (vértices donde cambia quién comparte el borde) y no las redondea, así los vecinos dibujan la misma curva; las siluetas de continente también se suavizan (antes iban en polígono y asomaban junto a la curva).
- Fronteras internas más limpias (generador): Douglas-Peucker sobre los arcos entre dos territorios (tolerancia 3,2 px), descartando la simplificación si cierra un ángulo < 25° en una unión, cruza otro arco, estrecha la tierra (< 6 px) o forma una punta fina consigo mismo. Adyacencias sin cambios; specs corregidas (Ártico–Canadá Oriental por mar, Insulindia–Nueva Guinea).
- Formas: EE. UU. se corta por límites de estados (Montana/Dakotas, Colorado/Kansas, Nuevo México/Texas; el Misisipi) en vez de meridianos; la Amazonía es un contorno irregular hasta la frontera boliviana en vez de una caja; la Cuenca del Congo pierde la cola norte de Camerún (al Sahel) y el saliente de Katanga (a África Austral) y gana Cabinda.
- Cartas, jugadores y misión: ventana grande al centro sobre un velo (tocar fuera o ✕ la cierran), con cartas más grandes; en pantallas bajas se encoge.
- Colocar con el dedo o con clic: el selector (− / + / Todos) se abre al tocar o clicar un territorio propio, también con ratón (antes solo al pasar el cursor por el círculo), y se queda hasta elegir otro. Un toque con el dedo tolera 14 px de temblor antes de contar como arrastre (6 px con ratón), y perder la captura del puntero ya no anula el toque.
- La tarjeta de abajo al colocar solo sale al elegir un territorio, más compacta y adaptada a la pantalla; lo que queda por colocar va en la tarjeta del jugador («Preparación · 25 por colocar»).
- Título de fase sin desbordarse (una línea, letra según el ancho, más pequeña en pantallas bajas).
- Insignias (bolitas de ejércitos) al 80 % de su tamaño base (`TAMANO_INSIGNIA`); siguen creciendo con √zoom.
- Neutrales en partidas de 2 (reglas §9: cada jugador reparte también ejércitos neutrales en los territorios grises): al elegir uno, la tarjeta y el selector van en gris, la tarjeta dice «… · neutral» y cuenta los neutrales pendientes; la tarjeta del jugador muestra los dos («26 por colocar · 13 neutrales»). Antes parecía que se ponían ejércitos propios en territorios ajenos.
- «Todos» del selector: pastilla pequeña (22 px de alto, sin el mínimo táctil de los botones) separada del círculo. El selector aparece bajo el dedo y el clic que el teléfono emite tras ese toque caía en sus botones (sobre todo «Todos»): los primeros 350 ms tras aparecer se ignoran. La superposición se vuelve a montar al cambiar de territorio, así esa espera vale también al saltar de uno a otro.
- Colocados los propios y con neutrales pendientes, elegir un territorio propio ya no muestra la cuenta de neutrales en el color del jugador (salía un 11 o 12 sin explicación): la tarjeta va en gris y dice «Neutrales: toca uno gris».
- «Copiar enlace» funciona también por `http://192.168.x.x` (pruebas desde el celular en la red local): `navigator.clipboard` solo existe en páginas seguras, así que se cae a `execCommand("copy")` (`ui/copiar.ts`).
- Insignias según la pantalla (`tamanoInsignia`): en teléfonos (lado corto < 420 px) al 72 % del tamaño base y entre 420 y 620 px al 86 %, para que no se pisen con el mapa entero a la vista (Europa).
- Título de fase en pantallas pequeñas: letra mayor que sigue al ancho (`clamp`), la tarjeta crece con el texto y respeta el espacio de la tarjeta del jugador.
- Guía de colocación siempre visible, haya o no territorio elegido: «Coloca tus ejércitos» (con lo que falta) y, al terminar los propios, «Neutrales: toca uno gris». Orden fijo: los territorios grises solo se pueden elegir cuando ya no quedan propios por colocar.
- Lo colocado sin confirmar se guarda por sala en el navegador (`ui/partida/persistirUI.ts`): recargar o volver de otra aplicación no lo pierde (se perdía y, al vencer el plazo, el sistema repartía por el jugador).
- **Colocación inicial solo por turnos** (decisión del usuario): los presets «Recomendado» y «Oficial 2016», las salas en línea y la partida local usan `initialPlacement: "one-by-one"`. Motivo: en la simultánea cada cliente guardaba lo suyo sin que el servidor lo supiera hasta confirmar; si un teléfono se recargaba o perdía red, el plazo repartía por él y el resto veía una partida distinta. Por turnos cada colocación llega al servidor, se guarda y se ve al instante en todos. El modo simultáneo (oculto hasta que todos confirman) sigue en el motor y se prueba, pero ningún preset lo usa; se puede reactivar con un ajuste de configuración.
- En la colocación por turnos con varios humanos en un mismo dispositivo, el cálculo de «Ejércitos iniciales» se muestra una vez por jugador (antes se repetía en cada ronda al alternar el visor).
- Pendiente conocido: `e2e:multi` busca `.barra-jugador`, que ya no existe desde el rediseño del HUD; hay que actualizarla.
