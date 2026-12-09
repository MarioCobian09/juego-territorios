import { describe, expect, it } from "vitest";
import { ESLint } from "eslint";
import { fileURLToPath } from "node:url";
import path from "node:path";

const raizRepo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const eslint = new ESLint({ cwd: raizRepo });

/** Corre ESLint sobre un código falso como si estuviera en `ruta` (relativa a apps/client). */
async function mensajes(ruta: string, codigo: string) {
  const [res] = await eslint.lintText(codigo, {
    filePath: path.join(raizRepo, "apps/client", ruta),
  });
  return (res?.messages ?? []).filter((m) => m.ruleId === "no-restricted-imports");
}

describe("regla de importaciones del motor", () => {
  it("SPEC-ARQ-005 CA-1: un valor del motor fuera de sesion/** falla", async () => {
    const m = await mensajes(
      "src/ui/Falso.ts",
      'import { applyAction } from "@territorios/shared";\nexport const x = applyAction;\n',
    );
    expect(m).toHaveLength(1);
  });

  it("SPEC-ARQ-005 CA-1: import type y tipos en línea fuera de sesion/** se permiten", async () => {
    const a = await mensajes(
      "src/ui/Falso.ts",
      'import type { GameState } from "@territorios/shared";\nexport type T = GameState;\n',
    );
    const b = await mensajes(
      "src/ui/Falso.ts",
      'import { type GameState } from "@territorios/shared";\nexport type T = GameState;\n',
    );
    expect(a).toHaveLength(0);
    expect(b).toHaveLength(0);
  });

  it("SPEC-ARQ-005 CA-1: sesion/local, sesion/remota y sesion/comun sí pueden importar valores del motor", async () => {
    for (const ruta of ["local", "remota", "comun"]) {
      const m = await mensajes(
        `src/sesion/${ruta}/Falso.ts`,
        'import { applyAction } from "@territorios/shared";\nexport const x = applyAction;\n',
      );
      expect(m, ruta).toHaveLength(0);
    }
  });

  it("SPEC-ARQ-005 CA-1: net, estado, ui y flujo siguen sin poder importar valores del motor", async () => {
    for (const ruta of ["net", "estado", "ui", "flujo"]) {
      const m = await mensajes(
        `src/${ruta}/Falso.ts`,
        'import { estadoDeMirada } from "@territorios/shared";\nexport const x = estadoDeMirada;\n',
      );
      expect(m, ruta).toHaveLength(1);
    }
  });

  it("SPEC-ARQ-003 §4: el cliente no importa del servidor (tampoco desde sesion/remota ni net)", async () => {
    for (const ruta of ["src/sesion/remota/Falso.ts", "src/net/Falso.ts"]) {
      const m = await mensajes(ruta, 'import { x } from "@territorios/server";\nexport { x };\n');
      expect(m, ruta).toHaveLength(1);
    }
  });

  it("SPEC-ARQ-005 CA-1: src/mapa solo importa getMap y neighbors como valores", async () => {
    const ok = await mensajes(
      "src/mapa/Falso.ts",
      'import { getMap } from "@territorios/shared";\nexport const x = getMap;\n',
    );
    const mal = await mensajes(
      "src/mapa/Falso.ts",
      'import { applyAction } from "@territorios/shared";\nexport const x = applyAction;\n',
    );
    expect(ok).toHaveLength(0);
    expect(mal).toHaveLength(1);
  });

  it("SPEC-ARQ-005 CA-1: getMap fuera de src/mapa falla y las rutas internas se prohíben", async () => {
    const a = await mensajes(
      "src/ui/Falso.ts",
      'import { getMap } from "@territorios/shared";\nexport const x = getMap;\n',
    );
    const b = await mensajes(
      "src/ui/Falso.ts",
      'import { x } from "@territorios/shared/src/engine/aplicar";\nexport { x };\n',
    );
    expect(a).toHaveLength(1);
    expect(b).toHaveLength(1);
  });
});
