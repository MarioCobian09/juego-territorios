# ADR-0050: Presentación al empezar la partida

Estado: aceptada (2026-12-25). Pedido por el usuario: «una animación bonita al inicio que describa el mapa, rápida».

- Al empezar el primer turno (después de la preparación), el mapa empieza a oscuras y cada jugador enciende lo suyo; luego las capitales (si las hay) y cada tipo de lugar especial, con su edificio y tres o cuatro palabras. Dura unos segundos; un toque o una tecla la salta.
- Después sale el aviso de turno de siempre. Se ve una vez; no en Reinos ni con movimiento reducido.
- Qué se enseña y cuánto dura está en `engine/presentacion.ts`: los bots y el reloj del primer turno esperan a que se vea.
- La interfaz está en `ui/partida/inicio/`.
