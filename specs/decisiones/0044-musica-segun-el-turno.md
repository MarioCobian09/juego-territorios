# ADR-0044: La música sigue a quien tiene el turno

Estado: aceptada (2026-12-20). Pedido por el usuario. Sustituye el «es individual» de ADR-0038.

- El ambiente (ganando, normal, perdiendo) se calcula con **quien tiene el turno**, así todos los dispositivos, también quien mira, oyen el mismo. No se sincroniza el instante de cada tramo.
- Pasa a haber al menos 8 s entre cambios (antes 25 s). El margen de entrada y salida solo cuenta dentro del turno del mismo jugador.
- En Reinos solo se sigue el turno en la fase de órdenes; en las demás suena la normal.
- Se mantienen la preparación y la primera ronda con la música normal.

Nota (2026-12-26): cada tramo da ahora dos vueltas antes de cambiar de ambiente; ver ADR-0051.
