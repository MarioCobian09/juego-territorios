import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Sesion } from "../../src/sesion/tipos";
import type { ResumenTirada } from "../../src/ui/partida/resumen";

vi.mock("../../src/ui/partida/batalla/BatallaDados", () => ({ hayWebGL: () => true }));
import { useBatalla } from "../../src/ui/partida/batalla/useBatalla";

const visto = vi.fn();
const sesion = { vista: () => ({ publico: { players: {} } }), visto } as unknown as Sesion;
const tirada = (dado: number): ResumenTirada => ({
  origen: "a",
  destino: "b",
  tiradas: 1,
  dadosAtacante: [dado],
  dadosDefensor: [1],
  bajasAtacante: 0,
  bajasDefensor: 1,
  conquistado: false,
  eliminado: null,
});

describe("useBatalla: tiradas seguidas", () => {
  const montar = () => {
    const { result } = renderHook(() => useBatalla(sesion, "j1"));
    return {
      abrir: (n: number) => act(() => result.current.abrir(tirada(n), "j1", "j2", {})),
      cerrar: () => act(() => result.current.cerrar()),
      cerrarTodo: () => act(() => result.current.cerrarTodo()),
      ahora: () => result.current.batalla?.resumen.dadosAtacante[0] ?? null,
      clave: () => result.current.batalla?.clave,
    };
  };

  it("una tirada que llega con otra en marcha no la corta: espera a que acabe", () => {
    const b = montar();
    b.abrir(1);
    const clave = b.clave();
    b.abrir(2);
    expect(b.ahora()).toBe(1);
    expect(b.clave()).toBe(clave); // con la misma clave los dados no se vuelven a montar
    b.cerrar();
    expect(b.ahora()).toBe(2);
    b.cerrar();
    expect(b.ahora()).toBeNull();
    b.abrir(3);
    expect(b.ahora()).toBe(3);
  });

  it("avisa de que ya se vio todo solo al acabar la última (el bot del servidor espera)", () => {
    visto.mockClear();
    const b = montar();
    b.cerrarTodo(); // cambiar de fase sin ninguna abierta no dice nada
    b.abrir(1);
    b.abrir(2);
    b.cerrar();
    expect(visto).not.toHaveBeenCalled();
    b.cerrar();
    expect(visto).toHaveBeenCalledTimes(1);
  });

  it("no acumula retraso y al cambiar de fase se olvida lo que esperaba", () => {
    const b = montar();
    for (const n of [1, 2, 3, 4]) b.abrir(n);
    b.cerrar();
    expect(b.ahora()).toBe(3); // la 2, la más vieja de la espera, se saltó
    b.cerrarTodo();
    expect(b.ahora()).toBeNull();
  });
});
