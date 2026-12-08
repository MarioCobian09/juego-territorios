// Reexporta los tipos del protocolo.
export type * from "./tipos";
export type * from "./mensajes";
export { MAX_NOMBRE, MAX_PAYLOAD_BYTES } from "./mensajes";
export { normalizarNombre, validarMensaje } from "./validar";
