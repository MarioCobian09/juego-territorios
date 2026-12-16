// Escribe la parte de juego (misiones, cámara, jugadores) de los mapas inventados.
// Uso: node juego-ficticio.mjs <id>…
import fs from "node:fs";

/** Parte de juego (misiones, cámara, jugadores) de un mapa inventado. */
function juego(def, jugadores) {
  const n = def.territories.length, total = def.continents.length;
  const tam = (c) => def.territories.filter((t) => t.continent === c.id).length;
  const orden = [...def.continents].sort((a, b) => b.bonus - a.bonus);
  // Parejas fuerte + débil: todas cuestan parecido.
  const missions = orden.slice(0, Math.ceil(total / 2)).map((c, i) => ({ id: `${def.meta.id}-m${i + 1}`, type: "conquer-continents", continents: [c.id, orden[total - 1 - i].id] })).filter((m) => m.continents[0] !== m.continents[1]);
  orden.slice(1, 4).forEach((c, i) => { const otra = orden[(i + 1 + Math.floor(total / 2)) % total]; if (otra !== c && tam(c) + tam(otra) < n * 0.4) missions.push({ id: `${def.meta.id}-m${missions.length + 1}`, type: "conquer-continents", continents: [c.id, otra.id], ...(tam(c) + tam(otra) < n * 0.25 ? { plusAny: 1 } : {}) }); });
  const claves = new Set(), unicas = missions.filter((m) => { const k = [...m.continents].sort().join(); return claves.has(k) ? false : claves.add(k); });
  // Con muchos jugadores a cada uno le tocan pocos territorios: la meta se pide más corta.
  const meta = Math.round(n * (jugadores > 8 ? 0.4 : 0.52));
  unicas.push({ id: `${def.meta.id}-ocupar`, type: "occupy-territories", count: meta }, { id: `${def.meta.id}-fortificar`, type: "occupy-fortified", count: Math.round(meta * 0.75), minArmies: 2 });
  return { players: { min: 2, max: jugadores }, camera: { initialZoom: 1, maxZoom: 5 }, continentLabel: "Región", missions: unicas, defaultOccupyMission: { count: meta } };
}

  for (const id of process.argv.slice(2)) {
    const def = await import(`./${id}.def.mjs`);
    fs.writeFileSync(new URL(`../../packages/shared/maps/fuentes/${id}.juego.json`, import.meta.url), JSON.stringify(juego(def, def.jugadores), null, 2) + "\n");
    console.log(`${id}: semilla ${def.semilla}, ${def.territories.length} territorios, ${def.links.length} enlaces; ${def.continents.map((c) => `${c.name} +${c.bonus}`).join(", ")}`);
  }
