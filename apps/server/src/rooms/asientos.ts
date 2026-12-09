// Asiento de un jugador humano en el núcleo de la sala: su token (solo el hash), su conexión
// actual y el estado del límite de mensajes. El límite vive en el asiento y no en la
// conexión: reconectarse con el token no repone fichas ni reinicia el contador de descartes
// (enfriamiento por asiento tras una expulsión por tasa, código 4008).
import type { ConexionId } from "./tipos";
import type { LimiteTasa } from "./limite";

export interface Plaza {
  tokenHash: string;
  conn: ConexionId | null;
  /** Fichas de mensajes de este asiento (D13). */
  limite: LimiteTasa;
  /** Cuenta los mensajes descartados; al pasar el máximo en la ventana, se expulsa. */
  descartes: { registrar(): boolean };
  /** Cancela el temporizador de reconexión (`reconnecting` → `away`), si hay uno. */
  cancelarReconexion: (() => void) | null;
}
