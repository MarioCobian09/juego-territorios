// Calibración de `mundo` y `clasico` (Tarea 12; SPEC-MAP-003 §9, SPEC-MAP-004).
// Juega partidas con bots (`playGame`, semillas 1…N) en conquista mundial y en misiones
// secretas para 3, 4, 5 y 6 jugadores, y escribe el informe en specs/mapas/calibracion.md.
// Uso: corepack pnpm calibrate [--partidas N] [--salida ruta.md] [--fecha AAAA-MM-DD]
// (N = 2000 por defecto). El informe versionado solo se reescribe con N = 2000 o con
// --salida; con otro N sin --salida se imprime por consola. La fecha del informe es la de
// --fecha (por defecto, hoy) y los tiempos solo salen por consola, para que el archivo sea
// reproducible. Solo mide: no cambia bonos, misiones ni mapas.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { GameConfig, GameMode, PlayerId } from "../src/protocol/tipos";
import { applyPreset } from "../src/engine/partida";
import { getMap } from "../src/maps/registro";
import { playGame } from "../src/bots/bot";
import {
  evaluarCa5,
  leerArgumentos,
  media,
  percentil,
  RastreadorContinentes,
  resumenContinentes,
  type Control,
} from "./estadisticas";

/** Mapas por calibrar (`MAPAS=europa,mexico` para otros; el informe versionado es el de estos dos). */
const MAPAS = (process.env.MAPAS ?? "mundo,clasico").split(",");
const JUGADORES = [3, 4, 5, 6] as const;
const MAX_TURNOS = 600;
const MODOS: { clave: "conquista" | "misiones"; nombre: string; modo: GameMode }[] = [
  { clave: "conquista", nombre: "conquista mundial", modo: { type: "world-conquest" } },
  { clave: "misiones", nombre: "misiones secretas", modo: { type: "secret-missions" } },
];
/** Las misiones «eliminar al jugador X» se agrupan bajo un solo id. */
const ID_ELIMINAR = "eliminar-jugador";

// --- Configuración ---

function configDe(mapId: string, modo: GameMode, jugadores: number): GameConfig {
  return applyPreset(
    {
      preset: "recommended",
      mapId,
      maxPlayers: jugadores as GameConfig["maxPlayers"],
      mode: modo,
      territoryDistribution: "random",
      initialPlacement: "simultaneous",
      defenderDice: "auto-max",
      turnTimerSeconds: 120,
      allowAutoAttack: true,
      showOdds: true,
      allowSpectators: true,
      fogOfWar: false,
    },
    "recommended",
  );
}

// --- Resultados de una combinación (mapa × modo × jugadores) ---

interface Combinacion {
  mapa: string;
  modo: "conquista" | "misiones";
  jugadores: number;
  turnos: number[]; // de las partidas terminadas
  rondas: number[];
  sinTerminar: number;
  razones: Record<string, number>;
  controles: Control[];
  /** Por id de misión: asignaciones, victorias del poseedor y cuántas de ellas por misión. */
  misiones: Record<string, { asignada: number; gano: number; ganoPorMision: number }>;
  segundos: number;
}

