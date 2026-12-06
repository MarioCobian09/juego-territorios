import { describe, expect, it } from "vitest";
import { VERSION_MOTOR } from "../src/index";

describe("prueba de humo", () => {
  it("expone la versión del motor", () => {
    expect(VERSION_MOTOR).toBe("0.1.0");
  });
});
