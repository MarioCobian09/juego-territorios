import { useEffect, type RefObject } from "react";

/** Aparta del letrero lo que va pegado al mapa: si queda debajo, baja lo justo para poder tocarlo. */
export function useDespejado(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    let baja = 0;
    const mirar = () => {
      const el = ref.current;
      const g = document.querySelector(".rn-guia")?.getBoundingClientRect();
      if (!el || !g) return;
      const r = el.getBoundingClientRect();
      const arriba = r.top - baja;
      const choca = r.left < g.right + 6 && r.right > g.left && arriba < g.bottom + 6;
      const nueva = choca && r.bottom - baja > g.top ? Math.round(g.bottom + 6 - arriba) : 0;
      if (nueva === baja) return;
      baja = nueva;
      el.style.marginTop = `${baja}px`;
    };
    mirar();
    const t = window.setInterval(mirar, 150);
    return () => window.clearInterval(t);
  }, [ref]);
}