function jugarCombinacion(
  mapa: string,
  modo: (typeof MODOS)[number],
  jugadores: number,
  partidas: number,
): Combinacion {
  const def = getMap(mapa);
  if (!def) throw new Error(`mapa desconocido: ${mapa}`);
  const config = configDe(mapa, modo.modo, jugadores);
  const r: Combinacion = {
    mapa,
    modo: modo.clave,
    jugadores,
    turnos: [],
    rondas: [],
    sinTerminar: 0,
    razones: {},
    controles: [],
    misiones: {},
    segundos: 0,
  };
  const inicio = performance.now();
  for (let semilla = 1; semilla <= partidas; semilla++) {
    const rastreador = RastreadorContinentes.deMapa(def);
    const fin = playGame(config, jugadores, semilla, MAX_TURNOS, {
      tiempoAgotadoCada: null, // Ruling J
      alAplicar: (s) => {
        if (s.status === "IN_TURN" || s.status === "GAME_OVER")
          rastreador.observar(s.territories, s.turn);
      },
    });
    rastreador.cerrar(fin.state.turn);
    r.controles.push(...rastreador.controles);
    if (fin.winner === null) {
      r.sinTerminar++;
    } else {
      r.turnos.push(fin.state.turn);
      r.rondas.push(fin.state.round);
      r.razones[fin.reason ?? "?"] = (r.razones[fin.reason ?? "?"] ?? 0) + 1;
    }
    if (fin.state.missions) {
      for (const [p, m] of Object.entries(fin.state.missions) as [
        PlayerId,
        { id: string; type: string },
      ][]) {
        const id = m.type === "eliminate-player" ? ID_ELIMINAR : m.id;
        const x = (r.misiones[id] ??= { asignada: 0, gano: 0, ganoPorMision: 0 });
        x.asignada++;
        if (fin.winner === p) {
          x.gano++;
          if (fin.reason === "mission") x.ganoPorMision++;
        }
      }
    }
    if (semilla % 250 === 0 && semilla < partidas) {
      process.stdout.write(`    ${semilla}/${partidas}\r`);
    }
  }
  r.segundos = (performance.now() - inicio) / 1000;
  return r;
}

// --- Formato ---

const f1 = (x: number): string => (Number.isFinite(x) ? x.toFixed(1).replace(".", ",") : "—");
/** Entero (percentiles); «—» si no hay datos. */
const ent = (x: number): string => (Number.isFinite(x) ? String(x) : "—");
const pct = (x: number): string =>
  Number.isFinite(x) ? `${(100 * x).toFixed(1).replace(".", ",")} %` : "—";

function tabla(cabecera: string[], filas: string[][]): string {
  const sep = cabecera.map(() => "---");
  return [cabecera, sep, ...filas].map((f) => `| ${f.join(" | ")} |`).join("\n");
}

