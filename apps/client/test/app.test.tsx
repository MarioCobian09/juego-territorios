import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "../src/App";

describe("esqueleto del cliente", () => {
  it("SPEC-ARQ-005 CA-1: App se renderiza con el título y el mapa prueba", () => {
    render(<App />);
    expect(screen.getByRole("heading", { name: "Territorios" })).toBeInTheDocument();
    expect(screen.getByText(/Prueba/)).toBeInTheDocument();
  });
});
