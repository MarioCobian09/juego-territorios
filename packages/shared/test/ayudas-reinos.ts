import { applyPreset } from "../src/index";
import type { GameConfig } from "../src/index";

export const CONFIG_REINOS: GameConfig = applyPreset(
  {
    preset: "recommended",
    mapId: "europa",
    maxPlayers: 6,
    mode: { type: "reinos" },
    territoryDistribution: "random",
    initialPlacement: "automatic",
    defenderDice: "auto-max",
    turnTimerSeconds: null,
    allowAutoAttack: true,
    showOdds: true,
    allowSpectators: true,
    fogOfWar: false,
  },
  "recommended",
);