function informe(
  resultados: readonly Combinacion[],
  partidas: number,
  fecha: string,
  comando: string,
): string {
  const L: string[] = [];
  L.push("# Calibración de `mundo` y `clasico` (Fase 0)");
  L.push("");
  L.push("> Archivo generado por `scripts/calibrar.ts`; no editar a mano.");
  L.push("");
  L.push(`- **Fecha:** ${fecha}`);
  L.push(`- **Comando:** \`${comando}\``);
  L.push(
    `- **Partidas:** ${partidas} por combinación (mapa × modo × jugadores), semillas 1…${partidas} ` +
      `(motor \`createRng(semilla)\`, bot \`createRng(semilla ^ 0x9e3779b9)\`); máximo ${MAX_TURNOS} turnos.`,
  );
  L.push(
    "- **Configuración:** preset `recommended` (reparto aleatorio, colocación simultánea, defensor con el máximo de dados, ataque automático), " +
      "`playGame` con `tiempoAgotadoCada: null` (Ruling J: sin tiempo agotado periódico).",
  );
  L.push("");
  L.push(
    "**Limitación.** Los bots colocan todos los refuerzos en un solo territorio, atacan el par con mejor probabilidad si es ≥ 0,5 y " +
      "fortifican al azar; no persiguen su misión. Las cifras son indicativas del grafo y de los bonos, no del juego de personas.",
  );
  L.push("");
  L.push(
    "**Definiciones.** *Turno* = campo `turn` del estado (un turno de un jugador). *Ronda* = `round`: rondas completas " +
      "(no cuenta la ronda en que termina la partida; la vuelta es sobre los jugadores activos). " +
      "*Control* de un continente = periodo continuo en que un mismo jugador (nunca el neutral) posee todos sus territorios; su duración es la diferencia de `turn` " +
      "entre el inicio y el fin (0 si se pierde en el mismo turno); un control vigente al terminar la partida cuenta hasta el turno final. " +
      "Percentiles por rango más cercano («—» si no hay partidas terminadas). *Sin terminar* = sin ganador al llegar al máximo de turnos (no entran en duraciones). " +
      "**SPEC-MAP-003 CA-5** se evalúa como: duración media de control de cada continente ≤ 2 × promedio de las duraciones medias de los continentes del mapa, " +
      "con las partidas de conquista mundial, contando los controles vigentes al final; se informa también la cifra sin ellos.",
  );
  L.push("");

  for (const mapa of MAPAS) {
    const def = getMap(mapa);
    if (!def) continue;
    const continentes = def.continents.map((c) => c.id);
    const delMapa = resultados.filter((r) => r.mapa === mapa);
    L.push(
      `## \`${mapa}\` (${def.territories.length} territorios, ${continentes.length} continentes)`,
    );
    L.push("");

    // Duraciones.
    L.push("### Duración de la partida");
    L.push("");
    const filasDur: string[][] = [];
    for (const r of delMapa) {
      const razones = Object.entries(r.razones)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => `${k} ${v}`)
        .join(", ");
      filasDur.push([
        MODOS.find((m) => m.clave === r.modo)?.nombre ?? r.modo,
        String(r.jugadores),
        f1(r.turnos.length > 0 ? media(r.turnos) : Number.NaN),
        ent(percentil(r.turnos, 50)),
        ent(percentil(r.turnos, 90)),
        f1(r.rondas.length > 0 ? media(r.rondas) : Number.NaN),
        ent(percentil(r.rondas, 50)),
        ent(percentil(r.rondas, 90)),
        String(r.sinTerminar),
        razones,
      ]);
    }
    L.push(
      tabla(
        [
          "Modo",
          "Jug.",
          "Turnos (media)",
          "P50",
          "P90",
          "Rondas (media)",
          "P50",
          "P90",
          "Sin terminar",
          "Victorias por razón",
        ],
        filasDur,
      ),
    );
    L.push("");

    // Continentes (conquista mundial).
    L.push("### Control de continentes (conquista mundial)");
    L.push("");
    const conquista = delMapa.filter((r) => r.modo === "conquista");
    const columnas = [...conquista.map((r) => r), null];
    const resumenes = columnas.map((r) =>
      resumenContinentes(continentes, r ? r.controles : conquista.flatMap((x) => x.controles)),
    );
    const filasCont: string[][] = continentes.map((c) => {
      const bono = def.continents.find((x) => x.id === c)?.bonus ?? 0;
      const tam = def.territories.filter((t) => t.continent === c).length;
      return [
        `\`${c}\``,
        `${tam} / ${bono}`,
        ...resumenes.map((rs) => {
          const x = rs[c];
          return x
            ? `${x.veces} · ${f1(x.media ?? Number.NaN)} · ${x.vigentes} · ${f1(x.mediaSinVigentes ?? Number.NaN)}`
            : "—";
        }),
      ];
    });
    L.push(
      "Cada celda: veces que alguien lo completó · duración media de cada control (turnos) · controles vigentes al terminar la partida · duración media sin esos vigentes.",
    );
    L.push("");
    L.push(
      tabla(
        ["Continente", "Terr. / bono", ...conquista.map((r) => `${r.jugadores} jug.`), "Total"],
        filasCont,
      ),
    );
    L.push("");

    // CA-5.
    L.push("### SPEC-MAP-003 CA-5");
    L.push("");
    const filasCa5: string[][] = columnas.map((r, i) => {
      const rs = resumenes[i] ?? {};
      const ev = evaluarCa5(Object.fromEntries(Object.entries(rs).map(([c, x]) => [c, x.media])));
      const sin = evaluarCa5(
        Object.fromEntries(Object.entries(rs).map(([c, x]) => [c, x.mediaSinVigentes])),
      );
      const max = Object.entries(rs)
        .filter(([, x]) => x.media !== null)
        .sort((a, b) => (b[1].media ?? 0) - (a[1].media ?? 0))[0];
      return [
        r ? `${r.jugadores} jug.` : "**Total**",
        f1(ev.promedio),
        f1(ev.limite),
        max
          ? `\`${max[0]}\` (${f1(max[1].media ?? Number.NaN)}; ${f1((max[1].media ?? 0) / (ev.promedio || 1))}×)`
          : "—",
        ev.cumple ? "sí" : `**no** (${ev.exceden.join(", ")})`,
        f1(sin.promedio),
        sin.cumple ? "sí" : `no (${sin.exceden.join(", ")})`,
      ];
    });
    L.push(
      tabla(
        [
          "Jugadores",
          "Promedio (turnos)",
          "Límite 2×",
          "Continente más largo",
          "Cumple",
          "Promedio sin vigentes",
          "Cumple sin vigentes",
        ],
        filasCa5,
      ),
    );
    L.push("");

    // Misiones.
    L.push("### Tasa de victoria por misión (misiones secretas)");
    L.push("");
    const misiones = delMapa.filter((r) => r.modo === "misiones");
    const ids = [...def.missions.map((m) => m.id), ID_ELIMINAR];
    const filasMis: string[][] = ids.map((id) => {
      let asignada = 0;
      let gano = 0;
      let porMision = 0;
      let esperadas = 0; // victorias esperadas si cada poseedor ganara 1/jugadores
      const porJug = misiones.map((r) => {
        const x = r.misiones[id];
        asignada += x?.asignada ?? 0;
        esperadas += (x?.asignada ?? 0) / r.jugadores;
        gano += x?.gano ?? 0;
        porMision += x?.ganoPorMision ?? 0;
        return x && x.asignada > 0 ? pct(x.gano / x.asignada) : "—";
      });
      return [
        `\`${id}\``,
        String(asignada),
        String(gano),
        asignada > 0 ? pct(gano / asignada) : "—",
        esperadas > 0 ? (gano / esperadas).toFixed(2).replace(".", ",") : "—",
        `${porMision} / ${gano - porMision}`,
        ...porJug,
      ];
    });
    L.push(
      "Tasa = victorias del poseedor / veces asignada. «Misión / otra» = cuántas de esas victorias fueron por cumplir la misión y cuántas por otra razón (conquista mundial). " +
        `\`${ID_ELIMINAR}\` agrupa las misiones «eliminar al jugador X». Referencia de equilibrio: 1/jugadores; «Relativa» = victorias / victorias esperadas con esa referencia (1 = equilibrio).`,
    );
    L.push("");
    L.push(
      tabla(
        [
          "Misión",
          "Asignada",
          "Ganó",
          "Tasa",
          "Relativa",
          "Misión / otra",
          ...misiones.map((r) => `Tasa ${r.jugadores} jug.`),
        ],
        filasMis,
      ),
    );
    L.push("");
  }

  return L.join("\n");
}

