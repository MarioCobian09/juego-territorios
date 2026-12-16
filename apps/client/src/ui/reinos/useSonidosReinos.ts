import { useEffect } from "react";
import { sonar } from "../../audio/efectos";
import type { FotoCola } from "./cola";

/** El sonido de cada suceso, y el aviso de que me toca (`turno` cambia con cada turno mío). */
export function useSonidosReinos(foto: FotoCola, turno: string | null): void {
  const { suceso, clave } = foto;
  useEffect(() => {
    switch (suceso?.tipo) {
      case "RONDA":
        return sonar("cuerno");
      case "CARTA":
        return sonar("carta");
      case "EXPANSION":
      case "MANIOBRA":
        return sonar("tropas", 4);
      case "TRIBUTO":
        return sonar("moneda", suceso.oro);
      case "COMPRA":
      case "PUJAS":
      case "MANDO":
        return sonar("moneda", 5);
      case "CIUDAD":
      case "FORTIFICA":
        return sonar("sello");
      case "ASALTO":
        return sonar("catapulta");
      case "REY":
      case "CORONAS":
        return sonar("premio");
      case "ELIMINADO":
        return sonar("eliminado");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  useEffect(() => {
    if (turno !== null) sonar("turno");
  }, [turno]);
}
