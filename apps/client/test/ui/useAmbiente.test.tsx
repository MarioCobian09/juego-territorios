import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ponerMusica } from "../../src/audio/musica";
import { useAmbiente } from "../../src/ui/useAmbiente";

vi.mock("../../src/audio/musica", () => ({ ponerMusica: vi.fn() }));

describe("useAmbiente: la música sigue a quien tiene el turno (ADR-0044)", () => {
  const fuerzas = { a: 0.7, b: 0.2, c: 0.1 };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(ponerMusica).mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it("cambia al pasar el turno, y al volver a normal no arrastra el ambiente del anterior", () => {
    const { rerender } = renderHook(({ quien }) => useAmbiente(fuerzas, quien, false), {
      initialProps: { quien: "a" },
    });
    act(() => vi.advanceTimersByTime(0));
    expect(ponerMusica).toHaveBeenLastCalledWith("ganando", "moderna");
    rerender({ quien: "c" });
    act(() => vi.advanceTimersByTime(9000));
    expect(ponerMusica).toHaveBeenLastCalledWith("perdiendo", "moderna");
  });
});