// --- Principal ---

function principal(): void {
  const hoy = new Date().toISOString().slice(0, 10);
  const porDefecto = fileURLToPath(new URL("../../../specs/mapas/calibracion.md", import.meta.url));
  const { partidas, salida, fecha, comando } = leerArgumentos(
    process.argv.slice(2),
    hoy,
    porDefecto,
  );
  const inicio = performance.now();
  const resultados: Combinacion[] = [];
  const total = MAPAS.length * MODOS.length * JUGADORES.length;
  for (const mapa of MAPAS) {
    for (const modo of MODOS) {
      for (const jugadores of JUGADORES) {
        const n = resultados.length + 1;
        console.log(
          `[${n}/${total}] ${mapa} · ${modo.nombre} · ${jugadores} jugadores · ${partidas} partidas`,
        );
        const r = jugarCombinacion(mapa, modo, jugadores, partidas);
        resultados.push(r);
        console.log(
          `    listo en ${f1(r.segundos)} s: turnos medios ${f1(media(r.turnos))}, sin terminar ${r.sinTerminar}`,
        );
      }
    }
  }
  const segundos = (performance.now() - inicio) / 1000;
  const texto = informe(resultados, partidas, fecha, comando);
  console.log("");
  console.log("Tiempo por combinación (segundos):");
  for (const r of resultados) {
    console.log(`  ${r.mapa} · ${r.modo} · ${r.jugadores} jug.: ${f1(r.segundos)}`);
  }
  if (salida === null) {
    console.log("");
    console.log(texto);
    console.log(
      `(${f1(segundos / 60)} min) Informe solo por consola: el archivo versionado se reescribe con ` +
        `--partidas 2000 (por defecto) o con --salida <ruta>.`,
    );
    return;
  }
  writeFileSync(salida, texto, "utf8");
  console.log(`Informe escrito en ${salida} (${f1(segundos / 60)} min).`);
}

principal();
