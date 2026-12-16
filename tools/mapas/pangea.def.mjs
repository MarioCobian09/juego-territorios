// Mapa inventado `pangea` (SPEC-MAP-007): un solo continente con dos lagos; todo se juega por tierra.
import { crearFicticio } from "./ficticio.mjs";
export const jugadores = 8;
const mapa = crearFicticio({
  id: "pangea", nombre: "Pangea", semilla: 5, reparto: 1046, frontera: 1.1, forma: 0.45, aspereza: 0.14, areaMin: 22, lagosPx: [[628, 409, 40], [1115, 493, 40]],
  masas: [{ id: "pangea", manchas: [[-24, 8, 24, 19], [14, 12, 26, 15], [6, -12, 24, 14], [38, -6, 14, 14]], lagos: [[-9, 6, 5, 4], [23, 0, 5, 3.5]], zonas: [
    { id: "fiordos", nombre: "Fiordos", color: "#6fa8dc", centro: [-34, 18], nombres: ["Salmonera", "Acantilado", "Runa", "Drakar", "Bosque Gris", "Colmillo"] },
    { id: "praderas", nombre: "Praderas", color: "#7fa83a", centro: [-34, -2], nombres: ["Trigal", "Potrero", "Molino", "Amapola", "Vado", "Granero"] },
    { id: "altiplano", nombre: "Altiplano", color: "#a06ab4", centro: [6, 21], nombres: ["Cóndor", "Mirador", "Roca Partida", "Viento Alto", "Salar", "Cantera", "Cóncavo"] },
    { id: "levante", nombre: "Levante", color: "#e08e45", centro: [34, 16], nombres: ["Alba", "Azafrán", "Minarete", "Canela", "Seda", "Zoco"] },
    { id: "marismas", nombre: "Marismas", color: "#3fa7a3", centro: [-4, -14], nombres: ["Junco", "Garza", "Ciénaga", "Esclusa", "Nenúfar", "Delta", "Barro"] },
    { id: "pampa", nombre: "Pampa Roja", color: "#c9674b", centro: [18, -17], nombres: ["Cobre", "Quebrada", "Terracota", "Espino", "Ladrillar", "Ocre"] },
    { id: "costa", nombre: "Costa Brava", color: "#d8a63a", centro: [42, -6], nombres: ["Bocana", "Galeón", "Muelle", "Barlovento", "Sotavento", "Corsario"] },
  ] }],
  mares: [{ name: "Océano Único", at: [-30, -25] }, { name: "Mar Exterior", at: [46, 27] }],
});
export const { meta, estilo, continents, territories, links, labelOverrides, bonusBadges, oceans, semilla } = mapa;
